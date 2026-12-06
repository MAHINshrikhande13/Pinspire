/**
 * ============================================================================
 * Pinspire — Prefix Trie for Search Autocomplete (ds/Trie.js)
 * ============================================================================
 * Character-by-character Prefix Tree using `Map<char, TrieNode>` at each node.
 *
 * Indexes real searchable terms from MySQL:
 *   - Pin titles    (type: 'pin',   id: pin.id)
 *   - Pin tags      (type: 'tag',   id: pin.id)
 *   - Board names   (type: 'board', id: board.id)
 *   - Usernames     (type: 'user',  id: user.id)
 *
 * Lookups depend only on the query length L — O(L) — independent of total
 * number of terms stored in the database.
 * ============================================================================
 */

class TrieNode {
  constructor() {
    /** @type {Map<string, TrieNode>} */
    this.children = new Map();
    this.isEndOfWord = false;
    /** @type {Array<{ term: string, type: string, id: number|string|null }>} */
    this.records = [];
  }
}

class Trie {
  constructor() {
    this.root = new TrieNode();
    this.wordCount = 0;
  }

  /**
   * Inserts a term and optional metadata into the Trie.
   * Case-insensitive for character traversal while preserving original display text.
   * Time Complexity: O(L), where L = term.length
   * Space Complexity: O(L) worst case when creating new nodes
   * @param {string} term
   * @param {{ type?: string, id?: number|string|null }} [meta]
   */
  insert(term, meta = {}) {
    if (typeof term !== 'string') return;
    const clean = term.trim();
    if (!clean) return;

    const normalized = clean.toLowerCase();
    let curr = this.root;

    for (const ch of normalized) {
      if (!curr.children.has(ch)) {
        curr.children.set(ch, new TrieNode());
      }
      curr = curr.children.get(ch);
    }

    if (!curr.isEndOfWord) {
      curr.isEndOfWord = true;
      this.wordCount++;
    }

    const type = meta.type || 'term';
    const id = meta.id !== undefined ? meta.id : null;

    // Avoid duplicate identical records on the same terminal node
    const exists = curr.records.some(
      (r) => r.term.toLowerCase() === normalized && r.type === type && r.id === id
    );
    if (!exists) {
      curr.records.push({ term: clean, type, id });
    }
  }

  /**
   * Checks whether an exact term exists in the Trie.
   * Time Complexity: O(L), where L = word.length
   * @param {string} word
   * @returns {boolean}
   */
  search(word) {
    if (typeof word !== 'string') return false;
    const node = this._findNode(word.trim().toLowerCase());
    return Boolean(node && node.isEndOfWord);
  }

  /**
   * Checks whether any stored term begins with `prefix`.
   * Time Complexity: O(P), where P = prefix.length
   * @param {string} prefix
   * @returns {boolean}
   */
  startsWith(prefix) {
    if (typeof prefix !== 'string') return false;
    const clean = prefix.trim().toLowerCase();
    if (!clean) return false;
    return this._findNode(clean) !== null;
  }

  /**
   * Deletes a term (or a specific metadata record for that term) and prunes
   * unused nodes along the branch.
   * Time Complexity: O(L), where L = word.length
   * @param {string} word
   * @param {{ type?: string, id?: number|string|null }|null} [meta=null]
   * @returns {boolean}
   */
  delete(word, meta = null) {
    if (typeof word !== 'string') return false;
    const normalized = word.trim().toLowerCase();
    if (!normalized) return false;

    let deleted = false;

    const removeRecursive = (node, depth) => {
      if (depth === normalized.length) {
        if (!node.isEndOfWord) return false;

        if (meta) {
          const before = node.records.length;
          node.records = node.records.filter(
            (r) => !(r.type === (meta.type || 'term') && r.id === (meta.id ?? null))
          );
          deleted = node.records.length < before;
          if (node.records.length === 0) {
            node.isEndOfWord = false;
            this.wordCount = Math.max(0, this.wordCount - 1);
          }
        } else {
          deleted = true;
          node.records = [];
          node.isEndOfWord = false;
          this.wordCount = Math.max(0, this.wordCount - 1);
        }

        return !node.isEndOfWord && node.children.size === 0;
      }

      const ch = normalized[depth];
      const child = node.children.get(ch);
      if (!child) return false;

      const shouldPruneChild = removeRecursive(child, depth + 1);
      if (shouldPruneChild) {
        node.children.delete(ch);
        return !node.isEndOfWord && node.children.size === 0;
      }
      return false;
    };

    removeRecursive(this.root, 0);
    return deleted;
  }

