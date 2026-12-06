const assert = require('assert');
const MaxHeap = require('./MaxHeap');

console.log('--- Running MaxHeap.js Unit Tests ---');

// 1. Numeric heap tests
const numHeap = new MaxHeap();
assert.strictEqual(numHeap.isEmpty(), true);
assert.strictEqual(numHeap.peek(), null);
assert.strictEqual(numHeap.extractMax(), null);

[15, 42, 7, 99, 23, 64, 1].forEach((n) => numHeap.insert(n));
assert.strictEqual(numHeap.size(), 7);
assert.strictEqual(numHeap.peek(), 99);

const sortedDesc = [];
while (!numHeap.isEmpty()) {
  sortedDesc.push(numHeap.extractMax());
}
assert.deepStrictEqual(sortedDesc, [99, 64, 42, 23, 15, 7, 1]);

// 2. Pin-score object heap tests (matching Home Feed usage)
const pinHeap = new MaxHeap((item) => item.score);
pinHeap.insert({ pinId: 101, title: 'Low', score: 12.5 });
pinHeap.insert({ pinId: 102, title: 'Top', score: 88.4 });
pinHeap.insert({ pinId: 103, title: 'Mid', score: 45.0 });
pinHeap.insert({ pinId: 104, title: 'High', score: 71.2 });

assert.strictEqual(pinHeap.peek().pinId, 102);

const top2 = pinHeap.extractTopK(2);
assert.deepStrictEqual(
  top2.map((p) => p.pinId),
  [102, 104]
);
assert.strictEqual(pinHeap.size(), 2);
assert.strictEqual(pinHeap.extractMax().pinId, 103);
assert.strictEqual(pinHeap.extractMax().pinId, 101);

// 3. Floyd's O(n) buildHeap verification
const batchHeap = new MaxHeap();
batchHeap.buildHeap([10, 5, 30, 20, 50, 40]);
assert.strictEqual(batchHeap.peek(), 50);
assert.deepStrictEqual(batchHeap.extractTopK(6), [50, 40, 30, 20, 10, 5]);

console.log('All MaxHeap.js tests passed!');
