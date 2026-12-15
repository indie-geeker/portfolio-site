[简体中文](README.md)

# indiegeeker

A bilingual portfolio and writing site by indiegeeker, featuring independent products, engineering experiments, and technical articles.

- [Website](https://indiegeeker.com/)
- [GitHub repository](https://github.com/indie-geeker/portfolio-site)
- [RSS](https://indiegeeker.com/rss.xml)

## Local development

The site uses Astro, React, TypeScript, and SQLite. It requires Node.js 22.12 or later. See `package.json` for the pnpm version.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

The dev server runs at `http://localhost:4321` and applies database migrations before starting. Run `pnpm admin:init` in a separate terminal to create an admin account, then visit `/admin` to manage products, articles, the home and About pages, and site settings.

## Content and deployment

- Localized pages are in `src/pages/[lang]/`. Default copy lives in `src/lib/content/settings.ts`.
- The admin stores content and uploads in `CONTENT_DATA_DIR`. Markdown articles and MDX products can also live in `src/content/blog/` and `src/content/projects/`.
- See the [example environment file](.env.example) for configuration. In production, set `PUBLIC_SITE_URL` and `APP_ORIGIN` to the same HTTPS origin and point `CONTENT_DATA_DIR` to a persistent directory.
- Run `pnpm build`, `pnpm db:migrate`, and `pnpm start:server` in production. See [Docker Compose](deploy/compose.yaml) for the container setup and the [Deployment Guide (Chinese)](deploy/DEPLOYMENT.md) for packaging, Ubuntu, Baota Panel, and Nginx instructions.

## License

© 2026 indiegeeker. The source code is available under the [MIT license](LICENSE).
