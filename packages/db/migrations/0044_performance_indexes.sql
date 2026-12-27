-- Partial index so catalog candidate write-freeze triggers do not scan catalog_releases.
CREATE INDEX IF NOT EXISTS catalog_releases_pending_candidate_idx
  ON catalog_releases(candidate_expires_at)
  WHERE purpose = 'private-preview' AND candidate_status = 'pending';

-- Hot foreign-key and operational lookup indexes.
CREATE INDEX IF NOT EXISTS order_lines_order_idx ON order_lines(order_id);
CREATE INDEX IF NOT EXISTS product_media_product_idx ON product_media(product_id, position);
CREATE INDEX IF NOT EXISTS notification_jobs_order_idx ON notification_jobs(order_id, created_at);
CREATE INDEX IF NOT EXISTS checkout_attempts_cart_idx ON checkout_attempts(cart_id);
CREATE INDEX IF NOT EXISTS orders_provider_payment_idx ON orders(provider_payment_id);
CREATE INDEX IF NOT EXISTS orders_email_idx ON orders(email);
CREATE INDEX IF NOT EXISTS shipping_zone_countries_country_idx
  ON shipping_zone_countries(country_code, zone_id);
CREATE INDEX IF NOT EXISTS audit_events_created_idx ON audit_events(created_at DESC, id);
