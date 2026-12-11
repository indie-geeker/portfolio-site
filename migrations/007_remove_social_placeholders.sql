-- Remove seeded social entries that still have no destination.
WITH settings AS (
  SELECT CASE WHEN json_valid(value) THEN value END AS value
  FROM site_settings
  WHERE key = 'site_config_v1'
), entries AS (
  SELECT item.key AS position, settings.value -> item.fullkey AS data
  FROM settings CROSS JOIN json_each(settings.value, '$.socials') AS item
  WHERE json_type(settings.value, '$.socials') = 'array'
), channels AS (
  SELECT position, data, (
    data ->> '$.id' IN ('x', 'rednote', 'wechat', 'linkedin', 'douyin')
    AND data ->> '$.platform' = data ->> '$.id'
    AND data ->> '$.placeholder' = 1
    AND trim(coalesce(data ->> '$.url', '')) IN ('', '#')
  ) AS seeded_placeholder
  FROM entries
)
UPDATE site_settings
SET value = json_set(value, '$.socials', (
  SELECT json_group_array(json(data))
  FROM (SELECT data FROM channels WHERE seeded_placeholder IS NOT TRUE ORDER BY position)
)), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE key = 'site_config_v1'
  AND EXISTS (SELECT 1 FROM channels WHERE seeded_placeholder);

INSERT OR IGNORE INTO schema_migrations VALUES(7, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
