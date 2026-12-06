const express = require('express');
const { pool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const MaxHeap = require('../ds/MaxHeap');
const { followGraph } = require('../services/dsSync');

const router = express.Router();

/**
 * Configuration object for Home Feed priority weights.
 * score = (w1 * saves) + (w2 * likes) + (w3 * freshness) + (w4 * followedOwnerBoost)
 */
const FEED_WEIGHTS = {
  saves: 3.0,          // w1
  likes: 2.0,          // w2
  freshness: 10.0,     // w3 (decays smoothly with pin age in hours)
  followedOwner: 15.0  // w4 (boost if current user follows the pin creator)
};

/**
 * Calculates the MaxHeap priority score for a single pin.
 */
function calculatePinScore(pin, currentUserId, nowMs = Date.now()) {
  const saves = Number(pin.saves_count) || 0;
  const likes = Number(pin.likes_count) || 0;

  const createdMs = new Date(pin.created_at).getTime();
  const ageHours = Math.max(0, (nowMs - createdMs) / (1000 * 60 * 60));
  const freshness = 1 / (1 + ageHours / 24);

  const isFollowedOwner =
    currentUserId && pin.user_id !== currentUserId && followGraph.isFollowing(currentUserId, pin.user_id)
      ? 1
      : 0;

  const savesPart = FEED_WEIGHTS.saves * saves;
  const likesPart = FEED_WEIGHTS.likes * likes;
  const freshnessPart = FEED_WEIGHTS.freshness * freshness;
  const followPart = FEED_WEIGHTS.followedOwner * isFollowedOwner;

  const totalScore = Number((savesPart + likesPart + freshnessPart + followPart).toFixed(2));

  return {
    score: totalScore,
    breakdown: {
      saves: Number(savesPart.toFixed(2)),
      likes: Number(likesPart.toFixed(2)),
      freshness: Number(freshnessPart.toFixed(2)),
      followedOwner: Number(followPart.toFixed(2))
    }
  };
}

/**
 * GET /api/feed?page=1&limit=20
 * Ranks eligible pins using the manually implemented MaxHeap and extracts top-K for pagination.
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;

    const { rows } = await pool.query(
      `SELECT p.*, u.username, u.avatar AS user_avatar,
              EXISTS(SELECT 1 FROM likes l WHERE l.pin_id = p.id AND l.user_id = $1) AS is_liked
       FROM pins p
       JOIN users u ON p.user_id = u.id`,
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.status(200).json({
        pins: [],
        page,
        limit,
        total: 0,
        hasMore: false,
        weights: FEED_WEIGHTS
      });
    }

    const nowMs = Date.now();
    const heap = new MaxHeap((item) => item.score);

    for (const row of rows) {
      const { score, breakdown } = calculatePinScore(row, req.user.id, nowMs);
      heap.insert({
        ...row,
        is_liked: Boolean(row.is_liked),
        score,
        scoreBreakdown: breakdown
      });
    }

    // Extract top-K items from MaxHeap up to offset + limit
    const extractTarget = Math.min(rows.length, offset + limit);
    const extracted = [];
    for (let i = 0; i < extractTarget; i += 1) {
      const top = heap.extractMax();
      if (!top) break;
      if (i >= offset) {
        extracted.push(top);
      }
    }

    return res.status(200).json({
      pins: extracted,
      page,
      limit,
      total: rows.length,
      hasMore: offset + extracted.length < rows.length,
      weights: FEED_WEIGHTS
    });
  } catch (err) {
    console.error('Feed error:', err);
    return res.status(500).json({ error: 'Unable to load ranked feed.' });
  }
});

module.exports = router;
module.exports.FEED_WEIGHTS = FEED_WEIGHTS;
module.exports.calculatePinScore = calculatePinScore;
