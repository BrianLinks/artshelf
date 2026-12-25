import type { Migration } from "../migrate.js";

export const migration008: Migration = {
  id: 8,
  name: "password_resets",
  sql: `
    CREATE TABLE password_resets (
      id                 INTEGER PRIMARY KEY,
      user_id            INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
      token_hash         TEXT NOT NULL UNIQUE,
      created_by_user_id INTEGER REFERENCES users (id),
      created_at         TEXT NOT NULL,
      expires_at         TEXT NOT NULL,
      used_at            TEXT
    );
    CREATE INDEX idx_password_resets_user ON password_resets (user_id, used_at);
  `,
};
