-- PINSPIRE Database Schema
-- Project: Data Structures in Action (S.Y. B.Tech Computer Engineering)
-- Note: Strictly no sample/seed data. Starts with an empty database.

CREATE DATABASE IF NOT EXISTS pinspire
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE pinspire;

-- 1. Users Table (Graph Vertices)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  avatar VARCHAR(255) DEFAULT NULL,
  bio TEXT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_username (username)
) ENGINE=InnoDB;

-- 2. Pins Table (MaxHeap Items & Trie Searchable Content)
CREATE TABLE IF NOT EXISTS pins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(150) NOT NULL,
  description TEXT DEFAULT NULL,
  image_path VARCHAR(255) NOT NULL,
  tags VARCHAR(255) DEFAULT NULL,
  likes_count INT NOT NULL DEFAULT 0,
  saves_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pins_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  INDEX idx_pins_user_id (user_id),
  INDEX idx_pins_created_at (created_at)
) ENGINE=InnoDB;

-- 3. Boards Table (Each Board Owns a LinkedList of Saved Pins)
CREATE TABLE IF NOT EXISTS boards (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(100) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_boards_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  UNIQUE KEY uq_user_board_name (user_id, name),
  INDEX idx_boards_user_id (user_id)
) ENGINE=InnoDB;

-- 4. Board Pins Table (Persists LinkedList Order via position)
CREATE TABLE IF NOT EXISTS board_pins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  board_id INT NOT NULL,
  pin_id INT NOT NULL,
  position INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_board_pins_board
    FOREIGN KEY (board_id) REFERENCES boards(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_board_pins_pin
    FOREIGN KEY (pin_id) REFERENCES pins(id)
    ON DELETE CASCADE,
  UNIQUE KEY uq_board_pin (board_id, pin_id),
  INDEX idx_board_pins_order (board_id, position)
) ENGINE=InnoDB;

-- 5. Follows Table (Directed Graph Edges: follower_id -> following_id)
CREATE TABLE IF NOT EXISTS follows (
  follower_id INT NOT NULL,
  following_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (follower_id, following_id),
  CONSTRAINT fk_follows_follower
    FOREIGN KEY (follower_id) REFERENCES users(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_follows_following
    FOREIGN KEY (following_id) REFERENCES users(id)
    ON DELETE CASCADE,
  INDEX idx_follows_following (following_id)
) ENGINE=InnoDB;

-- 6. Likes Table
CREATE TABLE IF NOT EXISTS likes (
  user_id INT NOT NULL,
  pin_id INT NOT NULL,
  PRIMARY KEY (user_id, pin_id),
  CONSTRAINT fk_likes_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_likes_pin
    FOREIGN KEY (pin_id) REFERENCES pins(id)
    ON DELETE CASCADE
) ENGINE=InnoDB;
