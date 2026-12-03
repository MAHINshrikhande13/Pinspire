const assert = require('assert');
const { performance } = require('perf_hooks');
const Graph = require('../ds/Graph');

console.log('--- Running Graph Tests ---');

const graph = new Graph();

// 1. Add users & edge cases
[1, 2, 3, 4, 5, 6].forEach((id) => graph.addUser(id));

// Self-follow must be rejected
assert.strictEqual(graph.follow(1, 1), false);

// Follow & duplicate follow prevention
assert.strictEqual(graph.follow(1, 2), true);
assert.strictEqual(graph.follow(1, 2), false); // duplicate
assert.strictEqual(graph.follow(1, 3), true);
assert.strictEqual(graph.isFollowing(1, 2), true);
assert.strictEqual(graph.isFollowing(2, 1), false);

// 2. Followers & Following lists
assert.deepStrictEqual(graph.getFollowing(1).sort(), [2, 3]);
assert.deepStrictEqual(graph.getFollowers(2), [1]);

// 3. Mutual followers (both 1 and 4 follow 2 and 3? Let's test followers of 2 and 3)
// User 1 follows 2 & 3, and User 4 follows 2 & 3 -> mutual followers of (2, 3) are [1, 4]
graph.follow(4, 2);
graph.follow(4, 3);
assert.deepStrictEqual(graph.getMutualFollowers(2, 3).sort(), [1, 4]);

// 4. Suggest connections (BFS depth 2)
// 1 follows 2 and 3.
// Both 2 and 3 follow 5 (2 mutual bridges).
// Only 2 follows 6 (1 mutual bridge).
graph.follow(2, 5);
graph.follow(3, 5);
graph.follow(2, 6);

const suggestions = graph.suggestConnections(1);
assert.deepStrictEqual(suggestions, [
  { userId: 5, mutualCount: 2 },
  { userId: 6, mutualCount: 1 }
]);

// 5. Shortest path (BFS)
// 1 -> 2 -> 5 -> 4
graph.follow(5, 4);
assert.deepStrictEqual(graph.shortestPath(1, 5), [1, 2, 5]);
assert.deepStrictEqual(graph.shortestPath(1, 4), [1, 2, 5, 4]);
assert.deepStrictEqual(graph.shortestPath(1, 1), [1]);

// Unreachable user (User 6 has no outgoing edges)
assert.deepStrictEqual(graph.shortestPath(6, 1), []);
assert.deepStrictEqual(graph.shortestPath(1, 999), []);

// 6. Unfollow
assert.strictEqual(graph.unfollow(1, 2), true);
assert.strictEqual(graph.unfollow(1, 2), false);
assert.strictEqual(graph.isFollowing(1, 2), false);

// 7. Time complexity sanity check
const perfGraph = new Graph();
const t0 = performance.now();
for (let i = 1; i <= 500; i += 1) {
  perfGraph.addUser(i);
  if (i > 1) perfGraph.follow(i - 1, i);
}
const path = perfGraph.shortestPath(1, 500);
const elapsed = (performance.now() - t0).toFixed(2);
assert.strictEqual(path.length, 500);
console.log(`Graph 500-node BFS shortestPath passed in ${elapsed} ms`);
console.log('ALL GRAPH TESTS PASSED!\n');
