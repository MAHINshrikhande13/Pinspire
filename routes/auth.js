const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { followGraph, indexUserInTrie } = require('../services/dsSync');

const router = express.Router();

const SALT_ROUNDS = 10;
const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Issues a signed JWT and stores it in a secure HttpOnly cookie.
 */
function setAuthCookie(res, userId) {
  const token = jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );

  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: COOKIE_MAX_AGE_MS
  });
}

/**
 * Validates signup fields and returns an error message if invalid, or null if valid.
 */
function validateSignupInput(username, email, password) {
  if (!username || !email || !password) {
    return 'Username, email, and password are required.';
  }
  if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
    return 'Username must be 3-30 characters using only letters, numbers, and underscores.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100) {
    return 'Please provide a valid email address.';
  }
  if (typeof password !== 'string' || password.length < 6) {
    return 'Password must be at least 6 characters long.';
  }
  return null;
}

/**
 * POST /api/auth/signup
 * Registers a new user, hashes the password with bcrypt, and sets an HttpOnly JWT cookie.
 */
router.post('/signup', async (req, res) => {
  try {
    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = req.body.password;

    const validationError = validateSignupInput(username, email, password);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    // Prevent duplicate username or email
    const [existing] = await pool.query(
      'SELECT id, username, email FROM users WHERE username = ? OR email = ?',
      [username, email]
    );

    if (existing.length > 0) {
      const takenField = existing[0].email === email ? 'Email' : 'Username';
      return res.status(409).json({ error: `${takenField} is already registered.` });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const [result] = await pool.query(
      'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
      [username, email, passwordHash]
    );

    const [createdUsers] = await pool.query(
      'SELECT id, username, email, avatar, bio, created_at FROM users WHERE id = ?',
      [result.insertId]
    );

    const user = createdUsers[0];
    followGraph.addUser(user.id);
    indexUserInTrie(user);
    setAuthCookie(res, user.id);

    return res.status(201).json({
      message: 'Account created successfully.',
      user
    });
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(500).json({ error: 'Unable to create account. Please try again.' });
  }
});

/**
 * POST /api/auth/login
 * Authenticates a user by email or username and sets an HttpOnly JWT cookie.
 */
router.post('/login', async (req, res) => {
  try {
    const identifier = typeof req.body.identifier === 'string' ? req.body.identifier.trim() : '';
    const password = req.body.password;

    if (!identifier || !password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email/username and password are required.' });
    }

    const [rows] = await pool.query(
      'SELECT id, username, email, password_hash, avatar, bio, created_at FROM users WHERE email = ? OR username = ?',
      [identifier.toLowerCase(), identifier]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username/email or password.' });
    }

    const userRecord = rows[0];
    const isMatch = await bcrypt.compare(password, userRecord.password_hash);

    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid username/email or password.' });
    }

    setAuthCookie(res, userRecord.id);

    // Never return password_hash to the client
    const safeUser = {
      id: userRecord.id,
      username: userRecord.username,
      email: userRecord.email,
      avatar: userRecord.avatar,
      bio: userRecord.bio,
      created_at: userRecord.created_at
    };

    return res.status(200).json({
      message: 'Logged in successfully.',
      user: safeUser
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Unable to log in. Please try again.' });
  }
});

/**
 * POST /api/auth/logout
 * Clears the authentication cookie.
 */
router.post('/logout', (req, res) => {
  res.clearCookie('token', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production'
  });
  return res.status(200).json({ message: 'Logged out successfully.' });
});

/**
 * GET /api/auth/me
 * Protected endpoint returning the currently authenticated user.
 */
router.get('/me', requireAuth, (req, res) => {
  return res.status(200).json({ user: req.user });
});

/**
 * PATCH /api/auth/profile
 * Updates the authenticated user's bio in MySQL.
 */
router.patch('/profile', requireAuth, async (req, res) => {
  try {
    const bio = typeof req.body.bio === 'string' ? req.body.bio.trim().slice(0, 500) : '';
    await pool.query('UPDATE users SET bio = ? WHERE id = ?', [bio || null, req.user.id]);
    return res.status(200).json({ message: 'Profile updated successfully.', bio: bio || null });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Unable to update profile.' });
  }
});

/**
 * GET /api/auth/notifications
 * Returns real notifications derived from actual MySQL `follows` and `likes` records.
 */
router.get('/notifications', requireAuth, async (req, res) => {
  try {
    const [followNotifs] = await pool.query(
      `SELECT f.follower_id AS actor_id, u.username AS actor_username, f.created_at, 'follow' AS type
       FROM follows f
       JOIN users u ON f.follower_id = u.id
       WHERE f.following_id = ?
       ORDER BY f.created_at DESC
       LIMIT 20`,
      [req.user.id]
    );

    const [likeNotifs] = await pool.query(
      `SELECT l.user_id AS actor_id, u.username AS actor_username, p.id AS pin_id, p.title AS pin_title, 'like' AS type
       FROM likes l
       JOIN users u ON l.user_id = u.id
       JOIN pins p ON l.pin_id = p.id
       WHERE p.user_id = ? AND l.user_id <> ?
       LIMIT 20`,
      [req.user.id, req.user.id]
    );

    return res.status(200).json({
      notifications: [...followNotifs, ...likeNotifs]
    });
  } catch (err) {
    console.error('Notifications error:', err);
    return res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

module.exports = router;
