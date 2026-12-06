/**
 * ============================================================================
 * Pinspire — Directed Follow Graph (ds/Graph.js)
 * ============================================================================
 * Models the social network as a Directed Graph:
 *   - Vertices (V): Real registered user IDs.
 *   - Directed Edges (E): A -> B means "user A follows user B".
 *
 * Uses two adjacency structures:
 *   1. `following` (Map<number|string, Set>): outgoing edges (who A follows)
 *   2. `followers` (Map<number|string, Set>): incoming edges (who follows A)
 * Maintaining the reverse map makes getFollowers() O(F) instead of O(V + E).
 * ============================================================================
 */

class Graph {
  constructor() {
    /** @type {Map<number|string, Set<number|string>>} */
    this.following = new Map();
    /** @type {Map<number|string, Set<number|string>>} */
    this.followers = new Map();
  }

  /**
   * Adds a user vertex to the graph if not already present.
   * Time Complexity: O(1) average (Map lookup + insertion)
   * Space Complexity: O(1)
   * @param {number|string} userId
   */
  addUser(userId) {
    if (userId === undefined || userId === null) {
      throw new Error('userId is required');
    }
    if (!this.following.has(userId)) {
      this.following.set(userId, new Set());
    }
    if (!this.followers.has(userId)) {
      this.followers.set(userId, new Set());
    }
  }

  /**
   * Removes a user vertex and all incident edges.
   * Time Complexity: O(deg_out(u) + deg_in(u)) <= O(V)
   * @param {number|string} userId
   * @returns {boolean}
   */
  removeUser(userId) {
    if (!this.following.has(userId)) return false;

    for (const targetId of this.following.get(userId)) {
      const targetFollowers = this.followers.get(targetId);
      if (targetFollowers) targetFollowers.delete(userId);
    }

    for (const followerId of this.followers.get(userId)) {
      const followerFollowing = this.following.get(followerId);
      if (followerFollowing) followerFollowing.delete(userId);
    }

    this.following.delete(userId);
    this.followers.delete(userId);
    return true;
  }

  /**
   * Adds a directed edge followerId -> followingId.
   * Automatically registers vertices if missing; rejects self-follow.
   * Time Complexity: O(1) average (Set insertion)
   * @param {number|string} followerId
   * @param {number|string} followingId
   * @returns {boolean} true if a new edge was created, false if already following or self-follow
   */
  follow(followerId, followingId) {
    if (followerId === followingId) {
      return false;
    }
    this.addUser(followerId);
    this.addUser(followingId);

    const outSet = this.following.get(followerId);
    if (outSet.has(followingId)) {
      return false;
    }

    outSet.add(followingId);
    this.followers.get(followingId).add(followerId);
    return true;
  }

  /**
   * Removes the directed edge followerId -> followingId.
   * Time Complexity: O(1) average (Set deletion)
   * @param {number|string} followerId
   * @param {number|string} followingId
   * @returns {boolean} true if the edge existed and was removed
   */
  unfollow(followerId, followingId) {
    const outSet = this.following.get(followerId);
    const inSet = this.followers.get(followingId);
    if (!outSet || !inSet || !outSet.has(followingId)) {
      return false;
    }

    outSet.delete(followingId);
    inSet.delete(followerId);
    return true;
  }

  /**
   * Checks whether followerId follows followingId.
   * Time Complexity: O(1) average (Map + Set lookup)
   * @param {number|string} followerId
   * @param {number|string} followingId
   * @returns {boolean}
   */
  isFollowing(followerId, followingId) {
    const outSet = this.following.get(followerId);
    return Boolean(outSet && outSet.has(followingId));
  }

  /**
   * Returns an array of user IDs who follow `userId`.
   * Time Complexity: O(F), where F = number of followers of userId
   * @param {number|string} userId
   * @returns {Array<number|string>}
   */
  getFollowers(userId) {
    const inSet = this.followers.get(userId);
    return inSet ? Array.from(inSet) : [];
  }

  /**
   * Returns an array of user IDs whom `userId` follows.
   * Time Complexity: O(G), where G = number of users `userId` follows
   * @param {number|string} userId
   * @returns {Array<number|string>}
   */
  getFollowing(userId) {
    const outSet = this.following.get(userId);
    return outSet ? Array.from(outSet) : [];
  }

