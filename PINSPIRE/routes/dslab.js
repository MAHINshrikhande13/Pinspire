const express = require('express');
const { performance } = require('perf_hooks');
const { pool } = require('../config/db');
const { followGraph, boardLists, searchTrie } = require('../config/dsState');
const MaxHeap = require('../ds/MaxHeap');
const { LinkedList } = require('../ds/LinkedList');
const { FEED_WEIGHTS, computePinScore } = require('./feed');
const { optionalAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/dslab/overview
 * Returns real DB-backed snapshots of MaxHeap, LinkedLists, Trie, and Graph,
 * plus live `performance.now()` timings on the current dataset sizes.
 */
router.get('/overview', optionalAuth, async (req, res, next) => {
  try {
    const viewerId = req.user ? req.user.id : null;

    const [pinsRes, usersRes, boardsRes] = await Promise.all([
      pool.query('SELECT id, user_id, title, likes_count, saves_count, created_at FROM pins'),
      pool.query('SELECT id, username FROM users ORDER BY id ASC'),
      pool.query(
        `SELECT b.id, b.name, u.username
         FROM boards b
         JOIN users u ON u.id = b.user_id
         ORDER BY b.created_at DESC`
      ),
    ]);

    const pinRows = pinsRes.rows;
    const userRows = usersRes.rows;
    const boardRows = boardsRes.rows;

    // 1. Build MaxHeap from real pins and measure Insert + ExtractMax
    const heap = new MaxHeap((item) => item.score);
    const scoredPins = pinRows.map((pin) => {
      const { total, breakdown } = computePinScore(pin, viewerId);
      return {
        id: pin.id,
        title: pin.title,
        score: total,
        breakdown,
      };
    });

    const tHeapStart = performance.now();
    for (const item of scoredPins) {
      heap.insert(item);
    }
    const heapSnapshot = heap.toArray();
    const heapClone = new MaxHeap((item) => item.score);
    heapClone.buildHeap(heapSnapshot);
    if (!heapClone.isEmpty()) {
      heapClone.extractMax();
    }
    const tHeapMs = Number((performance.now() - tHeapStart).toFixed(4));

    // 2. Hydrate real boards with LinkedList nodes and measure LinkedList ops
    const pinTitleById = new Map(pinRows.map((p) => [p.id, p.title]));
    let totalListNodes = 0;
    const boardsData = boardRows.map((b) => {
      const list = boardLists.get(b.id);
      const pinIds = list ? list.traverse() : [];
      totalListNodes += pinIds.length;
      return {
        id: b.id,
        name: b.name,
        username: b.username,
        pinsCount: pinIds.length,
        nodes: pinIds.map((pid, position) => ({
          pinId: pid,
          title: pinTitleById.get(pid) || `Pin #${pid}`,
          position,
        })),
      };
    });

    const benchList = new LinkedList();
    const firstBoardNodes = boardsData[0] ? boardsData[0].nodes : [];
    for (const n of firstBoardNodes) {
      benchList.insertAtTail(n.pinId);
    }
    const tListStart = performance.now();
    benchList.insertAtHead(-1);
    if (firstBoardNodes.length > 0) {
      benchList.search(firstBoardNodes[firstBoardNodes.length - 1].pinId);
    }
    benchList.deleteByPinId(-1);
    const tListMs = Number((performance.now() - tListStart).toFixed(4));

    // 3. Measure Trie lookup on current indexed terms
    const sampleTerm =
      pinRows[0]?.title?.slice(0, 2) || userRows[0]?.username?.slice(0, 2) || 'a';
    const tTrieStart = performance.now();
    searchTrie.autocomplete(sampleTerm, 10);
    const tTrieMs = Number((performance.now() - tTrieStart).toFixed(4));

    // 4. Graph snapshot & BFS measurement
    const graphJson = followGraph.toJSON();
    const userMap = new Map(userRows.map((u) => [u.id, u.username]));
    const graphNodes = userRows.map((u) => ({ id: u.id, username: u.username }));
    const graphEdges = graphJson.edges.map((e) => ({
      from: e.from,
      to: e.to,
      fromUsername: userMap.get(e.from) || String(e.from),
      toUsername: userMap.get(e.to) || String(e.to),
    }));

    const tGraphStart = performance.now();
    if (graphNodes.length >= 2) {
      followGraph.shortestPath(graphNodes[0].id, graphNodes[graphNodes.length - 1].id);
    }
    const tGraphMs = Number((performance.now() - tGraphStart).toFixed(4));

    const benchmarks = [
      {
        structure: 'Max-Heap',
        feature: 'Home Feed Priority Ranking',
        operation: 'Insert + ExtractMax',
        bigO: 'O(log n)',
        dataSize: `${scoredPins.length} pins`,
        measuredMs: tHeapMs,
      },
      {
        structure: 'Singly Linked List',
        feature: 'Board Pin Ordering',
        operation: 'Insert Head O(1) + Search O(n)',
        bigO: 'O(1) / O(n)',
        dataSize: `${totalListNodes} nodes (${boardsData.length} boards)`,
        measuredMs: tListMs,
      },
      {
        structure: 'Prefix Trie',
        feature: 'Search Autocomplete',
        operation: 'Prefix Walk + DFS',
        bigO: 'O(L)',
        dataSize: `${searchTrie.wordCount} terms`,
        measuredMs: tTrieMs,
      },
      {
        structure: 'Directed Graph',
        feature: 'Follow Network & Shortest Path',
        operation: 'BFS Traversal',
        bigO: 'O(V + E)',
        dataSize: `${graphNodes.length}V, ${graphEdges.length}E`,
        measuredMs: tGraphMs,
      },
    ];

    res.json({
      heap: {
        size: heapSnapshot.length,
        items: heapSnapshot,
        weights: FEED_WEIGHTS,
      },
      boards: boardsData,
      trie: {
        wordCount: searchTrie.wordCount,
      },
      graph: {
        nodes: graphNodes,
        edges: graphEdges,
      },
      benchmarks,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/dslab/trie?prefix=...
 * Inspects the Trie prefix path and child subtree for live SVG visualization.
 */
router.get('/trie', (req, res) => {
  const prefix = typeof req.query.prefix === 'string' ? req.query.prefix.trim() : '';
  const start = performance.now();
  const inspection = searchTrie.inspectPrefix(prefix, 35);
  const suggestions = prefix ? searchTrie.autocomplete(prefix, 10) : [];
  const elapsedMs = Number((performance.now() - start).toFixed(4));

  res.json({
    ...inspection,
    suggestions,
    elapsedMs,
  });
});

/**
 * GET /api/dslab/graph-path?from=&to=
 * Computes BFS shortest path with performance.now() timing for the DS Lab Graph view.
 */
router.get('/graph-path', (req, res) => {
  const fromId = Number(req.query.from);
  const toId = Number(req.query.to);

  if (!Number.isInteger(fromId) || !Number.isInteger(toId)) {
    return res.status(400).json({ error: 'Valid from and to user IDs are required.' });
  }

  const start = performance.now();
  const path = followGraph.shortestPath(fromId, toId);
  const elapsedMs = Number((performance.now() - start).toFixed(4));

  res.json({
    found: Boolean(path),
    path: path || [],
    hops: path ? path.length - 1 : null,
    elapsedMs,
  });
});

module.exports = router;
