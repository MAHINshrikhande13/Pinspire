const express = require('express');
const { performance } = require('perf_hooks');
const { pool } = require('../config/db');
const { searchTrie, followGraph, getOrCreateBoardList } = require('../config/dsState');
const { optionalAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/search/suggest?q=prefix
 * Uses the hand-written Prefix Trie (`ds/Trie.js`) to return autocomplete suggestions.
 */
router.get('/suggest', (req, res) => {
  const prefix = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const limit = Math.min(15, Math.max(1, Number(req.query.limit) || 8));

  if (!prefix) {
    return res.json({
      query: '',
      suggestions: [],
      wordCount: searchTrie.wordCount,
      elapsedMs: 0,
    });
  }

  const start = performance.now();
  const suggestions = searchTrie.autocomplete(prefix, limit);
  const elapsedMs = Number((performance.now() - start).toFixed(4));

  res.json({
    query: prefix,
    suggestions,
    wordCount: searchTrie.wordCount,
    elapsedMs,
  });
});

/**
 * GET /api/search?q=term
 * Queries PostgreSQL with parameterized ILIKE across pins, users, and boards.
 */
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const viewerId = req.user ? req.user.id : null;

    let likedPinIds = new Set();
    if (viewerId) {
      const { rows: likeRows } = await pool.query('SELECT pin_id FROM likes WHERE user_id = $1', [
        viewerId,
      ]);
      likedPinIds = new Set(likeRows.map((r) => r.pin_id));
    }

    let pinRows;
    let userRows;
    let boardRows;

    if (q) {
      const pattern = `%${q}%`;
      const [pinsRes, usersRes, boardsRes] = await Promise.all([
        pool.query(
          `SELECT p.*, u.username, u.avatar
           FROM pins p
           JOIN users u ON u.id = p.user_id
           WHERE p.title ILIKE $1 OR p.tags ILIKE $1 OR p.description ILIKE $1
           ORDER BY p.created_at DESC
           LIMIT 50`,
          [pattern]
        ),
        pool.query(
          `SELECT id, username, avatar, bio, created_at
           FROM users
           WHERE username ILIKE $1 OR bio ILIKE $1
           ORDER BY created_at DESC
           LIMIT 30`,
          [pattern]
        ),
        pool.query(
          `SELECT b.id, b.user_id, b.name, b.created_at, u.username
           FROM boards b
           JOIN users u ON u.id = b.user_id
           WHERE b.name ILIKE $1
           ORDER BY b.created_at DESC
           LIMIT 30`,
          [pattern]
        ),
      ]);
      pinRows = pinsRes.rows;
      userRows = usersRes.rows;
      boardRows = boardsRes.rows;
    } else {
      const [pinsRes, usersRes, boardsRes] = await Promise.all([
        pool.query(
          `SELECT p.*, u.username, u.avatar
           FROM pins p
           JOIN users u ON u.id = p.user_id
           ORDER BY p.created_at DESC
           LIMIT 40`
        ),
        pool.query(
          `SELECT id, username, avatar, bio, created_at
           FROM users
           ORDER BY created_at DESC
           LIMIT 20`
        ),
        pool.query(
          `SELECT b.id, b.user_id, b.name, b.created_at, u.username
           FROM boards b
           JOIN users u ON u.id = b.user_id
           ORDER BY b.created_at DESC
           LIMIT 20`
        ),
      ]);
      pinRows = pinsRes.rows;
      userRows = usersRes.rows;
      boardRows = boardsRes.rows;
    }

    const pins = pinRows.map((p) => ({
      ...p,
      likedByViewer: likedPinIds.has(p.id),
      isOwner: viewerId === p.user_id,
    }));

    const users = userRows.map((u) => ({
      ...u,
      followersCount: followGraph.getFollowers(u.id).length,
      isFollowing: viewerId ? followGraph.isFollowing(viewerId, u.id) : false,
      isSelf: viewerId === u.id,
    }));

    const boards = [];
    for (const b of boardRows) {
      const list = getOrCreateBoardList(b.id);
      const firstPinId = list.traverse()[0];
      let coverImage = null;
      if (firstPinId) {
        const { rows: cRows } = await pool.query('SELECT image_path FROM pins WHERE id = $1 LIMIT 1', [
          firstPinId,
        ]);
        if (cRows.length > 0) coverImage = cRows[0].image_path;
      }
      boards.push({ ...b, pinsCount: list.size(), coverImage });
    }

    const tagSet = new Set();
    for (const p of pins) {
      if (p.tags) {
        p.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .forEach((t) => tagSet.add(t));
      }
    }

    res.json({
      query: q,
      trieExactMatch: q ? searchTrie.search(q) : false,
      triePrefixMatch: q ? searchTrie.startsWith(q) : false,
      pins,
      users,
      boards,
      tags: Array.from(tagSet).slice(0, 20),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
