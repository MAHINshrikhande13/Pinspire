const express = require('express');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const { pool, testConnection } = require('./config/db');
const { initGraphFromDB, initBoardsFromDB, initTrieFromDB } = require('./config/dsState');
const authRoutes = require('./routes/auth');
const followRoutes = require('./routes/follow');
const pinsRoutes = require('./routes/pins');
const { router: feedRoutes } = require('./routes/feed');
const boardsRoutes = require('./routes/boards');
const searchRoutes = require('./routes/search');
const dslabRoutes = require('./routes/dslab');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, 'public', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

// Core middleware
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Static assets & uploaded images
app.use('/uploads', express.static(uploadsDir));
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/follow', followRoutes);
app.use('/api/pins', pinsRoutes);
app.use('/api/feed', feedRoutes);
app.use('/api/boards', boardsRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/dslab', dslabRoutes);

// Health check endpoint
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected', phase: 8 });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      database: 'disconnected',
      message: err.message,
    });
  }
});

// 404 handler for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Centralized error handler
app.use((err, _req, res, _next) => {
  console.error('[Server Error]', err);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Image size must be 8 MB or smaller.' });
  }
  const status = err.status || (err.message && err.message.includes('images are allowed') ? 400 : 500);
  res.status(status).json({
    error: err.message || 'Internal server error.',
  });
});

async function startServer() {
  const dbReady = await testConnection();
  if (dbReady) {
    try {
      await initGraphFromDB();
      await initBoardsFromDB();
      await initTrieFromDB();
    } catch (err) {
      console.error('[DS] Failed to hydrate data structures from PostgreSQL:', err.message);
    }
  } else {
    console.warn('[Server] Starting Express without an active PostgreSQL connection. DB routes will fail until PostgreSQL is ready.');
  }

  app.listen(PORT, () => {
    console.log(`[Pinspire] Server running at http://localhost:${PORT}`);
  });
}

startServer();
