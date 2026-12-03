/**
 * Manual Directed Graph Implementation (Adjacency List + Reverse Adjacency Map)
 * Used in PINSPIRE for the Follow System, Mutual Followers, Suggestions (BFS depth 2),
 * and Shortest Connection Path (BFS).
 */
class Graph {
  /**
   * Initializes an empty directed graph.
   * - adjacencyList: Map<userId, Set<userId>> (outgoing edges: A follows B)
   * - reverseAdjacencyList: Map<userId, Set<userId>> (incoming edges: B is followed by A)
   * Time Complexity: O(1)
   */
  constructor() {
    this.adjacencyList = new Map();
    this.reverseAdjacencyList = new Map();
  }

  /**
   * Registers a user vertex in the graph if not already present.
   * Time Complexity: O(1)
   * @param {number|string} userId
   */
  addUser(userId) {
    if (userId === null || userId === undefined) return;
    if (!this.adjacencyList.has(userId)) {
      this.adjacencyList.set(userId, new Set());
    }
    if (!this.reverseAdjacencyList.has(userId)) {
      this.reverseAdjacencyList.set(userId, new Set());
    }
  }

  /**
   * Adds a directed follow edge (a -> b). Prevents self-follows and duplicates.
   * Time Complexity: O(1)
   * @param {number|string} a - Follower user ID
   * @param {number|string} b - Following user ID
   * @returns {boolean} True if the edge was newly added, false otherwise.
   */
  follow(a, b) {
    if (a === null || a === undefined || b === null || b === undefined) return false;
    if (a === b) return false;

    this.addUser(a);
    this.addUser(b);

    const followingSet = this.adjacencyList.get(a);
    if (followingSet.has(b)) return false;

    followingSet.add(b);
    this.reverseAdjacencyList.get(b).add(a);
    return true;
  }

  /**
   * Removes a directed follow edge (a -> b).
   * Time Complexity: O(1)
   * @param {number|string} a - Follower user ID
   * @param {number|string} b - Following user ID
   * @returns {boolean} True if removed, false if the edge did not exist.
   */
  unfollow(a, b) {
    if (!this.adjacencyList.has(a) || !this.reverseAdjacencyList.has(b)) return false;

    const removed = this.adjacencyList.get(a).delete(b);
    this.reverseAdjacencyList.get(b).delete(a);
    return removed;
  }

  /**
   * Checks whether user `a` follows user `b`.
   * Time Complexity: O(1)
   * @param {number|string} a
   * @param {number|string} b
   * @returns {boolean}
   */
  isFollowing(a, b) {
    if (!this.adjacencyList.has(a)) return false;
    return this.adjacencyList.get(a).has(b);
  }

  /**
   * Returns an array of user IDs who follow `userId`.
   * Time Complexity: O(deg_in(userId))
   * @param {number|string} userId
   * @returns {Array<number|string>}
   */
  getFollowers(userId) {
    if (!this.reverseAdjacencyList.has(userId)) return [];
    return Array.from(this.reverseAdjacencyList.get(userId));
  }

  /**
   * Returns an array of user IDs that `userId` follows.
   * Time Complexity: O(deg_out(userId))
   * @param {number|string} userId
   * @returns {Array<number|string>}
   */
  getFollowing(userId) {
    if (!this.adjacencyList.has(userId)) return [];
    return Array.from(this.adjacencyList.get(userId));
  }

  /**
   * Returns user IDs who follow both `a` and `b`.
   * Time Complexity: O(min(deg_in(a), deg_in(b)))
   * @param {number|string} a
   * @param {number|string} b
   * @returns {Array<number|string>}
   */
  getMutualFollowers(a, b) {
    const followersA = this.reverseAdjacencyList.get(a);
    const followersB = this.reverseAdjacencyList.get(b);
    if (!followersA || !followersB) return [];

    const [smaller, larger] =
      followersA.size <= followersB.size ? [followersA, followersB] : [followersB, followersA];

    const mutual = [];
    for (const followerId of smaller) {
      if (larger.has(followerId)) {
        mutual.push(followerId);
      }
    }
    return mutual;
  }

  /**
   * Suggests "People you may know" using BFS up to depth 2.
   * Excludes the current user, users already followed, and invalid users.
   * Ranks suggestions by the number of mutual connections (depth-1 bridges).
   * Time Complexity: O(V + E)
   * @param {number|string} userId
   * @returns {Array<{ userId: number|string, mutualCount: number }>}
   */
  suggestConnections(userId) {
    if (!this.adjacencyList.has(userId)) return [];

    const directFollowing = this.adjacencyList.get(userId);
    const candidateScores = new Map();

    // Depth 1: iterate over users that `userId` follows
    for (const friendId of directFollowing) {
      if (!this.adjacencyList.has(friendId)) continue;

      // Depth 2: iterate over users that `friendId` follows
      for (const candidateId of this.adjacencyList.get(friendId)) {
        if (candidateId === userId) continue;
        if (directFollowing.has(candidateId)) continue;
        if (!this.adjacencyList.has(candidateId)) continue;

        candidateScores.set(candidateId, (candidateScores.get(candidateId) || 0) + 1);
      }
    }

    const suggestions = [];
    for (const [candidateId, mutualCount] of candidateScores.entries()) {
      suggestions.push({ userId: candidateId, mutualCount });
    }

    suggestions.sort((x, y) => y.mutualCount - x.mutualCount);
    return suggestions;
  }

  /**
   * Finds the shortest directed follow path from user `a` to user `b` using BFS.
   * Time Complexity: O(V + E)
   * @param {number|string} a
   * @param {number|string} b
   * @returns {Array<number|string>} Array of userIds [a, ..., b], or [] if unreachable.
   */
  shortestPath(a, b) {
    if (!this.adjacencyList.has(a) || !this.adjacencyList.has(b)) return [];
    if (a === b) return [a];

    const queue = [a];
    let head = 0;
    const visited = new Set([a]);
    const parent = new Map();

    while (head < queue.length) {
      const current = queue[head++];
      const neighbors = this.adjacencyList.get(current);
      if (!neighbors) continue;

      for (const neighbor of neighbors) {
        if (visited.has(neighbor)) continue;
        visited.add(neighbor);
        parent.set(neighbor, current);

        if (neighbor === b) {
          const path = [];
          let step = b;
          while (step !== undefined) {
            path.push(step);
            step = parent.get(step);
          }
          path.reverse();
          return path;
        }

        queue.push(neighbor);
      }
    }

    return [];
  }
}

module.exports = Graph;