  /**
   * Returns up to `limit` autocomplete suggestions matching `prefix`.
   * Walks to the prefix node in O(P) then runs DFS over the subtree.
   * Time Complexity: O(P + K), where P = prefix.length and K = nodes visited in subtree
   * @param {string} prefix
   * @param {number} [limit=10]
   * @returns {Array<{ term: string, type: string, id: number|string|null }>}
   */
  autocomplete(prefix, limit = 10) {
    if (typeof prefix !== 'string') return [];
    const normalized = prefix.trim().toLowerCase();
    if (!normalized) return [];

    const prefixNode = this._findNode(normalized);
    if (!prefixNode) return [];

    const results = [];
    const seen = new Set();

    const dfs = (node) => {
      if (results.length >= limit) return;

      if (node.isEndOfWord) {
        for (const rec of node.records) {
          const dedupKey = `${rec.type}:${rec.id}:${rec.term.toLowerCase()}`;
          if (!seen.has(dedupKey)) {
            seen.add(dedupKey);
            results.push(rec);
            if (results.length >= limit) return;
          }
        }
      }

      // Deterministic alphabetical traversal of child characters
      const sortedKeys = Array.from(node.children.keys()).sort();
      for (const ch of sortedKeys) {
        dfs(node.children.get(ch));
        if (results.length >= limit) return;
      }
    };

    dfs(prefixNode);
    return results;
  }

  /**
   * Inspects the prefix path and immediate subtree for DS Lab visualization.
   * Time Complexity: O(P + K)
   * @param {string} prefix
   * @param {number} [maxSubtreeNodes=30]
   */
  inspectPrefix(prefix, maxSubtreeNodes = 30) {
    const normalized = typeof prefix === 'string' ? prefix.trim().toLowerCase() : '';
    const path = [];
    let curr = this.root;
    let found = true;

    for (const ch of normalized) {
      if (!curr.children.has(ch)) {
        found = false;
        break;
      }
      curr = curr.children.get(ch);
      path.push({
        char: ch,
        isEndOfWord: curr.isEndOfWord,
        childCount: curr.children.size,
        records: curr.records.slice(),
      });
    }

    const subtree = [];
    if (found) {
      const collect = (node, label, depth) => {
        if (subtree.length >= maxSubtreeNodes) return;
        subtree.push({
          label,
          depth,
          isEndOfWord: node.isEndOfWord,
          children: Array.from(node.children.keys()).sort(),
          records: node.records.slice(),
        });
        for (const ch of Array.from(node.children.keys()).sort()) {
          collect(node.children.get(ch), label + ch, depth + 1);
        }
      };
      collect(curr, normalized || 'ROOT', 0);
    }

    return {
      prefix: normalized,
      found,
      path,
      subtree,
      wordCount: this.wordCount,
    };
  }

  /**
   * Traverses down the Trie for a prefix/word string.
   * Time Complexity: O(L)
   * @private
   */
  _findNode(str) {
    let curr = this.root;
    for (const ch of str) {
      if (!curr.children.has(ch)) {
        return null;
      }
      curr = curr.children.get(ch);
    }
    return curr;
  }

  /**
   * Resets the Trie (used before rebuilding from MySQL).
   * Time Complexity: O(1)
   */
  clear() {
    this.root = new TrieNode();
    this.wordCount = 0;
  }
}

module.exports = { Trie, TrieNode };
