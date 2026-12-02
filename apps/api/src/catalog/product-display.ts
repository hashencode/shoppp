// Admin catalog reads alias the base product as p and the current published revision as revision.
export const publishedProductRevisionJoinSql = `LEFT JOIN product_revisions revision ON revision.id = (
  SELECT r.id FROM product_revisions r
   WHERE p.status = 'published' AND r.product_id = p.id AND r.status = 'published'
   ORDER BY r.published_at DESC, r.id DESC LIMIT 1
)`;

export const currentProductNameSql =
  "COALESCE(json_extract(revision.content_json, '$.name'), p.name)";
