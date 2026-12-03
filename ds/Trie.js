/**
 * Trie Node storing character children, end-of-word flag, and associated terms/IDs.
 */
class TrieNode {
  /**
   * Time Complexity: O(1)
   */
  constructor() {
    this.children = new Map();
    this.isEndOfWord = false;
    // Stores objects: { term: string, pinId: number|null, type: 'pin'|'board'|'user', refId?: number }
    this.entries = [];
  }
}

/**
 * Manual Prefix Trie Implementation
 * Used in PINSPIRE for real-time search autocomplete across pin titles, tags, boards, and usernames.
 */
class Trie {
  /**
   * Initializes an empty Trie with a root node.
   * Time Complexity: O(1)
   */
  constructor() {
    this.root = new TrieNode();
  }

  /**
   * Inserts a word and optional metadata (pinId, type, refId) into the Trie.
   * Time Complexity: O(L), where L is the length of the word.
   * @param {string} word
   * @param {object} [meta]
   */
  insert(word, meta = {}) {
    if (typeof word !== 'string') return;
    const rawTerm = word.trim();
    const normalized = rawTerm.toLowerCase();
    if (!normalized) return;

    let current = this.root;
    for (const ch of normalized) {
      if (!current.children.has(ch)) {
        current.children.set(ch, new TrieNode());
      }
      current = current.children.get(ch);
    }

    current.isEndOfWord = true;

    const entry = {
      term: rawTerm,
      pinId: meta.pinId !== undefined ? meta.pinId : null,
      type: meta.type || 'pin',
      refId: meta.refId !== undefined ? meta.refId : null
    };

    const alreadyExists = current.entries.some(
      (e) =>
        e.term.toLowerCase() === normalized &&
        e.pinId === entry.pinId &&
        e.type === entry.type &&
        e.refId === entry.refId
    );

    if (!alreadyExists) {
      current.entries.push(entry);
    }
  }

  /**
   * Checks whether an exact word exists in the Trie.
   * Time Complexity: O(L), where L is the length of the word.
   * @param {string} word
   * @returns {boolean}
   */
  search(word) {
    const node = this._findNode(word);
    return Boolean(node && node.isEndOfWord);
  }

  /**
   * Checks whether any word in the Trie starts with the given prefix.
   * Time Complexity: O(P), where P is the length of the prefix.
   * @param {string} prefix
   * @returns {boolean}
   */
  startsWith(prefix) {
    return this._findNode(prefix) !== null;
  }

  /**
   * Returns autocomplete suggestions matching the prefix, up to `limit` items.
   * Time Complexity: O(P + K), where P is prefix length and K is total characters
   * visited in the matching subtree until `limit` results are collected.
   * @param {string} prefix
   * @param {number} [limit=10]
   * @returns {Array<{ term: string, pinId: number|null, type: string, refId: number|null }>}
   */
  autocomplete(prefix, limit = 10) {
    if (typeof prefix !== 'string' || limit <= 0) return [];
    const normalized = prefix.trim().toLowerCase();
    if (!normalized) return [];

    const startNode = this._findNode(normalized);
    if (!startNode) return [];

    const results = [];
    this._collectEntries(startNode, results, limit);
    return results;
  }

  /**
   * Deletes a word (or a specific pinId entry for a word) from the Trie,
   * pruning unused nodes bottom-up.
   * Time Complexity: O(L), where L is the length of the word.
   * @param {string} word
   * @param {number|null} [pinId=null] - If provided, removes only entries matching this pinId.
   * @returns {boolean} True if something was deleted.
   */
  delete(word, pinId = null) {
    if (typeof word !== 'string') return false;
    const normalized = word.trim().toLowerCase();
    if (!normalized) return false;

    let deleted = false;

    const removeRecursive = (node, depth) => {
      if (depth === normalized.length) {
        if (!node.isEndOfWord) return false;

        if (pinId !== null) {
          const before = node.entries.length;
          node.entries = node.entries.filter((e) => e.pinId !== pinId);
          deleted = node.entries.length < before;
          if (node.entries.length === 0) {
            node.isEndOfWord = false;
          }
        } else {
          node.entries = [];
          node.isEndOfWord = false;
          deleted = true;
        }

        return !node.isEndOfWord && node.children.size === 0;
      }

      const ch = normalized[depth];
      const child = node.children.get(ch);
      if (!child) return false;

      const shouldPruneChild = removeRecursive(child, depth + 1);
      if (shouldPruneChild) {
        node.children.delete(ch);
      }

      return !node.isEndOfWord && node.children.size === 0;
    };

    removeRecursive(this.root, 0);
    return deleted;
  }

  /**
   * Traverses the Trie for the given string and returns the final node or null.
   * Time Complexity: O(L)
   * @private
   */
  _findNode(str) {
    if (typeof str !== 'string') return null;
    const normalized = str.trim().toLowerCase();
    if (!normalized) return null;

    let current = this.root;
    for (const ch of normalized) {
      if (!current.children.has(ch)) {
        return null;
      }
      current = current.children.get(ch);
    }
    return current;
  }

  /**
   * Depth-first traversal collecting word entries up to `limit`.
   * Time Complexity: O(K)
   * @private
   */
  _collectEntries(node, results, limit) {
    if (results.length >= limit) return;

    if (node.isEndOfWord) {
      for (const entry of node.entries) {
        if (results.length >= limit) return;
        results.push(entry);
      }
    }

    for (const childNode of node.children.values()) {
      if (results.length >= limit) return;
      this._collectEntries(childNode, results, limit);
    }
  }
}

module.exports = {
  Trie,
  TrieNode
};
