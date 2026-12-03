const assert = require('assert');
const { performance } = require('perf_hooks');
const { LinkedList } = require('../ds/LinkedList');

console.log('--- Running LinkedList Tests ---');

// 1. Empty list edge cases
const list = new LinkedList();
assert.strictEqual(list.size(), 0);
assert.deepStrictEqual(list.traverse(), []);
assert.strictEqual(list.search(101), -1);
assert.strictEqual(list.deleteByPinId(101), false);
list.reverse(); // should not throw on empty
assert.deepStrictEqual(list.traverse(), []);

// 2. insertAtHead, insertAtTail, insertAtPosition
list.insertAtHead(20);
list.insertAtHead(10);
list.insertAtTail(40);
assert.strictEqual(list.insertAtPosition(30, 2), true);
assert.strictEqual(list.insertAtPosition(99, -1), false); // out of bounds
assert.strictEqual(list.insertAtPosition(99, 10), false); // out of bounds

assert.deepStrictEqual(list.traverse(), [10, 20, 30, 40]);
assert.strictEqual(list.size(), 4);

// 3. search
assert.strictEqual(list.search(10), 0);
assert.strictEqual(list.search(30), 2);
assert.strictEqual(list.search(40), 3);
assert.strictEqual(list.search(999), -1);

// 4. reverse (in-place pointer reversal)
list.reverse();
assert.deepStrictEqual(list.traverse(), [40, 30, 20, 10]);

// 5. moveToPosition (reordering via pointer changes)
assert.strictEqual(list.moveToPosition(10, 0), true);
assert.deepStrictEqual(list.traverse(), [10, 40, 30, 20]);
assert.strictEqual(list.moveToPosition(40, 3), true);
assert.deepStrictEqual(list.traverse(), [10, 30, 20, 40]);

// 6. deleteByPinId (head, middle, tail, missing)
assert.strictEqual(list.deleteByPinId(10), true); // head
assert.strictEqual(list.deleteByPinId(20), true); // middle
assert.strictEqual(list.deleteByPinId(40), true); // tail
assert.strictEqual(list.deleteByPinId(999), false); // missing
assert.deepStrictEqual(list.traverse(), [30]);
assert.strictEqual(list.size(), 1);

assert.strictEqual(list.deleteByPinId(30), true); // single remaining node
assert.strictEqual(list.size(), 0);
assert.deepStrictEqual(list.traverse(), []);

// 7. Time complexity sanity check
const perfList = new LinkedList();
const t0 = performance.now();
for (let i = 0; i < 5000; i += 1) {
  perfList.insertAtHead(i);
}
const elapsed = (performance.now() - t0).toFixed(2);
assert.strictEqual(perfList.size(), 5000);
console.log(`LinkedList 5k insertAtHead passed in ${elapsed} ms`);
console.log('ALL LINKEDLIST TESTS PASSED!\n');
