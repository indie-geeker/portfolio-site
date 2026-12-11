-- Replace previously seeded identity text while preserving individually edited settings.
WITH replacements(section, field, previous, replacement) AS (
  VALUES
    ('profile', 'brandEn', 'IndieGeeker', 'indiegeeker'),
    ('profile', 'locationZh', '中国 · 上海', 'UTC+8'),
    ('profile', 'locationEn', 'SHANGHAI, CN', 'UTC+8'),
    ('about', 'introZh',
      '独立全栈开发者与产品创作者，常驻上海。专注 Web 应用、软件定制、交互体验打磨与长期技术写作。',
      '独立全栈开发者与产品创作者。专注 Web 应用、软件定制、交互体验打磨与长期技术写作。'),
    ('about', 'introEn',
      'Independent full-stack engineer and product maker based in Shanghai. Focused on reliable web apps, custom software, refined interaction craft, and long-form technical writing.',
      'Independent full-stack engineer and product maker. Focused on reliable web apps, custom software, refined interaction craft, and long-form technical writing.')
), section_patches AS (
  SELECT section, json_group_object(field, replacement) AS patch
  FROM site_settings CROSS JOIN replacements
  WHERE key = 'site_config_v1'
    AND json_extract(
      CASE WHEN json_valid(value) THEN value END,
      '$.' || section || '.' || field
    ) = previous
  GROUP BY section
)
UPDATE site_settings
SET value = json_patch(value, (SELECT json_group_object(section, json(patch)) FROM section_patches)),
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE key = 'site_config_v1' AND EXISTS (SELECT 1 FROM section_patches);

INSERT OR IGNORE INTO schema_migrations VALUES(6, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
