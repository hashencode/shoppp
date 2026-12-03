CREATE TABLE storefront_editor_sessions_next (
  id TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  draft_id TEXT NOT NULL REFERENCES storefront_experience_drafts(id),
  actor_id TEXT NOT NULL,
  catalog_release_id TEXT REFERENCES catalog_releases(id),
  store_read_scope TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  CHECK ((catalog_release_id IS NULL) = (store_read_scope IS NOT NULL))
);
INSERT INTO storefront_editor_sessions_next
  (id, nonce, draft_id, actor_id, catalog_release_id, created_at, expires_at)
SELECT id, nonce, draft_id, actor_id, catalog_release_id, created_at, expires_at
  FROM storefront_editor_sessions;
DROP TABLE storefront_editor_sessions;
ALTER TABLE storefront_editor_sessions_next RENAME TO storefront_editor_sessions;
CREATE INDEX storefront_editor_sessions_draft ON storefront_editor_sessions(draft_id, expires_at);
CREATE INDEX storefront_editor_sessions_expiry ON storefront_editor_sessions(expires_at);
