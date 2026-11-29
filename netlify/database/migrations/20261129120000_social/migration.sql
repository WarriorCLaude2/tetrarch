-- Player accounts (keyed by Netlify Identity user id), friends, blocks and direct messages.
CREATE TABLE players (
  user_id      TEXT PRIMARY KEY,
  username     TEXT NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,20}$'),
  display_name TEXT NOT NULL,
  avatar       TEXT NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE friend_requests (
  from_id    TEXT NOT NULL REFERENCES players ON DELETE CASCADE,
  to_id      TEXT NOT NULL REFERENCES players ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (from_id, to_id)
);

-- One row per friendship, stored with a < b.
CREATE TABLE friendships (
  a          TEXT NOT NULL REFERENCES players ON DELETE CASCADE,
  b          TEXT NOT NULL REFERENCES players ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (a, b),
  CHECK (a < b)
);

CREATE TABLE blocks (
  blocker    TEXT NOT NULL REFERENCES players ON DELETE CASCADE,
  blocked    TEXT NOT NULL REFERENCES players ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker, blocked)
);

CREATE TABLE messages (
  id         BIGSERIAL PRIMARY KEY,
  from_id    TEXT NOT NULL REFERENCES players ON DELETE CASCADE,
  to_id      TEXT NOT NULL REFERENCES players ON DELETE CASCADE,
  body       TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  invite     TEXT CHECK (invite ~ '^[A-Z0-9]{5}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at    TIMESTAMPTZ
);
CREATE INDEX messages_pair ON messages (LEAST(from_id, to_id), GREATEST(from_id, to_id), id);
CREATE INDEX messages_unread ON messages (to_id) WHERE read_at IS NULL;
