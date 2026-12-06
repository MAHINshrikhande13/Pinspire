-- PINSPIRE Database Schema (PostgreSQL)
-- Project: Data Structures in Action (S.Y. B.Tech Computer Engineering)
-- Note: Strictly no sample/seed data. Starts with an empty database.

-- 1. Users Table (Graph Vertices)
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  avatar VARCHAR(255) DEFAULT NULL,
  bio TEXT DEFAULT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_users_username ON users (username);

-- 2. Pins Table (MaxHeap Items & Trie Searchable Content)
CREATE TABLE IF NOT EXISTS pins (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(150) NOT NULL,
  description TEXT DEFAULT NULL,
  image_path VARCHAR(255) NOT NULL,
  tags VARCHAR(255) DEFAULT NULL,
  likes_count INT NOT NULL DEFAULT 0,
  saves_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_pins_user_id ON pins (user_id);
CREATE INDEX IF NOT EXISTS idx_pins_created_at ON pins (created_at);

-- 3. Boards Table (Each Board Owns a LinkedList of Saved Pins)
CREATE TABLE IF NOT EXISTS boards (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_user_board_name UNIQUE (user_id, name)
);
CREATE INDEX IF NOT EXISTS idx_boards_user_id ON boards (user_id);

-- 4. Board Pins Table (Persists LinkedList Order via position)
CREATE TABLE IF NOT EXISTS board_pins (
  id SERIAL PRIMARY KEY,
  board_id INT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  pin_id INT NOT NULL REFERENCES pins(id) ON DELETE CASCADE,
  position INT NOT NULL DEFAULT 0,
  CONSTRAINT uq_board_pin UNIQUE (board_id, pin_id)
);
CREATE INDEX IF NOT EXISTS idx_board_pins_order ON board_pins (board_id, position);

-- 5. Follows Table (Directed Graph Edges: follower_id -> following_id)
CREATE TABLE IF NOT EXISTS follows (
  follower_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  following_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (follower_id, following_id)
);
CREATE INDEX IF NOT EXISTS idx_follows_following ON follows (following_id);

-- 6. Likes Table
CREATE TABLE IF NOT EXISTS likes (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pin_id INT NOT NULL REFERENCES pins(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, pin_id)
);
