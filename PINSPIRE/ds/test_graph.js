const assert = require('assert');
const Graph = require('./Graph');

console.log('--- Running Graph.js Unit Tests ---');

const graph = new Graph();

// 1. Add vertices and directed edges: 1 -> 2 -> 3 -> 4, 1 -> 5 -> 3
graph.addUser(1);
graph.addUser(2);
graph.addUser(3);
graph.addUser(4);
graph.addUser(5);

assert.strictEqual(graph.follow(1, 1), false, 'Self-follow must be rejected');
assert.strictEqual(graph.follow(1, 2), true);
assert.strictEqual(graph.follow(1, 2), false, 'Duplicate follow must return false');
assert.strictEqual(graph.follow(2, 3), true);
assert.strictEqual(graph.follow(3, 4), true);
assert.strictEqual(graph.follow(1, 5), true);
assert.strictEqual(graph.follow(5, 3), true);

// 2. Check isFollowing, getFollowing, getFollowers
assert.strictEqual(graph.isFollowing(1, 2), true);
assert.strictEqual(graph.isFollowing(2, 1), false, 'Graph is directed');
assert.deepStrictEqual(graph.getFollowing(1).sort(), [2, 5]);
assert.deepStrictEqual(graph.getFollowers(3).sort(), [2, 5]);

// 3. Check mutual followers (both 2 and 5 follow 3; let's have 2 and 5 also follow 6)
graph.follow(2, 6);
graph.follow(5, 6);
assert.deepStrictEqual(graph.getMutualFollowers(3, 6).sort(), [2, 5]);

// 4. BFS depth-2 suggestions for user 1:
// 1 follows {2, 5}. 2 follows {3, 6}. 5 follows {3, 6}.
// Both 3 and 6 have 2 mutual paths from 1.
const suggestions = graph.suggestConnections(1);
assert.strictEqual(suggestions.length, 2);
assert.strictEqual(suggestions[0].mutualCount, 2);
assert.ok([3, 6].includes(suggestions[0].userId));

// 5. Shortest path via BFS: 1 -> 2 -> 3 -> 4 (length 4)
const path14 = graph.shortestPath(1, 4);
assert.strictEqual(path14.length, 4);
assert.strictEqual(path14[0], 1);
assert.strictEqual(path14[3], 4);
assert.strictEqual(graph.shortestPath(4, 1), null, 'No reverse path exists');

// 6. Unfollow check
assert.strictEqual(graph.unfollow(1, 5), true);
assert.strictEqual(graph.isFollowing(1, 5), false);
assert.deepStrictEqual(graph.getFollowers(5), []);

const stats = graph.getStats();
assert.strictEqual(stats.vertices, 6);
assert.strictEqual(stats.edges, 6);

console.log('All Graph.js tests passed!', stats);