  /**
   * Returns users who follow BOTH userA and userB (mutual followers).
   * Iterates over the smaller follower set for optimal performance.
   * Time Complexity: O(min(F_A, F_B))
   * @param {number|string} userA
   * @param {number|string} userB
   * @returns {Array<number|string>}
   */
  getMutualFollowers(userA, userB) {
    const setA = this.followers.get(userA);
    const setB = this.followers.get(userB);
    if (!setA || !setB) return [];

    const [smaller, larger] = setA.size <= setB.size ? [setA, setB] : [setB, setA];
    const mutual = [];
    for (const id of smaller) {
      if (larger.has(id)) {
        mutual.push(id);
      }
    }
    return mutual;
  }

  /**
   * Suggests "People you may know" using BFS at depth 2 (friends-of-friends).
   * Traverses userId -> depth-1 following -> depth-2 following, excluding
   * userId and anyone userId already follows. Ranks by mutual connection count.
   * Time Complexity: O(d1 * d2 + C log C), bounded by O(V + E + V log V)
   *   where d1 = out-degree(userId), d2 = avg out-degree of depth-1 neighbors,
   *   C = number of distinct depth-2 candidates.
   * @param {number|string} userId
   * @param {number} [limit=10]
   * @returns {Array<{ userId: number|string, mutualCount: number, via: Array<number|string> }>}
   */
  suggestConnections(userId, limit = 10) {
    if (!this.following.has(userId)) return [];

    const directFollowing = this.following.get(userId);
    /** @type {Map<number|string, Array<number|string>>} */
    const candidateVia = new Map();

    // BFS Level 1: direct connections
    const queue = [];
    for (const friendId of directFollowing) {
      queue.push(friendId);
    }

    // BFS Level 2: friends-of-friends
    for (const friendId of queue) {
      const fofSet = this.following.get(friendId);
      if (!fofSet) continue;

      for (const candidateId of fofSet) {
        if (candidateId === userId || directFollowing.has(candidateId)) {
          continue;
        }
        if (!candidateVia.has(candidateId)) {
          candidateVia.set(candidateId, []);
        }
        candidateVia.get(candidateId).push(friendId);
      }
    }

    const suggestions = [];
    for (const [candidateId, via] of candidateVia.entries()) {
      suggestions.push({
        userId: candidateId,
        mutualCount: via.length,
        via,
      });
    }

    suggestions.sort((a, b) => b.mutualCount - a.mutualCount);
    return suggestions.slice(0, limit);
  }

  /**
   * Finds the shortest directed follow path from startId to targetId via BFS.
   * Example: startId -> X -> targetId returns [startId, X, targetId].
   * Time Complexity: O(V + E)
   * Space Complexity: O(V) for visited set and parent map
   * @param {number|string} startId
   * @param {number|string} targetId
   * @returns {Array<number|string>|null} path array or null if unreachable
   */
  shortestPath(startId, targetId) {
    if (!this.following.has(startId) || !this.following.has(targetId)) {
      return null;
    }
    if (startId === targetId) {
      return [startId];
    }

    const visited = new Set([startId]);
    const parent = new Map();
    const queue = [startId];
    let head = 0; // O(1) dequeue pointer instead of Array.shift()

    while (head < queue.length) {
      const current = queue[head++];
      const neighbors = this.following.get(current);
      if (!neighbors) continue;

      for (const neighbor of neighbors) {
        if (visited.has(neighbor)) continue;
        visited.add(neighbor);
        parent.set(neighbor, current);

        if (neighbor === targetId) {
          // Reconstruct path from targetId back to startId
          const path = [targetId];
          let step = targetId;
          while (parent.has(step)) {
            step = parent.get(step);
            path.push(step);
          }
          path.reverse();
          return path;
        }

        queue.push(neighbor);
      }
    }

    return null;
  }

  /**
   * Counts total vertices (V) and directed edges (E) in the graph.
   * Time Complexity: O(V)
   * @returns {{ vertices: number, edges: number }}
   */
  getStats() {
    let edges = 0;
    for (const set of this.following.values()) {
      edges += set.size;
    }
    return {
      vertices: this.following.size,
      edges,
    };
  }

  /**
   * Exports all nodes and directed edges for visualization (e.g., DS Lab).
   * Time Complexity: O(V + E)
   * @returns {{ nodes: Array<number|string>, edges: Array<{ from: number|string, to: number|string }> }}
   */
  toJSON() {
    const nodes = Array.from(this.following.keys());
    const edges = [];
    for (const [from, targets] of this.following.entries()) {
      for (const to of targets) {
        edges.push({ from, to });
      }
    }
    return { nodes, edges };
  }

  /**
   * Clears all vertices and edges (used before rebuilding from DB).
   * Time Complexity: O(1)
   */
  clear() {
    this.following.clear();
    this.followers.clear();
  }
}

module.exports = Graph;
