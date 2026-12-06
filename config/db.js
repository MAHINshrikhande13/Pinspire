const { Pool } = require('pg');
require('dotenv').config();

// Supports either a single DATABASE_URL (used by Render/cloud hosts) or individual DB_* vars
const useSsl = Boolean(process.env.DATABASE_URL) || process.env.DB_SSL === 'true';

const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: useSsl ? { rejectUnauthorized: false } : false
    })
  : new Pool({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 5432,
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'pinspire',
      ssl: useSsl ? { rejectUnauthorized: false } : false
    });

/**
 * Verifies that PostgreSQL is reachable at server startup.
 */
async function testConnection() {
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
    console.log('PostgreSQL connected successfully.');
  } finally {
    client.release();
  }
}

module.exports = {
  pool,
  testConnection
};
