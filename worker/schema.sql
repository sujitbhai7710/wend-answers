-- D1 Database Schema for Wend Answers
CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL UNIQUE,
  puzzle_number INTEGER NOT NULL,
  grid_rows INTEGER NOT NULL DEFAULT 6,
  grid_cols INTEGER NOT NULL DEFAULT 6,
  puzzle_letters TEXT NOT NULL,
  holes TEXT NOT NULL DEFAULT '[]',
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS words (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL,
  word TEXT NOT NULL,
  path TEXT NOT NULL,
  color TEXT DEFAULT NULL,
  sort_order INTEGER DEFAULT 0,
  FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_games_date ON games(date);
CREATE INDEX IF NOT EXISTS idx_words_game_id ON words(game_id);
