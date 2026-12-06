const { pool } = require('../config/db');
const Graph = require('../ds/Graph');
const { LinkedList } = require('../ds/LinkedList');
const { Trie } = require('../ds/Trie');

// Shared in-memory Data Structure instances
const followGraph = new Graph();
const boardLists = new Map(); // Map<boardId, LinkedList>
const searchTrie = new Trie();

/**
 * Rebuilds the in-memory Follow Graph from real MySQL `users` and `follows` records.
 * Called once at server startup.
 */
async function rebuildGraph() {
  const { rows: users } = await pool.query('SELECT id FROM users');
  const { rows: follows } = await pool.query('SELECT follower_id, following_id FROM follows');

  followGraph.adjacencyList.clear();
  followGraph.reverseAdjacencyList.clear();

  for (const user of users) {
    followGraph.addUser(user.id);
  }

  for (const edge of follows) {
    followGraph.follow(edge.follower_id, edge.following_id);
  }

  console.log(
    `FollowGraph rebuilt: ${users.length} users (vertices), ${follows.length} follows (edges)`
  );
}

/**
 * Rebuilds each Board's singly LinkedList from MySQL `boards` and `board_pins`
 * ordered by `position ASC`. Called once at server startup.
 */
async function rebuildBoardLists() {
  const { rows: boards } = await pool.query('SELECT id FROM boards');
  const { rows: boardPins } = await pool.query(
    'SELECT board_id, pin_id, position FROM board_pins ORDER BY board_id ASC, position ASC'
  );

  boardLists.clear();

  for (const board of boards) {
    boardLists.set(board.id, new LinkedList());
  }

  for (const row of boardPins) {
    if (!boardLists.has(row.board_id)) {
      boardLists.set(row.board_id, new LinkedList());
    }
    boardLists.get(row.board_id).insertAtTail(row.pin_id);
  }

  console.log(
    `BoardLinkedLists rebuilt: ${boards.length} boards, ${boardPins.length} saved pin nodes`
  );
}

/**
 * Returns the LinkedList for a board, creating one if missing.
 */
function getOrCreateBoardList(boardId) {
  if (!boardLists.has(boardId)) {
    boardLists.set(boardId, new LinkedList());
  }
  return boardLists.get(boardId);
}

/**
 * Indexes a user's username into the Search Trie.
 */
function indexUserInTrie(user) {
  if (!user || !user.username) return;
  searchTrie.insert(user.username, { type: 'user', refId: user.id, pinId: null });
}

/**
 * Indexes a board's name into the Search Trie.
 */
function indexBoardInTrie(board) {
  if (!board || !board.name) return;
  searchTrie.insert(board.name, { type: 'board', refId: board.id, pinId: null });
}

/**
 * Indexes a pin's title and tags into the Search Trie.
 */
function indexPinInTrie(pin) {
  if (!pin) return;
  if (pin.title) {
    searchTrie.insert(pin.title, { type: 'pin', pinId: pin.id, refId: pin.id });
    // Also index individual words of the title for partial keyword matching
    pin.title.split(/\s+/).forEach((word) => {
      const cleaned = word.trim();
      if (cleaned.length >= 2) {
        searchTrie.insert(cleaned, { type: 'pin', pinId: pin.id, refId: pin.id });
      }
    });
  }
  if (pin.tags) {
    pin.tags.split(',').forEach((tag) => {
      const cleaned = tag.trim();
      if (cleaned) {
        searchTrie.insert(cleaned, { type: 'tag', pinId: pin.id, refId: pin.id });
      }
    });
  }
}

/**
 * Removes a deleted pin's title and tags from the Search Trie.
 */
function removePinFromTrie(pin) {
  if (!pin) return;
  if (pin.title) {
    searchTrie.delete(pin.title, pin.id);
    pin.title.split(/\s+/).forEach((word) => {
      const cleaned = word.trim();
      if (cleaned.length >= 2) {
        searchTrie.delete(cleaned, pin.id);
      }
    });
  }
  if (pin.tags) {
    pin.tags.split(',').forEach((tag) => {
      const cleaned = tag.trim();
      if (cleaned) {
        searchTrie.delete(cleaned, pin.id);
      }
    });
  }
}

/**
 * Rebuilds the in-memory Search Trie from actual MySQL users, boards, and pins.
 * Called once at server startup.
 */
async function rebuildTrie() {
  const { rows: users } = await pool.query('SELECT id, username FROM users');
  const { rows: boards } = await pool.query('SELECT id, name FROM boards');
  const { rows: pins } = await pool.query('SELECT id, title, tags FROM pins');

  searchTrie.root = new (require('../ds/Trie').TrieNode)();

  users.forEach(indexUserInTrie);
  boards.forEach(indexBoardInTrie);
  pins.forEach(indexPinInTrie);

  console.log(
    `SearchTrie rebuilt: ${users.length} users, ${boards.length} boards, ${pins.length} pins indexed`
  );
}

module.exports = {
  followGraph,
  boardLists,
  searchTrie,
  rebuildGraph,
  rebuildBoardLists,
  rebuildTrie,
  getOrCreateBoardList,
  indexUserInTrie,
  indexBoardInTrie,
  indexPinInTrie,
  removePinFromTrie
};
