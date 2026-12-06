const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const { followGraph, searchTrie } = require('../config/dsState');
const { authenticateToken, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

const SALT_ROUNDS = 10;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,30}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Generate a signed JWT for an authenticated user.
 */
function signToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, email: user.email },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

/**
 * POST /api/auth/signup
 * Creates a real user row in PostgreSQL `users` table with bcrypt password hashing.
 */
router.post('/signup', async (req, res, next) => {
  try {
    const rawUsername = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const rawEmail = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const bio = typeof req.body.bio === 'string' ? req.body.bio.trim().slice(0, 300) : '';

    if (!USERNAME_REGEX.test(rawUsername)) {
      return res.status(400).json({
        error: 'Username must be 3–30 characters and contain only letters, numbers, or underscores.',
      });
    }

    if (!EMAIL_REGEX.test(rawEmail) || rawEmail.length > 120) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }

    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
    }

    // Check uniqueness in PostgreSQL (case-insensitive)
    const { rows: existing } = await pool.query(
      'SELECT id, username, email FROM users WHERE LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($2) LIMIT 1',
      [rawUsername, rawEmail]
    );

    if (existing.length > 0) {
      const conflictField =
        existing[0].username.toLowerCase() === rawUsername.toLowerCase() ? 'Username' : 'Email';
      return res.status(409).json({ error: `${conflictField} is already registered.` });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const { rows } = await pool.query(
      `INSERT INTO users (username, email, password_hash, bio)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, email, avatar, bio, created_at`,
      [rawUsername, rawEmail, passwordHash, bio]
    );

    const user = rows[0];
    followGraph.addUser(user.id);
    searchTrie.insert(user.username, { type: 'user', id: user.id });
    const token = signToken(user);

    return res.status(201).json({
      message: 'Account created successfully.',
      token,
      user,
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Username or email is already registered.' });
    }
    next(err);
  }
});

/**
 * POST /api/auth/login
 * Authenticates a real user from PostgreSQL `users` using email or username + password.
 */
router.post('/login', async (req, res, next) => {
  try {
    const identifier =
      typeof req.body.identifier === 'string'
        ? req.body.identifier.trim()
        : typeof req.body.email === 'string'
          ? req.body.email.trim()
          : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!identifier || !password) {
      return res.status(400).json({ error: 'Email/username and password are required.' });
    }

    const { rows } = await pool.query(
      `SELECT id, username, email, password_hash, avatar, bio, created_at
       FROM users
       WHERE LOWER(email) = LOWER($1) OR username = $2
       LIMIT 1`,
      [identifier, identifier]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const userRow = rows[0];
    const passwordMatches = await bcrypt.compare(password, userRow.password_hash);

    if (!passwordMatches) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const user = {
      id: userRow.id,
      username: userRow.username,
      email: userRow.email,
      avatar: userRow.avatar,
      bio: userRow.bio,
      created_at: userRow.created_at,
    };

    const token = signToken(user);

    return res.json({
      message: 'Logged in successfully.',
      token,
      user,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/me
 * Returns the currently authenticated user's profile from PostgreSQL.
 */
router.get('/me', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

/**
 * GET /api/auth/stats
 * Returns real live row counts from PostgreSQL (0 on an empty database).
 */
router.get('/stats', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM users) AS users,
        (SELECT COUNT(*)::int FROM pins) AS pins,
        (SELECT COUNT(*)::int FROM boards) AS boards,
        (SELECT COUNT(*)::int FROM follows) AS follows
    `);
    res.json({ stats: rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
