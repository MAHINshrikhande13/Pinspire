const assert = require('assert');
const { performance } = require('perf_hooks');
const { Trie } = require('../ds/Trie');

console.log('--- Running Trie Tests ---');

const trie = new Trie();

// 1. Empty trie edge cases
assert.strictEqual(trie.search('nature'), false);
assert.strictEqual(trie.startsWith('nat'), false);
assert.deepStrictEqual(trie.autocomplete('nat'), []);
assert.strictEqual(trie.delete('nature'), false);

// 2. Insert pins, tags, boards, and users
trie.insert('Nature Wallpaper', { pinId: 1, type: 'pin' });
trie.insert('Nature', { pinId: 2, type: 'tag' });
trie.insert('Natural Light', { pinId: 3, type: 'pin' });
trie.insert('Minimal Workspace', { pinId: 4, type: 'pin' });
trie.insert('Minimalist Room', { pinId: 5, type: 'board' });

// 3. search & startsWith (case-insensitive)
assert.strictEqual(trie.search('nature'), true);
assert.strictEqual(trie.search('NATURE WALLPAPER'), true);
assert.strictEqual(trie.search('Natur'), false);
assert.strictEqual(trie.startsWith('nat'), true);
assert.strictEqual(trie.startsWith('xyz'), false);

// 4. autocomplete with limit
const natResults = trie.autocomplete('nat', 10);
assert.strictEqual(natResults.length, 3);

const limitedResults = trie.autocomplete('nat', 2);
assert.strictEqual(limitedResults.length, 2);

// 5. delete without breaking shared prefixes
assert.strictEqual(trie.delete('Nature'), true);
assert.strictEqual(trie.search('Nature'), false);
assert.strictEqual(trie.search('Nature Wallpaper'), true); // longer word preserved!
assert.strictEqual(trie.startsWith('nat'), true);

// 6. delete specific pinId entry
trie.insert('Minimal', { pinId: 10, type: 'pin' });
trie.insert('Minimal', { pinId: 11, type: 'pin' });
assert.strictEqual(trie.delete('Minimal', 10), true);
assert.strictEqual(trie.search('Minimal'), true); // pinId 11 still present
assert.strictEqual(trie.delete('Minimal', 11), true);
assert.strictEqual(trie.search('Minimal'), false); // now removed

// 7. Time complexity sanity check
const perfTrie = new Trie();
const t0 = performance.now();
for (let i = 0; i < 2000; i += 1) {
  perfTrie.insert(`design_idea_${i}`, { pinId: i, type: 'pin' });
}
const auto = perfTrie.autocomplete('design_idea_19', 5);
const elapsed = (performance.now() - t0).toFixed(2);
assert.strictEqual(auto.length, 5);
console.log(`Trie 2k inserts + autocomplete passed in ${elapsed} ms`);
console.log('ALL TRIE TESTS PASSED!\n');
