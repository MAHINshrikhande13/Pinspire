const assert = require('assert');
const { LinkedList } = require('./LinkedList');

console.log('--- Running LinkedList.js Unit Tests ---');

const board = new LinkedList();
assert.strictEqual(board.size(), 0);
assert.deepStrictEqual(board.traverse(), []);

// 1. Insert at head & tail
board.insertAtTail(10);
board.insertAtTail(20);
board.insertAtHead(5);
assert.deepStrictEqual(board.traverse(), [5, 10, 20]);
assert.strictEqual(board.size(), 3);

// 2. Insert at position
board.insertAtPosition(15, 2); // [5, 10, 15, 20]
board.insertAtPosition(1, 0);  // [1, 5, 10, 15, 20]
board.insertAtPosition(25, 99); // clamped to tail -> [1, 5, 10, 15, 20, 25]
assert.deepStrictEqual(board.traverse(), [1, 5, 10, 15, 20, 25]);
assert.strictEqual(board.size(), 6);

// 3. Search
assert.strictEqual(board.search(15), 3);
assert.strictEqual(board.search(999), -1);

// 4. Delete by pinId (head, middle, tail, missing)
assert.strictEqual(board.deleteByPinId(1), true);
assert.strictEqual(board.deleteByPinId(15), true);
assert.strictEqual(board.deleteByPinId(25), true);
assert.strictEqual(board.deleteByPinId(999), false);
assert.deepStrictEqual(board.traverse(), [5, 10, 20]);
assert.strictEqual(board.head.pinId, 5);
assert.strictEqual(board.tail.pinId, 20);

// 5. Move pin (relinking nodes for board reordering)
assert.strictEqual(board.movePin(20, 0), true);
assert.deepStrictEqual(board.traverse(), [20, 5, 10]);

// 6. Reverse in-place
board.reverse();
assert.deepStrictEqual(board.traverse(), [10, 5, 20]);
assert.strictEqual(board.head.pinId, 10);
assert.strictEqual(board.tail.pinId, 20);

console.log('All LinkedList.js tests passed!');
