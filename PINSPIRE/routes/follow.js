const express = require('express');
const { pool } = require('../config/db');
const { followGraph, getOrCreateBoardList } = require('../config/dsState');
const { authenticateToken, optionalAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * Helper: Hydrates an array of user IDs into real user objects from PostgreSQL `users`.
 * Preserves the caller's ordering. Returns [] immediately when ids is empty.
 */
async function hydrateUsersByIds(ids) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return [];
  }

  const { rows } = await pool.query(
    'SELECT id, username, avatar, bio, created_at FROM users WHERE id = ANY($1::int[])',
    [ids]
  );

  const byId = new Map(rows.map((u) => [u.id, u]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

/**
 * GET /api/follow/users
 * Lists all real registered users from PostgreSQL with Graph follower/following counts.
 */
router.get('/users', optionalAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, username, avatar, bio, created_at FROM users ORDER BY created_at DESC'
    );

    const viewerId = req.user ? req.user.id : null;
    const users = rows.map((u) => ({
      ...u,
      followersCount: followGraph.getFollowers(u.id).length,
      followingCount: followGraph.getFollowing(u.id).length,
      isFollowing: viewerId ? followGraph.isFollowing(viewerId, u.id) : false,
      isSelf: viewerId === u.id,
    }));

    res.json({ users });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/follow/suggestions
 * Uses Graph.suggestConnections(userId) — BFS depth 2 (friends-of-friends)
 * excluding already-followed users, ranked by mutual connection count.
 */
router.get('/suggestions', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const rawSuggestions = followGraph.suggestConnections(userId, 12);

    const candidateIds = rawSuggestions.map((s) => s.userId);
    const viaIdsSet = new Set();
    for (const s of rawSuggestions) {
      for (const v of s.via) viaIdsSet.add(v);
    }

    const [candidateUsers, viaUsers] = await Promise.all([
      hydrateUsersByIds(candidateIds),
      hydrateUsersByIds(Array.from(viaIdsSet)),
    ]);

    const candidateMap = new Map(candidateUsers.map((u) => [u.id, u]));
    const viaMap = new Map(viaUsers.map((u) => [u.id, u]));

    const suggestions = rawSuggestions
      .map((s) => {
        const user = candidateMap.get(s.userId);
        if (!user) return null;
        return {
          ...user,
          mutualCount: s.mutualCount,
          via: s.via.map((vid) => viaMap.get(vid)).filter(Boolean).map((v) => v.username),
          followersCount: followGraph.getFollowers(user.id).length,
        };
      })
      .filter(Boolean);

    const directFollowingSet = new Set(followGraph.getFollowing(userId));
    const { rows: allRows } = await pool.query(
      'SELECT id, username, avatar, bio, created_at FROM users WHERE id <> $1 ORDER BY created_at DESC LIMIT 20',
      [userId]
    );
    const discoverUsers = allRows
      .filter((u) => !directFollowingSet.has(u.id))
      .map((u) => ({
        ...u,
        followersCount: followGraph.getFollowers(u.id).length,
        followingCount: followGraph.getFollowing(u.id).length,
      }));

    res.json({
      algorithm: 'BFS Depth 2 (Friends-of-Friends)',
      suggestions,
      discoverUsers,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/follow/path?from=<userId>&to=<userId>
 * Computes shortest directed follow path between two real users using Graph.shortestPath() (BFS).
 */
router.get('/path', optionalAuth, async (req, res, next) => {
  try {
    const fromId = req.query.from ? Number(req.query.from) : req.user ? req.user.id : NaN;
    const toId = Number(req.query.to);

    if (!Number.isInteger(fromId) || fromId <= 0 || !Number.isInteger(toId) || toId <= 0) {
      return res.status(400).json({ error: 'Valid "from" and "to" user IDs are required.' });
    }

    const { rows: existingUsers } = await pool.query(
      'SELECT id FROM users WHERE id IN ($1, $2)',
      [fromId, toId]
    );
    const existingSet = new Set(existingUsers.map((u) => u.id));
    if (!existingSet.has(fromId) || !existingSet.has(toId)) {
      return res.status(404).json({ error: 'One or both selected users do not exist.' });
    }

    const rawPath = followGraph.shortestPath(fromId, toId);
    if (!rawPath) {
      return res.json({
        found: false,
        hops: null,
        path: [],
        message: 'No directed follow path exists between these users.',
      });
    }

    const hydratedPath = await hydrateUsersByIds(rawPath);
    res.json({
      found: true,
      hops: hydratedPath.length - 1,
      path: hydratedPath,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/follow/activity
 * Returns real recent activity for the logged-in user (new followers + pin engagement).
 */
router.get('/activity', authenticateToken, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const [followersRes, pinsRes] = await Promise.all([
      pool.query(
        `SELECT f.follower_id AS id, u.username, f.created_at
         FROM follows f
         JOIN users u ON u.id = f.follower_id
         WHERE f.following_id = $1
         ORDER BY f.created_at DESC
         LIMIT 8`,
        [userId]
      ),
      pool.query(
        `SELECT id, title, likes_count, saves_count, created_at
         FROM pins
         WHERE user_id = $1 AND (likes_count > 0 OR saves_count > 0)
         ORDER BY created_at DESC
         LIMIT 6`,
        [userId]
      ),
    ]);

    res.json({
      followers: followersRes.rows,
      pinActivity: pinsRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/follow/profile/bio
 * Allows the authenticated user to update their own bio in PostgreSQL `users`.
 */
router.put('/profile/bio', authenticateToken, async (req, res, next) => {
  try {
    const bio = typeof req.body.bio === 'string' ? req.body.bio.trim().slice(0, 300) : '';
    await pool.query('UPDATE users SET bio = $1 WHERE id = $2', [bio, req.user.id]);
    res.json({ message: 'Bio updated.', bio });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/follow/profile
 * GET /api/follow/profile/:identifier (id or username)
 */
async function handleGetProfile(req, res, next) {
  try {
    const identifier = req.params.identifier;
    let userResult;

    if (!identifier) {
      if (!req.user) {
        return res.status(401).json({ error: 'Log in or specify a user profile to view.' });
      }
      userResult = await pool.query(
        'SELECT id, username, email, avatar, bio, created_at FROM users WHERE id = $1 LIMIT 1',
        [req.user.id]
      );
    } else if (/^\d+$/.test(identifier)) {
      userResult = await pool.query(
        'SELECT id, username, avatar, bio, created_at FROM users WHERE id = $1 LIMIT 1',
        [Number(identifier)]
      );
    } else {
      userResult = await pool.query(
        'SELECT id, username, avatar, bio, created_at FROM users WHERE username = $1 LIMIT 1',
        [identifier]
      );
    }

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User profile not found.' });
    }

    const profileUser = userResult.rows[0];
    const viewerId = req.user ? req.user.id : null;
    const isOwnProfile = viewerId === profileUser.id;

    followGraph.addUser(profileUser.id);

    const followerIds = followGraph.getFollowers(profileUser.id);
    const followingIds = followGraph.getFollowing(profileUser.id);

    const [followers, following, pinsRes, boardsRes] = await Promise.all([
      hydrateUsersByIds(followerIds),
      hydrateUsersByIds(followingIds),
      pool.query(
        'SELECT id, title, image_path, tags, likes_count, saves_count, created_at FROM pins WHERE user_id = $1 ORDER BY created_at DESC',
        [profileUser.id]
      ),
      pool.query(
        'SELECT id, name, created_at FROM boards WHERE user_id = $1 ORDER BY created_at DESC',
        [profileUser.id]
      ),
    ]);

    const pins = pinsRes.rows;
    const boards = boardsRes.rows;

    let isFollowing = false;
    let mutualFollowers = [];
    let shortestPath = null;

    if (viewerId && !isOwnProfile) {
      isFollowing = followGraph.isFollowing(viewerId, profileUser.id);
      const mutualIds = followGraph.getMutualFollowers(viewerId, profileUser.id);
      mutualFollowers = await hydrateUsersByIds(mutualIds);

      const rawPath = followGraph.shortestPath(viewerId, profileUser.id);
      if (rawPath) {
        shortestPath = await hydrateUsersByIds(rawPath);
      }
    }

    const enrichedBoards = [];
    for (const b of boards) {
      const list = getOrCreateBoardList(b.id);
      const firstPinId = list.traverse()[0];
      let coverImage = null;
      if (firstPinId) {
        const { rows: cRows } = await pool.query('SELECT image_path FROM pins WHERE id = $1 LIMIT 1', [
          firstPinId,
        ]);
        if (cRows.length > 0) coverImage = cRows[0].image_path;
      }
      enrichedBoards.push({ ...b, pinsCount: list.size(), coverImage });
    }

    res.json({
      user: profileUser,
      isOwnProfile,
      isFollowing,
      followers: followers.map((f) => ({
        ...f,
        isFollowing: viewerId ? followGraph.isFollowing(viewerId, f.id) : false,
      })),
      following: following.map((f) => ({
        ...f,
        isFollowing: viewerId ? followGraph.isFollowing(viewerId, f.id) : false,
      })),
      mutualFollowers,
      shortestPath,
      pins,
      boards: enrichedBoards,
    });
  } catch (err) {
    next(err);
  }
}

router.get('/profile', optionalAuth, handleGetProfile);
router.get('/profile/:identifier', optionalAuth, handleGetProfile);

/**
 * POST /api/follow/:targetId
 * Creates a directed edge currentUser -> targetId in PostgreSQL `follows` AND Graph.
 */
router.post('/:targetId', authenticateToken, async (req, res, next) => {
  try {
    const targetId = Number(req.params.targetId);
    const followerId = req.user.id;

    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'Invalid target user ID.' });
    }
    if (targetId === followerId) {
      return res.status(400).json({ error: 'You cannot follow yourself.' });
    }

    const { rows: targetRows } = await pool.query('SELECT id, username FROM users WHERE id = $1 LIMIT 1', [
      targetId,
    ]);
    if (targetRows.length === 0) {
      return res.status(404).json({ error: 'Target user not found.' });
    }

    await pool.query(
      'INSERT INTO follows (follower_id, following_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [followerId, targetId]
    );
    followGraph.follow(followerId, targetId);

    res.status(201).json({
      message: `Now following @${targetRows[0].username}`,
      isFollowing: true,
      followersCount: followGraph.getFollowers(targetId).length,
      followingCount: followGraph.getFollowing(targetId).length,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/follow/:targetId
 * Removes directed edge currentUser -> targetId from PostgreSQL `follows` AND Graph.
 */
router.delete('/:targetId', authenticateToken, async (req, res, next) => {
  try {
    const targetId = Number(req.params.targetId);
    const followerId = req.user.id;

    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'Invalid target user ID.' });
    }

    await pool.query('DELETE FROM follows WHERE follower_id = $1 AND following_id = $2', [
      followerId,
      targetId,
    ]);
    followGraph.unfollow(followerId, targetId);

    res.json({
      message: 'Unfollowed user.',
      isFollowing: false,
      followersCount: followGraph.getFollowers(targetId).length,
      followingCount: followGraph.getFollowing(targetId).length,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
