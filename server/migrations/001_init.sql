CREATE TABLE users (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE bots (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  runtime text NOT NULL,
  entry_file text NOT NULL,
  token_enc text NOT NULL,
  discord_app_id text,
  discord_username text,
  has_avatar boolean NOT NULL DEFAULT false,
  desired_state text NOT NULL DEFAULT 'stopped',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bots_user_idx ON bots (user_id);
