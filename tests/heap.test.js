const assert = require('assert');
const { performance } = require('perf_hooks');
const MaxHeap = require('../ds/MaxHeap');

console.log('--- Running MaxHeap Tests ---');

// 1. Empty heap edge cases
const emptyHeap = new MaxHeap();
assert.strictEqual(emptyHeap.size(), 0);
assert.strictEqual(emptyHeap.isEmpty(), true);
assert.strictEqual(emptyHeap.peek(), null);
assert.strictEqual(emptyHeap.extractMax(), null);

// 2. Insert, peek, and size with pin objects
const feedHeap = new MaxHeap();
feedHeap.insert({ id: 1, score: 12.5 });
feedHeap.insert({ id: 2, score: 48.0 });
feedHeap.insert({ id: 3, score: 25.2 });
feedHeap.insert({ id: 4, score: 48.0 }); // duplicate max score
feedHeap.insert({ id: 5, score: -3.0 }); // negative score

assert.strictEqual(feedHeap.size(), 5);
assert.strictEqual(feedHeap.peek().score, 48.0);

// 3. ExtractMax returns items in descending score order
const extractedScores = [];
while (!feedHeap.isEmpty()) {
  extractedScores.push(feedHeap.extractMax().score);
}
assert.deepStrictEqual(extractedScores, [48.0, 48.0, 25.2, 12.5, -3.0]);
assert.strictEqual(feedHeap.size(), 0);
assert.strictEqual(feedHeap.extractMax(), null);

// 4. Custom scoreFn & toArray / clear
const numericHeap = new MaxHeap((n) => n);
[10, 4, 15, 20, 1, 8].forEach((n) => numericHeap.insert(n));
assert.strictEqual(numericHeap.peek(), 20);
assert.strictEqual(numericHeap.toArray().length, 6);
numericHeap.clear();
assert.strictEqual(numericHeap.size(), 0);

// 5. Time complexity sanity check (10,000 inserts + 10,000 extracts)
const perfHeap = new MaxHeap((n) => n);
const t0 = performance.now();
for (let i = 0; i < 10000; i += 1) {
  perfHeap.insert(Math.random() * 100000);
}
let prev = Infinity;
while (!perfHeap.isEmpty()) {
  const val = perfHeap.extractMax();
  assert(val <= prev, 'Heap order violated during extraction');
  prev = val;
}
const elapsed = (performance.now() - t0).toFixed(2);
console.log(`MaxHeap 10k insert+extract passed in ${elapsed} ms`);
console.log('ALL MAXHEAP TESTS PASSED!\n');
