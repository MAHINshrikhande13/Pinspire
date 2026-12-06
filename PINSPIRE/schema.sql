-- ============================================================
-- PINSPIRE DATABASE SCHEMA (PostgreSQL)
-- Strict Rule: NO sample/demo/fake users, pins, or follows.
-- Every row comes from real user interactions.
--
-- Setup:
--   1. createdb -U postgres pinspire   (or CREATE DATABASE pinspire;)
--   2. psql -U postgres -d pinspire -f schema.sql
-- ============================================================

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  avatar VARCHAR(255) DEFAULT NULL,
  bio VARCHAR(300) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_created_at ON users (created_at);

-- 2. Pins Table
CREATE TABLE IF NOT EXISTS pins (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  title VARCHAR(150) NOT NULL,
  description TEXT DEFAULT '',
  image_path VARCHAR(255) NOT NULL,
  tags VARCHAR(500) NOT NULL DEFAULT '',
  likes_count INTEGER NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
  saves_count INTEGER NOT NULL DEFAULT 0 CHECK (saves_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pins_user_id ON pins (user_id);
CREATE INDEX IF NOT EXISTS idx_pins_created_at ON pins (created_at);

-- 3. Boards Table
CREATE TABLE IF NOT EXISTS boards (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_boards_user_name UNIQUE (user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_boards_user_id ON boards (user_id);

-- 4. Board Pins Table (persists Linked List order via `position`)
CREATE TABLE IF NOT EXISTS board_pins (
  id SERIAL PRIMARY KEY,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE ON UPDATE CASCADE,
  pin_id INTEGER NOT NULL REFERENCES pins(id) ON DELETE CASCADE ON UPDATE CASCADE,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  CONSTRAINT uq_board_pins_pair UNIQUE (board_id, pin_id)
);

CREATE INDEX IF NOT EXISTS idx_board_pins_order ON board_pins (board_id, position);
CREATE INDEX IF NOT EXISTS idx_board_pins_pin ON board_pins (pin_id);

-- 5. Follows Table (persists Directed Graph edges: follower_id -> following_id)
CREATE TABLE IF NOT EXISTS follows (
  follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  following_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id),
  CONSTRAINT chk_no_self_follow CHECK (follower_id <> following_id)
);

CREATE INDEX IF NOT EXISTS idx_follows_following ON follows (following_id);

-- 6. Likes Table
CREATE TABLE IF NOT EXISTS likes (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  pin_id INTEGER NOT NULL REFERENCES pins(id) ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY (user_id, pin_id)
);

CREATE INDEX IF NOT EXISTS idx_likes_pin ON likes (pin_id);
