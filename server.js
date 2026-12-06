const path = require('path');
const fs = require('fs');
const express = require('express');
const cookieParser = require('cookie-parser');
require('dotenv').config();

const { pool, testConnection } = require('./config/db');
const { rebuildGraph, rebuildBoardLists, rebuildTrie } = require('./services/dsSync');
const authRoutes = require('./routes/auth');
const followRoutes = require('./routes/follow');
const pinRoutes = require('./routes/pins');
const feedRoutes = require('./routes/feed');
const boardRoutes = require('./routes/boards');
const searchRoutes = require('./routes/search');
const dslabRoutes = require('./routes/dslab');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Core middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Serve static frontend files
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/follow', followRoutes);
app.use('/api/pins', pinRoutes);
app.use('/api/feed', feedRoutes);
app.use('/api/boards', boardRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/dslab', dslabRoutes);

// Database & server health check endpoint
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.status(200).json({ status: 'ok', database: 'connected' });
  } catch (err) {
    return res.status(500).json({ status: 'error', database: 'disconnected', error: err.message });
  }
});

// Start server after verifying MySQL connection
async function startServer() {
  try {
    await testConnection();
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await pool.query(schemaSql);
    await pool.query('ALTER TABLE pins ALTER COLUMN image_path TYPE TEXT;');
    await rebuildGraph();
    await rebuildBoardLists();
    await rebuildTrie();
    app.listen(PORT, () => {
      console.log(`PINSPIRE server running at http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to connect to PostgreSQL:', err.message);
    console.error('Please ensure PostgreSQL is running, .env / DATABASE_URL is configured, and schema.sql has been imported.');
    process.exit(1);
  }
}

startServer();
