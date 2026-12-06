const express = require('express');
const { pool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { followGraph } = require('../services/dsSync');

const router = express.Router();

/**
 * Helper: fetches safe user summaries for an array of user IDs.
 */
async function fetchUsersByIds(ids) {
  if (!ids || ids.length === 0) return [];
  const { rows } = await pool.query(
    'SELECT id, username, avatar, bio FROM users WHERE id = ANY($1::int[])',
    [ids]
  );
  return rows;
}

/**
 * POST /api/follow/:targetUserId
 * Follows another user: updates MySQL `follows` table first, then updates `followGraph`.
 */
router.post('/:targetUserId', requireAuth, async (req, res) => {
  try {
    const followerId = req.user.id;
    const targetId = Number.parseInt(req.params.targetUserId, 10);

    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'Invalid target user ID.' });
    }

    if (followerId === targetId) {
      return res.status(400).json({ error: 'You cannot follow yourself.' });
    }

    const { rows: targetRows } = await pool.query('SELECT id FROM users WHERE id = $1', [targetId]);
    if (targetRows.length === 0) {
      return res.status(404).json({ error: 'Target user not found.' });
    }

    if (followGraph.isFollowing(followerId, targetId)) {
      return res.status(409).json({ error: 'You are already following this user.' });
    }

    try {
      await pool.query(
        'INSERT INTO follows (follower_id, following_id) VALUES ($1, $2)',
        [followerId, targetId]
      );
    } catch (dbErr) {
      if (dbErr.code === '23505') {
        return res.status(409).json({ error: 'You are already following this user.' });
      }
      throw dbErr;
    }

    followGraph.follow(followerId, targetId);

    return res.status(201).json({
      message: 'Followed successfully.',
      following: true
    });
  } catch (err) {
    console.error('Follow error:', err);
    return res.status(500).json({ error: 'Unable to follow user.' });
  }
});

/**
 * DELETE /api/follow/:targetUserId
 * Unfollows a user: updates MySQL `follows` table first, then updates `followGraph`.
 */
router.delete('/:targetUserId', requireAuth, async (req, res) => {
  try {
    const followerId = req.user.id;
    const targetId = Number.parseInt(req.params.targetUserId, 10);

    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'Invalid target user ID.' });
    }

    const result = await pool.query(
      'DELETE FROM follows WHERE follower_id = $1 AND following_id = $2',
      [followerId, targetId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'You are not following this user.' });
    }

    followGraph.unfollow(followerId, targetId);

    return res.status(200).json({
      message: 'Unfollowed successfully.',
      following: false
    });
  } catch (err) {
    console.error('Unfollow error:', err);
    return res.status(500).json({ error: 'Unable to unfollow user.' });
  }
});

/**
 * GET /api/follow/users
 * Lists all real registered users from MySQL with their follow status relative to the current user.
 */
router.get('/users', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, username, avatar, bio, created_at FROM users ORDER BY created_at DESC'
    );

    const users = rows.map((u) => ({
      ...u,
      isSelf: u.id === req.user.id,
      isFollowing: followGraph.isFollowing(req.user.id, u.id),
      followersCount: followGraph.getFollowers(u.id).length,
      followingCount: followGraph.getFollowing(u.id).length
    }));

    return res.status(200).json({ users });
  } catch (err) {
    console.error('List users error:', err);
    return res.status(500).json({ error: 'Unable to load users.' });
  }
});

/**
 * GET /api/follow/suggestions
 * Returns "People you may know" computed via Graph BFS up to depth 2.
 */
router.get('/suggestions', requireAuth, async (req, res) => {
  try {
    const rawSuggestions = followGraph.suggestConnections(req.user.id);
    if (rawSuggestions.length === 0) {
      return res.status(200).json({ suggestions: [] });
    }

    const ids = rawSuggestions.map((s) => s.userId);
    const users = await fetchUsersByIds(ids);
    const userMap = new Map(users.map((u) => [u.id, u]));

    const suggestions = rawSuggestions
      .filter((s) => userMap.has(s.userId))
      .map((s) => ({
        ...userMap.get(s.userId),
        mutualCount: s.mutualCount
      }));

    return res.status(200).json({ suggestions });
  } catch (err) {
    console.error('Suggestions error:', err);
    return res.status(500).json({ error: 'Unable to load suggestions.' });
  }
});

/**
 * GET /api/follow/shortest-path?from=A&to=B
 * Finds the shortest directed follow path between two users using Graph BFS.
 */
router.get('/shortest-path', requireAuth, async (req, res) => {
  try {
    const fromId = req.query.from ? Number.parseInt(req.query.from, 10) : req.user.id;
    const toId = Number.parseInt(req.query.to, 10);

    if (!Number.isInteger(fromId) || !Number.isInteger(toId) || fromId <= 0 || toId <= 0) {
      return res.status(400).json({ error: 'Valid "from" and "to" user IDs are required.' });
    }

    const pathIds = followGraph.shortestPath(fromId, toId);
    if (pathIds.length === 0) {
      return res.status(200).json({ reachable: false, path: [] });
    }

    const users = await fetchUsersByIds(pathIds);
    const userMap = new Map(users.map((u) => [u.id, u]));

    const path = pathIds.map((id) => ({
      id,
      username: userMap.has(id) ? userMap.get(id).username : `User #${id}`,
      isSelf: id === req.user.id
    }));

    return res.status(200).json({ reachable: true, path });
  } catch (err) {
    console.error('Shortest path error:', err);
    return res.status(500).json({ error: 'Unable to compute shortest path.' });
  }
});

/**
 * GET /api/follow/profile/:userId?
 * Returns profile details, followers, following, and mutual followers from the Graph.
 */
router.get('/profile/:userId?', requireAuth, async (req, res) => {
  try {
    const targetId = req.params.userId
      ? Number.parseInt(req.params.userId, 10)
      : req.user.id;

    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const { rows } = await pool.query(
      'SELECT id, username, email, avatar, bio, created_at FROM users WHERE id = $1',
      [targetId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const profileUser = rows[0];
    if (targetId !== req.user.id) {
      delete profileUser.email; // Only expose email on own profile
    }

    const followerIds = followGraph.getFollowers(targetId);
    const followingIds = followGraph.getFollowing(targetId);
    const mutualIds =
      targetId !== req.user.id ? followGraph.getMutualFollowers(req.user.id, targetId) : [];

    const [followers, following, mutualFollowers, pinsResult] = await Promise.all([
      fetchUsersByIds(followerIds),
      fetchUsersByIds(followingIds),
      fetchUsersByIds(mutualIds),
      pool.query(
        'SELECT id, user_id, title, description, image_path, tags, likes_count, saves_count, created_at FROM pins WHERE user_id = $1 ORDER BY created_at DESC',
        [targetId]
      )
    ]);

    return res.status(200).json({
      user: profileUser,
      isSelf: targetId === req.user.id,
      isFollowing: followGraph.isFollowing(req.user.id, targetId),
      followers,
      following,
      mutualFollowers,
      pins: pinsResult.rows
    });
  } catch (err) {
    console.error('Profile error:', err);
    return res.status(500).json({ error: 'Unable to load profile.' });
  }
});

module.exports = router;
