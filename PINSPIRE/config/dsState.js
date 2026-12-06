// ==========================================================================
// PINSPIRE — IN-MEMORY DATA STRUCTURE STATE & DB HYDRATION (config/dsState.js)
// Keeps Express routes clean while rebuilding DS instances from real PostgreSQL data.
// ==========================================================================

const { pool } = require('./db');
const Graph = require('../ds/Graph');
const { LinkedList } = require('../ds/LinkedList');
const { Trie } = require('../ds/Trie');

// Singleton in-memory Directed Graph of user follows
const followGraph = new Graph();

// Map<boardId, LinkedList> storing each board's ordered pin list
const boardLists = new Map();

// Singleton in-memory Prefix Trie for Search Autocomplete
const searchTrie = new Trie();

/**
 * Rebuilds the in-memory Follow Graph from PostgreSQL `users` and `follows` tables.
 * Called once at server startup so in-memory state always matches persistent DB.
 */
async function initGraphFromDB() {
  followGraph.clear();

  const { rows: users } = await pool.query('SELECT id FROM users');
  for (const user of users) {
    followGraph.addUser(user.id);
  }

  const { rows: edges } = await pool.query('SELECT follower_id, following_id FROM follows');
  for (const edge of edges) {
    followGraph.follow(edge.follower_id, edge.following_id);
  }

  const stats = followGraph.getStats();
  console.log(`[DS:Graph] Hydrated from PostgreSQL: ${stats.vertices} users, ${stats.edges} follow edges.`);
  return stats;
}

/**
 * Rebuilds every board's Singly Linked List from PostgreSQL `boards` and `board_pins`
 * ordered by `position ASC`.
 */
async function initBoardsFromDB() {
  boardLists.clear();

  const { rows: boards } = await pool.query('SELECT id FROM boards');
  for (const board of boards) {
    boardLists.set(board.id, new LinkedList());
  }

  const { rows } = await pool.query(
    'SELECT board_id, pin_id, position FROM board_pins ORDER BY board_id ASC, position ASC, id ASC'
  );

  for (const row of rows) {
    if (!boardLists.has(row.board_id)) {
      boardLists.set(row.board_id, new LinkedList());
    }
    boardLists.get(row.board_id).insertAtTail(row.pin_id);
  }

  console.log(`[DS:LinkedList] Hydrated ${boardLists.size} board lists (${rows.length} saved pin nodes).`);
  return { boards: boardLists.size, nodes: rows.length };
}

/**
 * Ensures a board has an initialized LinkedList in memory.
 */
function getOrCreateBoardList(boardId) {
  if (!boardLists.has(boardId)) {
    boardLists.set(boardId, new LinkedList());
  }
  return boardLists.get(boardId);
}

/**
 * Removes a deleted pin from all in-memory board LinkedLists.
 */
function removePinFromAllBoardLists(pinId) {
  for (const list of boardLists.values()) {
    list.deleteByPinId(pinId);
  }
}

/**
 * Indexes a pin's title and comma-separated tags into the search Trie.
 */
function indexPinInTrie(pin) {
  if (!pin) return;
  if (pin.title) {
    searchTrie.insert(pin.title, { type: 'pin', id: pin.id });
  }
  if (pin.tags) {
    const tags = String(pin.tags)
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    for (const tag of tags) {
      searchTrie.insert(tag, { type: 'tag', id: pin.id });
    }
  }
}

/**
 * Removes a deleted pin's title and tag records from the search Trie.
 */
function removePinFromTrie(pin) {
  if (!pin) return;
  if (pin.title) {
    searchTrie.delete(pin.title, { type: 'pin', id: pin.id });
  }
  if (pin.tags) {
    const tags = String(pin.tags)
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    for (const tag of tags) {
      searchTrie.delete(tag, { type: 'tag', id: pin.id });
    }
  }
}

/**
 * Rebuilds the Prefix Trie from real PostgreSQL users, pins (titles + tags), and boards.
 */
async function initTrieFromDB() {
  searchTrie.clear();

  const [usersRes, pinsRes, boardsRes] = await Promise.all([
    pool.query('SELECT id, username FROM users'),
    pool.query('SELECT id, title, tags FROM pins'),
    pool.query('SELECT id, name FROM boards'),
  ]);

  for (const u of usersRes.rows) {
    searchTrie.insert(u.username, { type: 'user', id: u.id });
  }
  for (const p of pinsRes.rows) {
    indexPinInTrie(p);
  }
  for (const b of boardsRes.rows) {
    searchTrie.insert(b.name, { type: 'board', id: b.id });
  }

  console.log(`[DS:Trie] Hydrated ${searchTrie.wordCount} searchable terms from PostgreSQL.`);
  return { wordCount: searchTrie.wordCount };
}

module.exports = {
  followGraph,
  boardLists,
  searchTrie,
  initGraphFromDB,
  initBoardsFromDB,
  initTrieFromDB,
  getOrCreateBoardList,
  removePinFromAllBoardLists,
  indexPinInTrie,
  removePinFromTrie,
};
