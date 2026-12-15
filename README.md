[English](README_EN.md)

# indiegeeker · 独立极客

indiegeeker 的双语个人站，收录独立产品、工程实验和技术文章，并提供项目合作入口。

- [网站](https://indiegeeker.com/)
- [GitHub 仓库](https://github.com/indie-geeker/portfolio-site)
- [RSS](https://indiegeeker.com/rss.xml)

## 本地开发

项目使用 Astro、React、TypeScript 和 SQLite。Node.js 版本要求为 22.12 或以上，包管理器版本以 `package.json` 为准。

```bash
pnpm install --frozen-lockfile
pnpm dev
```

开发服务器默认运行在 `http://localhost:4321`，启动前会执行数据库迁移。在另一个终端执行 `pnpm admin:init` 创建管理员，然后访问 `/admin`，即可编辑产品、文章、首页、关于页和站点设置。

## 内容与部署

- 双语页面位于 `src/pages/[lang]/`，网站默认文案位于 `src/lib/content/settings.ts`。
- 后台内容及上传资源保存在 `CONTENT_DATA_DIR`。仓库内的 Markdown 文章与 MDX 产品分别位于 `src/content/blog/` 和 `src/content/projects/`。
- 从 [环境变量示例](.env.example) 查看可用配置。生产环境将 `PUBLIC_SITE_URL` 和 `APP_ORIGIN` 设置为同一个 HTTPS 源地址，并为 `CONTENT_DATA_DIR` 配置持久化目录。
- 生产环境执行 `pnpm build`、`pnpm db:migrate` 和 `pnpm start:server`。容器配置见 [Docker Compose](deploy/compose.yaml)，完整的打包、Ubuntu、宝塔面板与 Nginx 部署说明见 [部署指南](deploy/DEPLOYMENT.md)。

## 许可证

© 2026 indiegeeker。项目源码采用 [MIT 许可证](LICENSE)。
