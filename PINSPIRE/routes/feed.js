const express = require('express');
const { pool } = require('../config/db');
const { followGraph } = require('../config/dsState');
const MaxHeap = require('../ds/MaxHeap');
const { optionalAuth } = require('../middleware/auth');

const router = express.Router();

const FEED_WEIGHTS = {
  saves: 3.0,          // w1
  likes: 2.0,          // w2
  freshness: 10.0,     // w3 (decays smoothly with pin age)
  followedOwner: 8.0,  // w4 (boost if current user follows pin owner via Graph)
};

function computePinScore(pin, viewerId) {
  const ageMs = Math.max(0, Date.now() - new Date(pin.created_at).getTime());
  const ageHours = ageMs / (1000 * 60 * 60);
  const freshnessFactor = 1 / (1 + ageHours / 24);

  const isFollowedOwner =
    viewerId && viewerId !== pin.user_id ? followGraph.isFollowing(viewerId, pin.user_id) : false;

  const savesScore = FEED_WEIGHTS.saves * Number(pin.saves_count || 0);
  const likesScore = FEED_WEIGHTS.likes * Number(pin.likes_count || 0);
  const freshnessScore = FEED_WEIGHTS.freshness * freshnessFactor;
  const followBoost = isFollowedOwner ? FEED_WEIGHTS.followedOwner : 0;

  const total = Number((savesScore + likesScore + freshnessScore + followBoost).toFixed(2));

  return {
    total,
    breakdown: {
      savesScore: Number(savesScore.toFixed(2)),
      likesScore: Number(likesScore.toFixed(2)),
      freshnessScore: Number(freshnessScore.toFixed(2)),
      followBoost: Number(followBoost.toFixed(2)),
    },
    isFollowedOwner,
  };
}

/**
 * GET /api/feed?page=1&limit=18
 * Inserts all candidate pins from PostgreSQL into a hand-written MaxHeap and
 * calls extractMax() K times to serve top-ranked pins with pagination.
 */
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(40, Math.max(1, Number(req.query.limit) || 18));
    const viewerId = req.user ? req.user.id : null;

    const { rows } = await pool.query(`
      SELECT p.id, p.user_id, p.title, p.description, p.image_path, p.tags,
             p.likes_count, p.saves_count, p.created_at,
             u.username, u.avatar
      FROM pins p
      JOIN users u ON u.id = p.user_id
    `);

    let likedPinIds = new Set();
    if (viewerId && rows.length > 0) {
      const { rows: likeRows } = await pool.query(
        'SELECT pin_id FROM likes WHERE user_id = $1',
        [viewerId]
      );
      likedPinIds = new Set(likeRows.map((r) => r.pin_id));
    }

    const heap = new MaxHeap((item) => item.score);
    for (const pin of rows) {
      const { total, breakdown, isFollowedOwner } = computePinScore(pin, viewerId);
      heap.insert({
        ...pin,
        likedByViewer: likedPinIds.has(pin.id),
        isOwner: viewerId === pin.user_id,
        isFollowedOwner,
        score: total,
        scoreBreakdown: breakdown,
      });
    }

    const totalPins = heap.size();
    const skipCount = (page - 1) * limit;

    for (let i = 0; i < skipCount && !heap.isEmpty(); i++) {
      heap.extractMax();
    }
    const pins = heap.extractTopK(limit);
    const hasMore = skipCount + pins.length < totalPins;

    res.json({
      pins,
      page,
      limit,
      totalPins,
      hasMore,
      weights: FEED_WEIGHTS,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = {
  router,
  FEED_WEIGHTS,
  computePinScore,
};
