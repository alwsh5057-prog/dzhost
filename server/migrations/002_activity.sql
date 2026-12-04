CREATE TABLE activity (
  id text PRIMARY KEY,
  kind text NOT NULL,
  user_id text,
  email text,
  bot_name text,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_created_idx ON activity (created_at);
INSERT INTO activity (id, kind, user_id, email, created_at)
  SELECT 'bf-u-' || id, 'signup', id, email, created_at FROM users;
INSERT INTO activity (id, kind, user_id, email, bot_name, detail, created_at)
  SELECT 'bf-b-' || b.id, 'bot_added', b.user_id, u.email, b.name, b.runtime, b.created_at FROM bots b JOIN users u ON u.id = b.user_id;
