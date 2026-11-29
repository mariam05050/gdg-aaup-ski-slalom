CREATE TABLE personal_bests (
  player_key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  score INTEGER NOT NULL CHECK(score >= 0),
  active_ms INTEGER NOT NULL CHECK(active_ms BETWEEN 0 AND 60000),
  saved_at INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX leaderboard_order ON personal_bests(score DESC, active_ms DESC, saved_at, player_key);
