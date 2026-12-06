const path = require('path');
const fs = require('fs');
const express = require('express');
const multer = require('multer');
const { pool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { indexPinInTrie, removePinFromTrie } = require('../services/dsSync');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueName = `pin_${Date.now()}_${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 }, // 8 MB max
  fileFilter: (req, file, cb) => {
    const allowed = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowed.includes(ext)) {
      return cb(new Error('Only PNG, JPG, JPEG, WEBP, and GIF images are allowed.'));
    }
    cb(null, true);
  }
});

/**
 * POST /api/pins
 * Creates a new pin with an uploaded image stored in /public/uploads/.
 */
router.post('/', requireAuth, (req, res) => {
  upload.single('image')(req, res, async (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: uploadErr.message || 'Image upload failed.' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Please select an image file to upload.' });
    }

    try {
      const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
      const description =
        typeof req.body.description === 'string' ? req.body.description.trim() : '';
      const tags = typeof req.body.tags === 'string' ? req.body.tags.trim() : '';

      if (!title || title.length > 150) {
        fs.unlink(req.file.path, () => {});
        return res.status(400).json({ error: 'Title is required (max 150 characters).' });
      }

      const fileBuffer = fs.readFileSync(req.file.path);
      const mimeType = req.file.mimetype || 'image/jpeg';
      const imagePath = `data:${mimeType};base64,${fileBuffer.toString('base64')}`;

      const { rows: inserted } = await pool.query(
        'INSERT INTO pins (user_id, title, description, image_path, tags) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [req.user.id, title, description || null, imagePath, tags || null]
      );

      const { rows } = await pool.query(
        `SELECT p.*, u.username, u.avatar AS user_avatar
         FROM pins p
         JOIN users u ON p.user_id = u.id
         WHERE p.id = $1`,
        [inserted[0].id]
      );

      indexPinInTrie(rows[0]);

      return res.status(201).json({
        message: 'Pin created successfully.',
        pin: rows[0]
      });
    } catch (err) {
      fs.unlink(req.file.path, () => {});
      console.error('Create pin error:', err);
      return res.status(500).json({ error: 'Unable to create pin.' });
    }
  });
});

/**
 * GET /api/pins/:id
 * Fetches full details for a single pin, including whether the current user liked it.
 */
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const pinId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(pinId) || pinId <= 0) {
      return res.status(400).json({ error: 'Invalid pin ID.' });
    }

    const { rows } = await pool.query(
      `SELECT p.*, u.username, u.avatar AS user_avatar,
              EXISTS(SELECT 1 FROM likes l WHERE l.pin_id = p.id AND l.user_id = $1) AS is_liked
       FROM pins p
       JOIN users u ON p.user_id = u.id
       WHERE p.id = $2`,
      [req.user.id, pinId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Pin not found.' });
    }

    const pin = rows[0];
    pin.is_liked = Boolean(pin.is_liked);
    pin.is_owner = pin.user_id === req.user.id;

    return res.status(200).json({ pin });
  } catch (err) {
    console.error('Get pin error:', err);
    return res.status(500).json({ error: 'Unable to load pin details.' });
  }
});

/**
 * POST /api/pins/:id/like
 * Toggles like status for a pin inside a MySQL transaction.
 */
router.post('/:id/like', requireAuth, async (req, res) => {
  const pinId = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(pinId) || pinId <= 0) {
    return res.status(400).json({ error: 'Invalid pin ID.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: pinRows } = await client.query('SELECT id, likes_count FROM pins WHERE id = $1 FOR UPDATE', [pinId]);
    if (pinRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Pin not found.' });
    }

    const { rows: likeRows } = await client.query(
      'SELECT 1 FROM likes WHERE user_id = $1 AND pin_id = $2',
      [req.user.id, pinId]
    );

    let liked;
    if (likeRows.length > 0) {
      await client.query('DELETE FROM likes WHERE user_id = $1 AND pin_id = $2', [req.user.id, pinId]);
      await client.query('UPDATE pins SET likes_count = GREATEST(likes_count - 1, 0) WHERE id = $1', [pinId]);
      liked = false;
    } else {
      await client.query('INSERT INTO likes (user_id, pin_id) VALUES ($1, $2)', [req.user.id, pinId]);
      await client.query('UPDATE pins SET likes_count = likes_count + 1 WHERE id = $1', [pinId]);
      liked = true;
    }

    const { rows: updated } = await client.query('SELECT likes_count FROM pins WHERE id = $1', [pinId]);
    await client.query('COMMIT');

    return res.status(200).json({
      liked,
      likes_count: updated[0].likes_count
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Toggle like error:', err);
    return res.status(500).json({ error: 'Unable to update like.' });
  } finally {
    client.release();
  }
});

/**
 * PATCH /api/pins/:id
 * Updates a pin's title, description, tags, and optional image if the user is the owner.
 */
router.patch('/:id', requireAuth, (req, res) => {
  upload.single('image')(req, res, async (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: uploadErr.message || 'Image upload failed.' });
    }

    const pinId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(pinId) || pinId <= 0) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Invalid pin ID.' });
    }

    try {
      const { rows: existingRows } = await pool.query(
        'SELECT id, user_id, title, description, tags, image_path FROM pins WHERE id = $1',
        [pinId]
      );
      if (existingRows.length === 0) {
        if (req.file) fs.unlink(req.file.path, () => {});
        return res.status(404).json({ error: 'Pin not found.' });
      }

      const oldPin = existingRows[0];
      if (oldPin.user_id !== req.user.id) {
        if (req.file) fs.unlink(req.file.path, () => {});
        return res.status(403).json({ error: 'You are not authorized to edit this pin.' });
      }

      const title = typeof req.body.title === 'string' ? req.body.title.trim() : oldPin.title;
      const description =
        typeof req.body.description === 'string' ? req.body.description.trim() : oldPin.description;
      const tags = typeof req.body.tags === 'string' ? req.body.tags.trim() : oldPin.tags;

      if (!title || title.length > 150) {
        if (req.file) fs.unlink(req.file.path, () => {});
        return res.status(400).json({ error: 'Title is required (max 150 characters).' });
      }

      let imagePath = oldPin.image_path;
      if (req.file) {
        const fileBuffer = fs.readFileSync(req.file.path);
        const mimeType = req.file.mimetype || 'image/jpeg';
        imagePath = `data:${mimeType};base64,${fileBuffer.toString('base64')}`;
        fs.unlink(req.file.path, () => {});
      }

      await pool.query(
        'UPDATE pins SET title = $1, description = $2, tags = $3, image_path = $4 WHERE id = $5',
        [title, description || null, tags || null, imagePath, pinId]
      );

      const { rows: updatedRows } = await pool.query(
        `SELECT p.*, u.username, u.avatar AS user_avatar
         FROM pins p
         JOIN users u ON p.user_id = u.id
         WHERE p.id = $1`,
        [pinId]
      );

      removePinFromTrie(oldPin);
      indexPinInTrie(updatedRows[0]);

      return res.status(200).json({
        message: 'Pin updated successfully.',
        pin: updatedRows[0]
      });
    } catch (err) {
      if (req.file) fs.unlink(req.file.path, () => {});
      console.error('Update pin error:', err);
      return res.status(500).json({ error: 'Unable to update pin.' });
    }
  });
});

/**
 * DELETE /api/pins/:id
 * Deletes a pin if the authenticated user is the owner.
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const pinId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(pinId) || pinId <= 0) {
      return res.status(400).json({ error: 'Invalid pin ID.' });
    }

    const { rows } = await pool.query('SELECT id, user_id, title, tags, image_path FROM pins WHERE id = $1', [pinId]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Pin not found.' });
    }

    if (rows[0].user_id !== req.user.id) {
      return res.status(403).json({ error: 'You are not authorized to delete this pin.' });
    }

    await pool.query('DELETE FROM pins WHERE id = $1', [pinId]);
    removePinFromTrie(rows[0]);

    const fullImagePath = path.join(__dirname, '..', 'public', rows[0].image_path);
    fs.unlink(fullImagePath, () => {});

    return res.status(200).json({ message: 'Pin deleted successfully.' });
  } catch (err) {
    console.error('Delete pin error:', err);
    return res.status(500).json({ error: 'Unable to delete pin.' });
  }
});

module.exports = router;
