const { Pool } = require('pg');
require('dotenv').config();

/**
 * PostgreSQL Connection Pool
 * Reads credentials from environment variables (.env).
 */
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'pinspire',
  max: 10,
});

/**
 * Verify PostgreSQL connectivity and confirm database is reachable.
 * @returns {Promise<boolean>}
 */
async function testConnection() {
  let client;
  try {
    client = await pool.connect();
    await client.query('SELECT 1');
    console.log('[DB] Connected to PostgreSQL database:', process.env.DB_NAME || 'pinspire');
    return true;
  } catch (err) {
    const details = err.errors
      ? err.errors.map((e) => `${e.code || ''} ${e.address || ''}:${e.port || ''} ${e.message}`.trim()).join(' | ')
      : err.message || err.code || String(err);
    console.error('[DB] PostgreSQL connection failed:', details);
    console.error('[DB] Check your .env credentials and make sure schema.sql has been imported.');
    return false;
  } finally {
    if (client) client.release();
  }
}

module.exports = { pool, testConnection };
