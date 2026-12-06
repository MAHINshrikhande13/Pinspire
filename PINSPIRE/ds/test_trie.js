const assert = require('assert');
const { Trie } = require('./Trie');

console.log('--- Running Trie.js Unit Tests ---');

const trie = new Trie();

// 1. Insert terms with metadata
trie.insert('Glassmorphism UI', { type: 'pin', id: 1 });
trie.insert('Graph Algorithms', { type: 'pin', id: 2 });
trie.insert('Gradient Mesh', { type: 'tag', id: 1 });
trie.insert('Graph', { type: 'tag', id: 2 });
trie.insert('Minimalist Desk', { type: 'board', id: 10 });

// 2. Exact search & startsWith
assert.strictEqual(trie.search('glassmorphism ui'), true, 'Search should be case-insensitive');
assert.strictEqual(trie.search('Glass'), false, 'Partial prefix is not an exact word');
assert.strictEqual(trie.startsWith('gra'), true);
assert.strictEqual(trie.startsWith('xyz'), false);

// 3. Autocomplete
const grSuggestions = trie.autocomplete('gr', 10);
assert.strictEqual(grSuggestions.length, 3);
assert.deepStrictEqual(
  grSuggestions.map((s) => s.term),
  ['Gradient Mesh', 'Graph', 'Graph Algorithms']
);

const limited = trie.autocomplete('g', 2);
assert.strictEqual(limited.length, 2);

// 4. Delete specific record and delete whole word
assert.strictEqual(trie.delete('Graph', { type: 'tag', id: 2 }), true);
assert.strictEqual(trie.search('Graph'), false);
assert.strictEqual(trie.search('Graph Algorithms'), true, 'Shared prefix branch must remain intact');

assert.strictEqual(trie.delete('Minimalist Desk'), true);
assert.strictEqual(trie.startsWith('min'), false, 'Unused branch should be pruned');

// 5. Inspect prefix for DS Lab
const inspection = trie.inspectPrefix('gl');
assert.strictEqual(inspection.found, true);
assert.strictEqual(inspection.path.length, 2);

console.log('All Trie.js tests passed!');
