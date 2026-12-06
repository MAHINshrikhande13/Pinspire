const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

/**
 * Middleware that protects routes by verifying the JWT stored in an HttpOnly cookie
 * (with Authorization: Bearer fallback for API testing).
 */
async function requireAuth(req, res, next) {
  try {
    let token = req.cookies && req.cookies.token;

    if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.slice(7);
    }

    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const { rows } = await pool.query(
      'SELECT id, username, email, avatar, bio, created_at FROM users WHERE id = $1',
      [decoded.userId]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'User account no longer exists.' });
    }

    req.user = rows[0];
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
    if (err.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Invalid authentication token.' });
    }
    console.error('Auth middleware error:', err);
    return res.status(500).json({ error: 'Internal authentication error.' });
  }
}

module.exports = {
  requireAuth
};
