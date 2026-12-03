const express = require('express');
const { pool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { searchTrie } = require('../services/dsSync');

const router = express.Router();

/**
 * GET /api/search/suggest?q=prefix
 * Returns Trie-powered autocomplete suggestions for pins, tags, boards, and users.
 */
router.get('/suggest', requireAuth, (req, res) => {
  const prefix = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!prefix) {
    return res.status(200).json({ suggestions: [] });
  }

  const raw = searchTrie.autocomplete(prefix, 15);

  // Deduplicate by normalized term + type so suggestions stay clean
  const seen = new Set();
  const suggestions = [];
  for (const item of raw) {
    const key = `${item.type}:${item.term.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push(item);
    if (suggestions.length >= 8) break;
  }

  return res.status(200).json({ suggestions });
});

/**
 * GET /api/search?q=query
 * Searches real pins and users in MySQL matching the query.
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!query) {
      return res.status(200).json({ query: '', pins: [], users: [] });
    }

    const likePattern = `%${query}%`;

    const [pins] = await pool.query(
      `SELECT p.*, u.username, u.avatar AS user_avatar
       FROM pins p
       JOIN users u ON p.user_id = u.id
       WHERE p.title LIKE ? OR p.description LIKE ? OR p.tags LIKE ?
       ORDER BY p.created_at DESC
       LIMIT 40`,
      [likePattern, likePattern, likePattern]
    );

    const [users] = await pool.query(
      `SELECT id, username, avatar, bio
       FROM users
       WHERE username LIKE ? OR bio LIKE ?
       ORDER BY username ASC
       LIMIT 20`,
      [likePattern, likePattern]
    );

    return res.status(200).json({ query, pins, users });
  } catch (err) {
    console.error('Search error:', err);
    return res.status(500).json({ error: 'Unable to perform search.' });
  }
});

module.exports = router;
