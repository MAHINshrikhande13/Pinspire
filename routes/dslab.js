const express = require('express');
const { performance } = require('perf_hooks');
const { pool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const MaxHeap = require('../ds/MaxHeap');
const { LinkedList } = require('../ds/LinkedList');
const { followGraph, boardLists, searchTrie } = require('../services/dsSync');
const { calculatePinScore } = require('./feed');

const router = express.Router();

/**
 * Serializes a bounded snapshot of the Trie for DS Lab visualization.
 */
function serializeTrie(node, char = 'ROOT', depth = 0, maxDepth = 5, maxNodes = 80, counter = { count: 0 }) {
  if (!node || depth > maxDepth || counter.count >= maxNodes) return null;
  counter.count += 1;

  const children = [];
  for (const [ch, childNode] of node.children.entries()) {
    if (counter.count >= maxNodes) break;
    const serialized = serializeTrie(childNode, ch, depth + 1, maxDepth, maxNodes, counter);
    if (serialized) children.push(serialized);
  }

  return {
    char,
    isEndOfWord: node.isEndOfWord,
    entries: node.entries.slice(0, 5),
    children
  };
}

/**
 * Measures real execution times (in ms) on current data using performance.now().
 */
function runBenchmarks(pinItems, sampleBoardList, samplePrefix, sampleUserId) {
  const results = [];

  // 1. Heap Insert
  const benchHeap = new MaxHeap((item) => item.score);
  const tHeapInsert0 = performance.now();
  for (const item of pinItems) {
    benchHeap.insert(item);
  }
  const heapInsertMs = performance.now() - tHeapInsert0;
  results.push({
    ds: 'Heap',
    operation: 'Insert',
    complexity: 'O(log n)',
    timeMs: Number(heapInsertMs.toFixed(4))
  });

  // 2. Heap Extract Max
  const tHeapExt0 = performance.now();
  benchHeap.extractMax();
  const heapExtMs = performance.now() - tHeapExt0;
  results.push({
    ds: 'Heap',
    operation: 'Extract Max',
    complexity: 'O(log n)',
    timeMs: Number(heapExtMs.toFixed(4))
  });

  // 3. Linked List Insert at head
  const benchList = new LinkedList();
  if (sampleBoardList) {
    sampleBoardList.traverse().forEach((pid) => benchList.insertAtTail(pid));
  }
  const tLLHead0 = performance.now();
  benchList.insertAtHead(999999);
  const llHeadMs = performance.now() - tLLHead0;
  results.push({
    ds: 'Linked List',
    operation: 'Insert at head',
    complexity: 'O(1)',
    timeMs: Number(llHeadMs.toFixed(4))
  });

  // 4. Linked List Search
  const searchTarget = sampleBoardList && sampleBoardList.size() > 0
    ? sampleBoardList.traverse()[sampleBoardList.size() - 1]
    : 999999;
  const tLLSearch0 = performance.now();
  benchList.search(searchTarget);
  const llSearchMs = performance.now() - tLLSearch0;
  results.push({
    ds: 'Linked List',
    operation: 'Search',
    complexity: 'O(n)',
    timeMs: Number(llSearchMs.toFixed(4))
  });

  // 5. Linked List Delete by ID
  const tLLDel0 = performance.now();
  benchList.deleteByPinId(999999);
  const llDelMs = performance.now() - tLLDel0;
  results.push({
    ds: 'Linked List',
    operation: 'Delete by ID',
    complexity: 'O(n)',
    timeMs: Number(llDelMs.toFixed(4))
  });

  // 6. Trie Search
  const term = samplePrefix || 'pinspire';
  const tTrieSearch0 = performance.now();
  searchTrie.search(term);
  const trieSearchMs = performance.now() - tTrieSearch0;
  results.push({
    ds: 'Trie',
    operation: 'Search',
    complexity: 'O(L)',
    timeMs: Number(trieSearchMs.toFixed(4))
  });

  // 7. Trie Autocomplete
  const prefix = term.slice(0, 2);
  const tTrieAuto0 = performance.now();
  searchTrie.autocomplete(prefix, 10);
  const trieAutoMs = performance.now() - tTrieAuto0;
  results.push({
    ds: 'Trie',
    operation: 'Autocomplete',
    complexity: 'Depends on prefix and results',
    timeMs: Number(trieAutoMs.toFixed(4))
  });

  // 8. Graph BFS
  const tGraphBfs0 = performance.now();
  followGraph.suggestConnections(sampleUserId);
  const graphBfsMs = performance.now() - tGraphBfs0;
  results.push({
    ds: 'Graph',
    operation: 'BFS',
    complexity: 'O(V + E)',
    timeMs: Number(graphBfsMs.toFixed(4))
  });

  return results;
}

/**
 * GET /api/dslab/overview
 * Returns live snapshots of all 4 data structures and performance measurements.
 */
router.get('/overview', requireAuth, async (req, res) => {
  try {
    // 1. Heap data from real pins
    const { rows: pinRows } = await pool.query('SELECT id, user_id, title, likes_count, saves_count, created_at FROM pins');
    const nowMs = Date.now();
    const heap = new MaxHeap((item) => item.score);
    const pinItems = pinRows.map((p) => {
      const { score, breakdown } = calculatePinScore(p, req.user.id, nowMs);
      const item = { id: p.id, title: p.title, score, breakdown };
      heap.insert(item);
      return item;
    });

    // 2. Boards & LinkedLists
    const { rows: boardRows } = await pool.query(
      `SELECT b.id, b.name, u.username
       FROM boards b
       JOIN users u ON b.user_id = u.id
       ORDER BY b.created_at DESC`
    );
    const boards = boardRows.map((b) => {
      const list = boardLists.get(b.id);
      return {
        id: b.id,
        name: b.name,
        username: b.username,
        nodes: list ? list.traverse() : []
      };
    });

    // 3. Graph users & edges
    const { rows: userRows } = await pool.query('SELECT id, username FROM users ORDER BY id ASC');
    const { rows: followRows } = await pool.query('SELECT follower_id, following_id FROM follows');

    // 4. Trie snapshot
    const trieSnapshot = serializeTrie(searchTrie.root);

    // 5. Performance benchmarks on live data
    const sampleBoardList = boardRows.length > 0 ? boardLists.get(boardRows[0].id) : null;
    const samplePrefix = pinRows.length > 0 ? pinRows[0].title : '';
    const benchmarks = runBenchmarks(pinItems, sampleBoardList, samplePrefix, req.user.id);

    return res.status(200).json({
      heap: heap.toArray(),
      boards,
      trie: trieSnapshot,
      graph: {
        nodes: userRows,
        edges: followRows
      },
      benchmarks
    });
  } catch (err) {
    console.error('DS Lab overview error:', err);
    return res.status(500).json({ error: 'Unable to load DS Lab data.' });
  }
});

module.exports = router;
