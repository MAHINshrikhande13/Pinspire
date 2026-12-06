const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { pool } = require('../config/db');
const {
  followGraph,
  removePinFromAllBoardLists,
  indexPinInTrie,
  removePinFromTrie,
} = require('../config/dsState');
const { authenticateToken, optionalAuth } = require('../middleware/auth');

const router = express.Router();

const UPLOADS_DIR = path.join(__dirname, '..', 'public', 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const safeBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 32);
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `${safeBase || 'pin'}-${uniqueSuffix}${ext}`);
  },
});

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, WebP, and GIF images are allowed.'));
    }
    cb(null, true);
  },
});

function normalizeTags(rawTags) {
  if (typeof rawTags !== 'string') return '';
  const cleaned = rawTags
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 12);
  return Array.from(new Set(cleaned)).join(', ');
}

/**
 * POST /api/pins
 * Creates a new pin with an uploaded image stored in /public/uploads.
 */
router.post('/', authenticateToken, upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload an image file for your pin.' });
    }

    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const description =
      typeof req.body.description === 'string' ? req.body.description.trim().slice(0, 2000) : '';
    const tags = normalizeTags(req.body.tags).slice(0, 500);

    if (!title || title.length > 150) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Title is required and must be 150 characters or less.' });
    }

    const imagePath = `/uploads/${req.file.filename}`;

    const { rows: inserted } = await pool.query(
      `INSERT INTO pins (user_id, title, description, image_path, tags)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [req.user.id, title, description, imagePath, tags]
    );

    const { rows } = await pool.query(
      `SELECT p.*, u.username, u.avatar
       FROM pins p
       JOIN users u ON u.id = p.user_id
       WHERE p.id = $1 LIMIT 1`,
      [inserted[0].id]
    );

    indexPinInTrie(rows[0]);

    res.status(201).json({
      message: 'Pin created successfully.',
      pin: rows[0],
    });
  } catch (err) {
    if (req.file && req.file.path) {
      fs.unlink(req.file.path, () => {});
    }
    next(err);
  }
});

/**
 * GET /api/pins/:id
 */
router.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const pinId = Number(req.params.id);
    if (!Number.isInteger(pinId) || pinId <= 0) {
      return res.status(400).json({ error: 'Invalid pin ID.' });
    }

    const { rows } = await pool.query(
      `SELECT p.*, u.username, u.avatar, u.bio AS owner_bio
       FROM pins p
       JOIN users u ON u.id = p.user_id
       WHERE p.id = $1 LIMIT 1`,
      [pinId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Pin not found.' });
    }

    const pin = rows[0];
    const viewerId = req.user ? req.user.id : null;

    let liked = false;
    if (viewerId) {
      const { rows: likeRows } = await pool.query(
        'SELECT 1 FROM likes WHERE user_id = $1 AND pin_id = $2 LIMIT 1',
        [viewerId, pinId]
      );
      liked = likeRows.length > 0;
    }

    res.json({
      pin: {
        ...pin,
        likedByViewer: liked,
        isOwner: viewerId === pin.user_id,
        isFollowingOwner: viewerId && viewerId !== pin.user_id
          ? followGraph.isFollowing(viewerId, pin.user_id)
          : false,
        ownerFollowersCount: followGraph.getFollowers(pin.user_id).length,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/pins/:id/like
 * Toggles like on a pin for the authenticated user and updates pins.likes_count atomically.
 */
router.post('/:id/like', authenticateToken, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const pinId = Number(req.params.id);
    if (!Number.isInteger(pinId) || pinId <= 0) {
      return res.status(400).json({ error: 'Invalid pin ID.' });
    }

    await client.query('BEGIN');

    const { rows: pinRows } = await client.query(
      'SELECT id FROM pins WHERE id = $1 LIMIT 1',
      [pinId]
    );
    if (pinRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Pin not found.' });
    }

    const { rows: existing } = await client.query(
      'SELECT 1 FROM likes WHERE user_id = $1 AND pin_id = $2 LIMIT 1',
      [req.user.id, pinId]
    );

    let liked;
    if (existing.length > 0) {
      await client.query('DELETE FROM likes WHERE user_id = $1 AND pin_id = $2', [
        req.user.id,
        pinId,
      ]);
      await client.query(
        'UPDATE pins SET likes_count = GREATEST(likes_count - 1, 0) WHERE id = $1',
        [pinId]
      );
      liked = false;
    } else {
      await client.query('INSERT INTO likes (user_id, pin_id) VALUES ($1, $2)', [
        req.user.id,
        pinId,
      ]);
      await client.query('UPDATE pins SET likes_count = likes_count + 1 WHERE id = $1', [
        pinId,
      ]);
      liked = true;
    }

    const { rows: updated } = await client.query(
      'SELECT likes_count FROM pins WHERE id = $1 LIMIT 1',
      [pinId]
    );

    await client.query('COMMIT');
    res.json({ liked, likes_count: updated[0].likes_count });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

/**
 * DELETE /api/pins/:id
 */
router.delete('/:id', authenticateToken, async (req, res, next) => {
  try {
    const pinId = Number(req.params.id);
    if (!Number.isInteger(pinId) || pinId <= 0) {
      return res.status(400).json({ error: 'Invalid pin ID.' });
    }

    const { rows } = await pool.query(
      'SELECT id, user_id, title, tags, image_path FROM pins WHERE id = $1 LIMIT 1',
      [pinId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Pin not found.' });
    }

    const pin = rows[0];
    if (pin.user_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own pins.' });
    }

    await pool.query('DELETE FROM pins WHERE id = $1', [pinId]);
    removePinFromAllBoardLists(pinId);
    removePinFromTrie(pin);

    if (pin.image_path && pin.image_path.startsWith('/uploads/')) {
      const fileName = path.basename(pin.image_path);
      fs.unlink(path.join(UPLOADS_DIR, fileName), () => {});
    }

    res.json({ message: 'Pin deleted successfully.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
