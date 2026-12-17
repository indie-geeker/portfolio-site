# 部署指南（在线构建 & 离线构建 / Ubuntu / 宝塔 / Docker / Nginx）

本文档提供本站点（Astro 7 SSR + React + SQLite）的完整生产部署手册。文档按 **在线构建部署** 与 **离线构建部署** 两条主路线组织，每条路线均区分 **源码构建（Ubuntu 原生 / 宝塔面板）** 与 **Docker 构建**，且每种方式均给出完整的 **构建 → 上传 → 部署 → 备份（含恢复） → 更新 → 回滚** 闭环操作。

---

## 目录

1. [架构说明、环境要求与方案选型](#1-架构说明环境要求与方案选型)
2. [环境变量配置（所有方式通用）](#2-环境变量配置所有方式通用)
3. [路线一：在线构建部署（服务器可联网）](#3-路线一在线构建部署服务器可联网)
   - [3.1 在线源码构建：Ubuntu 原生（Systemd）](#31-在线源码构建ubuntu-原生systemd)
   - [3.2 在线源码构建：宝塔面板（BT Panel）](#32-在线源码构建宝塔面板bt-panel)
   - [3.3 在线 Docker 构建部署（服务器构建 / 镜像仓库拉取）](#33-在线-docker-构建部署服务器构建--镜像仓库拉取)
4. [路线二：离线构建部署（跨架构打包上传，如 Mac ARM → Ubuntu x86_64）](#4-路线二离线构建部署跨架构打包上传如-mac-arm--ubuntu-x86_64)
   - [4.1 离线源码打包部署（发布包 → Ubuntu 原生 / 宝塔面板）](#41-离线源码打包部署发布包--ubuntu-原生--宝塔面板)
   - [4.2 离线 Docker 镜像构建部署（Mac ARM 导出 → Ubuntu x86_64 导入）](#42-离线-docker-镜像构建部署mac-arm-导出--ubuntu-x86_64-导入)
5. [Nginx 反向代理配置（所有方式通用）](#5-nginx-反向代理配置所有方式通用)
   - [5.1 Ubuntu 独立 Nginx 完整配置](#51-ubuntu-独立-nginx-完整配置)
   - [5.2 宝塔面板站点配置（绑定域名、申请 SSL 与 Nginx 反代）](#52-宝塔面板站点配置绑定域名申请-ssl-与-nginx-反代)
   - [5.3 关键 Nginx 参数说明](#53-关键-nginx-参数说明)
   - [5.4 使用非标准 HTTPS 端口访问（例如 `:6000`）](#54-使用非标准-https-端口访问例如-6000)
   - [5.5 个人备案合规模式与 Nginx 屏蔽配置](#55-个人备案合规模式与-nginx-屏蔽配置)
6. [管理员维护与常见问题排查](#6-管理员维护与常见问题排查)

---

## 1. 架构说明、环境要求与方案选型

### 运行架构

- **应用服务**：Astro 7（`@astrojs/node` standalone 模式），默认监听 `4321`，入口为 `dist/server/entry.mjs`。
- **数据存储**：SQLite（`better-sqlite3`，WAL 模式）与上传附件统一存放在 `CONTENT_DATA_DIR`（必须位于代码目录之外）。
- **原生依赖**：`better-sqlite3`、`argon2`、`sharp` 包含平台与 CPU 架构相关的原生二进制，**不可将 macOS / Windows 安装的 `node_modules` 直接拷贝到 Linux 运行**。
- **反向代理**：生产环境通过 Nginx 终止 HTTPS 并反代到本机 `127.0.0.1:4321`。

> [!IMPORTANT]
> **单实例约束**：SQLite WAL 模式不支持多进程/多副本并发写入。无论是 Systemd、PM2 还是 Docker，**必须以单实例运行**（PM2 必须使用 `exec_mode: "fork"`、`instances: 1`，严禁 Cluster 模式）。

### 环境要求

| 组件 | 要求 | 说明 |
| --- | --- | --- |
| 目标服务器 | Ubuntu 22.04 / 24.04 LTS（推荐） | 64 位 Linux（`x86_64` / `arm64`） |
| Node.js | `>= 22.12.0`（推荐 24 LTS） | 与 `package.json` 及 `deploy/Dockerfile` 一致（Docker 部署无需宿主机安装 Node） |
| 包管理器 | `pnpm@12.9.1` | 由 `package.json` 的 `packageManager` 锁定 |
| 编译工具 | `python3`、`make`、`g++` | 源码构建原生模块无预编译包时的回退编译环境 |
| HTTPS 证书 | 有效域名与 SSL 证书 | `NODE_ENV=production` 下非 `localhost` 强制要求 `https://` |

### 部署路线速览

| 路线 | 方式 | 适用场景 | 首次 / 日常更新传输量 | 核心特点 |
| --- | --- | --- | --- | --- |
| **在线构建** | [3.1 Ubuntu 原生源码](#31-在线源码构建ubuntu-原生systemd) | Ubuntu 服务器可连 Git/npm；小内存机器可用“本地构 `dist/` + 增量 `rsync`” | 源码拉取 < 1 MB；或本地构建仅同步 `dist/` **1–3 MB** | 轻量省内存、无 Docker 开销 |
| **在线构建** | [3.2 宝塔面板源码](#32-在线源码构建宝塔面板bt-panel) | 使用宝塔管理网站、SSL 与进程 | 源码拉取 < 1 MB | 可视化面板管理，需清理默认静态反代规则 |
| **在线构建** | [3.3 Docker 在线（直建 / 镜像仓库 / CI）](#33-在线-docker-构建部署服务器构建--镜像仓库拉取) | 服务器有 Docker（**国内服务器最推荐模式 B 本机推腾讯云 TCR；海外服务器推荐模式 C 走 GHCR**） | 首次约 **141 MB**；**日常仅增量推拉 `dist/` 层 ~1 MB** | 环境彻底隔离、构建+推送约 25 秒、版本 tag 秒级回滚 |
| **离线构建** | [4.1 离线源码压缩包](#41-离线源码打包部署发布包--ubuntu-原生--宝塔面板) | 服务器无外网/低配，部署到 Ubuntu 裸机或宝塔 | 每次全量包（含 Linux `node_modules`） | `current` 软链秒级切换与回滚 |
| **离线构建** | [4.2 离线 Docker 镜像](#42-离线-docker-镜像构建部署mac-arm-导出--ubuntu-x86_64-导入) | 服务器完全无外网但装有 Docker（**纯离线跨架构最省心**） | 每次全量 `.tar.gz` 约 **140 MB** | 隔离 Node 与 glibc 差异，导入镜像即可运行 |

> [!TIP]
> **Mac ARM 开发机 → Linux x86_64 生产服务器怎么选最省心？**
> - **中国大陆服务器（如腾讯云）+ 国内宽带 Mac 开发机**：**最推荐 [3.3 模式 B（本机 `--load` + `docker push` 增量推腾讯云 TCR 个人版）](#33-在线-docker-构建部署服务器构建--镜像仓库拉取)**。镜像瘦身后首次推送仅 **141 MB**（几十秒），日常改代码仅增量推送 **~1 MB**（构+推全程 ~25 秒），腾讯云服务器同厂秒拉。**不建议**用 GitHub Actions 跨洋直推腾讯云 TCR 个人版（实测限流约 2 KB/s）。
> - **海外服务器（可直连 `ghcr.io`）**：优先 **[3.3 模式 C（GitHub Actions 自动构建推 GHCR）](#33-在线-docker-构建部署服务器构建--镜像仓库拉取)**，本地 0 构建、0 上传。
> - **单台低配 VPS（1–2 GB 内存）追求极简**：优先 **[3.1 Ubuntu 原生](#31-在线源码构建ubuntu-原生systemd)**，首次在服务器装好依赖，日常在 Mac 本机 `pnpm build` 后只 `rsync` 约 **1–3 MB** 的 `dist/` 目录并重启服务（**不要**同步本机 `node_modules`）。
> - **目标服务器完全断网 / 内网隔离**：选 **[4.2 离线 Docker 镜像](#42-离线-docker-镜像构建部署mac-arm-导出--ubuntu-x86_64-导入)**。

---

## 2. 环境变量配置（所有方式通用）

模板见仓库根目录 [.env.example](../.env.example)。

| 变量名 | 生效阶段 | 生产必填 | 示例值 | 说明 |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | 运行期 | **是** | `production` | 开启生产安全校验（强制 HTTPS、管理员密码 ≥ 8 位、强制 `CONTENT_DATA_DIR`） |
| `HOST` | 运行期 | 推荐 | `127.0.0.1` | 本机 Nginx 反代填 `127.0.0.1`；Docker 容器内填 `0.0.0.0` |
| `PORT` | 运行期 | 推荐 | `4321` | 应用监听端口 |
| `PUBLIC_SITE_URL` | **构建期 + 运行期** | **是** | `https://example.com` | 写入 `astro.config.mjs` 的 `site`、`security.allowedDomains`、Sitemap、RSS，**必须与 `APP_ORIGIN` 同源** |
| `APP_ORIGIN` | 运行期 | **是** | `https://example.com` | 服务端 Origin / CSRF 校验与 Secure Cookie 使用。**禁止末尾斜杠 `/`**，生产必须 `https://` |
| `CONTENT_DATA_DIR` | 运行期 | **是** | `/var/lib/portfolio-site` | SQLite 与上传资源持久化目录，**必须置于代码目录之外** |
| `PERSONAL_BEIAN_MODE` | 运行期 | 否 | `true` | 强制开启个人备案合规模式（仅展示首页 + 博客 + 纯展示作品，屏蔽商业/交互页面与文案；也可在 `/admin/settings` 动态开关） |
| `PUBLIC_SITE_NAME` | **构建期** | 否 | `独立极客` | 可选预留参数（Dockerfile 自带默认值，实际站点名称在 `/admin` 后台动态修改，可不填） |
| `PUBLIC_GA4_ID` | **构建期** | 否 | `G-XXXXXXXXXX` | Google Analytics 4 ID（修改后需重新构建） |
| `PUBLIC_UMAMI_ID` | **构建期** | 否 | `xxxxxxxx-xxxx-...` | Umami Website ID（修改后需重新构建） |
| `NOTIFY_WEBHOOK_URL` | 运行期 | 否 | `https://open.feishu.cn/...` | 新合作咨询通知 Webhook（逗号分隔多个；自动适配飞书/企业微信/钉钉/Slack/Discord/通用 JSON） |
| `RESEND_API_KEY` | 运行期 | 否 | `re_xxxxxxxx` | Resend 邮件通知 API Key（需与 `NOTIFY_EMAIL_TO` 同时配置） |
| `NOTIFY_EMAIL_TO` | 运行期 | 否 | `you@example.com` | 接收通知邮箱（逗号分隔多个） |
| `NOTIFY_EMAIL_FROM` | 运行期 | 否 | `Portfolio <noreply@example.com>` | 发件人（需为 Resend 已验证域名），默认 `Portfolio <onboarding@resend.dev>` |

> [!WARNING]
> **环境变量加载注意点**：
> - `pnpm build` 会读取项目根目录 `.env`，**但 `node dist/server/entry.mjs` 以及 `pnpm db:migrate` / `pnpm admin:init` / `pnpm content:backup` / `pnpm content:restore` 不会自动读取 `.env`**。
> - 启动服务时必须显式注入环境变量（如 `node --env-file=.env dist/server/entry.mjs`、systemd `EnvironmentFile`、Docker `environment`）；
> - 手动执行 CLI 脚本前，必须先执行 `set -a && source <环境文件路径> && set +a`。

---

## 3. 路线一：在线构建部署（服务器可联网）

适用于目标 Ubuntu 服务器可直接访问 Git 仓库、npm 源或 Docker 镜像仓库的场景。

---

### 3.1 在线源码构建：Ubuntu 原生（Systemd）

以域名 `example.com`、运行用户 `portfolio`、代码目录 `/opt/portfolio-site`、数据目录 `/var/lib/portfolio-site`、备份目录 `/var/backups/portfolio-site` 为例。

#### ① 环境准备与构建

```bash
# 1. 安装基础工具、Node.js 24 LTS、pnpm、Nginx 与 Certbot
sudo apt update
sudo apt install -y curl git ca-certificates build-essential python3 nginx certbot python3-certbot-nginx

curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pnpm@12.9.1
node -v && pnpm -v

# 2. 创建低权限系统用户与隔离目录
sudo useradd --system --create-home --shell /bin/bash portfolio
sudo mkdir -p /opt/portfolio-site /var/lib/portfolio-site /var/backups/portfolio-site
sudo chown -R portfolio:portfolio /opt/portfolio-site /var/lib/portfolio-site /var/backups/portfolio-site
sudo chmod 700 /var/lib/portfolio-site /var/backups/portfolio-site

# 3. 创建生产环境变量文件
sudo tee /etc/portfolio-site.env > /dev/null <<'EOF'
NODE_ENV=production
HOST=127.0.0.1
PORT=4321

PUBLIC_SITE_URL=https://example.com
PUBLIC_SITE_NAME=独立极客
APP_ORIGIN=https://example.com
CONTENT_DATA_DIR=/var/lib/portfolio-site

PUBLIC_GA4_ID=
PUBLIC_UMAMI_ID=

NOTIFY_WEBHOOK_URL=
RESEND_API_KEY=
NOTIFY_EMAIL_TO=
NOTIFY_EMAIL_FROM=
EOF
sudo chown root:portfolio /etc/portfolio-site.env
sudo chmod 640 /etc/portfolio-site.env

# 4. 在线拉取源码、安装依赖并构建
#    注意：环境文件含 NODE_ENV=production，必须加 --prod=false 以保留 devDependencies 中的 tsx（运维脚本需要）
sudo -u portfolio git clone https://github.com/indie-geeker/portfolio-site.git /opt/portfolio-site
sudo -u portfolio bash -lc '
  cd /opt/portfolio-site
  set -a && source /etc/portfolio-site.env && set +a
  pnpm install --frozen-lockfile --prod=false
  pnpm build
'
```

#### ② 初始化部署与托管

```bash
# 1. 执行数据库迁移与初始化管理员（必须使用 portfolio 用户并加载环境文件，生产密码 ≥ 8 位）
sudo -u portfolio bash -lc '
  cd /opt/portfolio-site
  set -a && source /etc/portfolio-site.env && set +a
  pnpm db:migrate
  pnpm admin:init
'

# 2. 创建 Systemd 服务
sudo tee /etc/systemd/system/portfolio-site.service > /dev/null <<'EOF'
[Unit]
Description=Portfolio Site (Astro SSR)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=portfolio
Group=portfolio
WorkingDirectory=/opt/portfolio-site
EnvironmentFile=/etc/portfolio-site.env
ExecStart=/usr/bin/node /opt/portfolio-site/dist/server/entry.mjs
Restart=on-failure
RestartSec=5
TimeoutStopSec=15
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/var/lib/portfolio-site

[Install]
WantedBy=multi-user.target
EOF

# 3. 启动服务并验收
sudo systemctl daemon-reload
sudo systemctl enable --now portfolio-site
curl -fsS http://127.0.0.1:4321/health?ready && echo ""
```

随后按 [第 5.1 节 Ubuntu Nginx 配置](#51-ubuntu-独立-nginx-完整配置) 配置域名与 HTTPS。

#### ③ 备份与恢复

```bash
# 在线热备份（自动导出 SQLite 快照、assets/、originals/ 与 manifest.json SHA-256 校验清单）
sudo -u portfolio bash -lc '
  cd /opt/portfolio-site
  set -a && source /etc/portfolio-site.env && set +a
  pnpm content:backup "/var/backups/portfolio-site/$(date +%Y%m%d-%H%M%S)"
'
```

定时备份（`sudo crontab -e`，每天凌晨 3 点备份并保留 14 天）：

```cron
0 3 * * * sudo -u portfolio bash -lc 'cd /opt/portfolio-site && set -a && source /etc/portfolio-site.env && set +a && pnpm content:backup "/var/backups/portfolio-site/$(date +\%Y\%m\%d-\%H\%M\%S)"' && find /var/backups/portfolio-site -mindepth 1 -maxdepth 1 -type d -mtime +14 -exec rm -rf {} +
```

**恢复备份**（`CONTENT_DATA_DIR` 必须为空目录）：

```bash
# 1. 停止服务并移走旧数据目录
sudo systemctl stop portfolio-site
sudo mv /var/lib/portfolio-site "/var/lib/portfolio-site.old.$(date +%Y%m%d-%H%M%S)"
sudo mkdir -p /var/lib/portfolio-site
sudo chown portfolio:portfolio /var/lib/portfolio-site
sudo chmod 700 /var/lib/portfolio-site

# 2. 从指定备份目录恢复（自动校验数据库与全部附件哈希，并清空旧会话）
sudo -u portfolio bash -lc '
  cd /opt/portfolio-site
  set -a && source /etc/portfolio-site.env && set +a
  pnpm content:restore /var/backups/portfolio-site/20261214-030000
'

# 3. 重启服务并验收
sudo systemctl start portfolio-site
curl -fsS http://127.0.0.1:4321/health?ready && echo ""
```

#### ④ 更新发版

```bash
# 1. 记录当前线上 commit（用于异常回滚）并先热备份
PREV_COMMIT=$(sudo -u portfolio git -C /opt/portfolio-site rev-parse HEAD)
echo "回滚基线 commit: $PREV_COMMIT"

sudo -u portfolio bash -lc '
  cd /opt/portfolio-site
  set -a && source /etc/portfolio-site.env && set +a
  pnpm content:backup "/var/backups/portfolio-site/pre-update-$(date +%Y%m%d-%H%M%S)"
'

# 2. 拉取最新代码、安装依赖、构建并执行新迁移
sudo -u portfolio bash -lc '
  cd /opt/portfolio-site
  set -a && source /etc/portfolio-site.env && set +a
  git pull --ff-only
  pnpm install --frozen-lockfile --prod=false
  pnpm build
  pnpm db:migrate
'

# 3. 重启并验证健康状态
sudo systemctl restart portfolio-site
curl -fsS http://127.0.0.1:4321/health?ready && echo ""
```

> [!TIP]
> **小内存服务器省流方案（本地 Mac 构建 `dist/` + 增量 `rsync` 同步，日常仅传 1–3 MB）**：
> 若服务器内存 < 2 GB（直接 `pnpm build` 容易 OOM），且服务器已完成上述首次依赖安装，日常改代码且未变更 `pnpm-lock.yaml` 时，可在 Mac 本机构建后仅同步平台无关的 `dist/`（约 2.9 MB，**切勿同步本机 `node_modules`**）：
> ```bash
> # 1. Mac 本机执行构建（PUBLIC_SITE_URL 必须与线上 APP_ORIGIN 完全一致）
> PUBLIC_SITE_URL="https://example.com" pnpm build
>
> # 2. 增量同步构建产物与运维脚本（压缩传输仅 ~1 MB）
> rsync -avz --delete dist/ user@your-server:/opt/portfolio-site/dist/
> rsync -avz migrations/ user@your-server:/opt/portfolio-site/migrations/
> rsync -avz scripts/ user@your-server:/opt/portfolio-site/scripts/
> rsync -avz src/lib/server/ user@your-server:/opt/portfolio-site/src/lib/server/
>
> # 3. 登录服务器修正属主、执行迁移并重启（仅当 pnpm-lock.yaml 变化时再补传并在服务器跑 pnpm install --frozen-lockfile --prod=false）
> sudo chown -R portfolio:portfolio /opt/portfolio-site/dist /opt/portfolio-site/migrations /opt/portfolio-site/scripts /opt/portfolio-site/src/lib/server
> sudo -u portfolio bash -lc 'cd /opt/portfolio-site && set -a && source /etc/portfolio-site.env && set +a && pnpm db:migrate'
> sudo systemctl restart portfolio-site
> ```

#### ⑤ 回滚

```bash
# 1. 回退代码到上一版本 commit（替换为更新前记录的 $PREV_COMMIT）并重建
sudo -u portfolio bash -lc '
  cd /opt/portfolio-site
  set -a && source /etc/portfolio-site.env && set +a
  git checkout <PREV_COMMIT>
  pnpm install --frozen-lockfile --prod=false
  pnpm build
'

# 2. 如本次更新未破坏数据库结构，直接重启即可：
sudo systemctl restart portfolio-site
curl -fsS http://127.0.0.1:4321/health?ready && echo ""

# 3. 如本次更新包含不可逆的数据库迁移，请按上方“③ 恢复备份”步骤恢复 pre-update-* 备份后再启动服务。
```

---

### 3.2 在线源码构建：宝塔面板（BT Panel）

以代码目录 `/www/wwwroot/portfolio-site`、数据目录 `/www/wwwroot/portfolio-site-data`、备份目录 `/www/backup/portfolio-site`、运行用户 `www` 为例。

#### ① 环境准备与构建

1. 登录宝塔面板 → **软件商店**，安装 **Nginx（1.24+）** 与 **Node.js 版本管理器**。
2. 在 **Node.js 版本管理器** 中安装 **Node.js 24.x**，并将其设为**命令行版本**。
3. 在终端验证并安装 `pnpm`、拉码与构建：

```bash
node -v
npm install -g pnpm@12.9.1
pnpm -v

# 1. 创建隔离目录并统一属主为 www
mkdir -p /www/wwwroot/portfolio-site /www/wwwroot/portfolio-site-data /www/backup/portfolio-site
chown -R www:www /www/wwwroot/portfolio-site /www/wwwroot/portfolio-site-data /www/backup/portfolio-site
chmod 700 /www/wwwroot/portfolio-site-data /www/backup/portfolio-site

# 2. 拉取代码
sudo -u www git clone https://github.com/indie-geeker/portfolio-site.git /www/wwwroot/portfolio-site

# 3. 创建环境变量文件
cat > /www/wwwroot/portfolio-site/.env <<'EOF'
NODE_ENV=production
HOST=127.0.0.1
PORT=4321

PUBLIC_SITE_URL=https://example.com
PUBLIC_SITE_NAME=独立极客
APP_ORIGIN=https://example.com
CONTENT_DATA_DIR=/www/wwwroot/portfolio-site-data

PUBLIC_GA4_ID=
PUBLIC_UMAMI_ID=

NOTIFY_WEBHOOK_URL=
RESEND_API_KEY=
NOTIFY_EMAIL_TO=
NOTIFY_EMAIL_FROM=
EOF
chown www:www /www/wwwroot/portfolio-site/.env
chmod 600 /www/wwwroot/portfolio-site/.env

# 4. 安装依赖并构建（.env 含 NODE_ENV=production，加 --prod=false 保留 tsx 运维依赖）
sudo -u www bash -lc '
  cd /www/wwwroot/portfolio-site
  set -a && source .env && set +a
  pnpm install --frozen-lockfile --prod=false
  pnpm build
'
```

#### ② 初始化部署与宝塔 Node 项目配置

```bash
# 以 www 用户执行迁移与管理员初始化（生产密码 ≥ 8 位）
sudo -u www bash -lc '
  cd /www/wwwroot/portfolio-site
  set -a && source .env && set +a
  pnpm db:migrate
  pnpm admin:init
'
```

在宝塔面板 → **网站** → **Node 项目** → **添加 Node 项目**：

| 配置项 | 填写内容 |
| --- | --- |
| 项目目录 | `/www/wwwroot/portfolio-site` |
| 项目名称 | `portfolio-site` |
| 启动选项 | **自定义启动命令**：`node --env-file=.env dist/server/entry.mjs` |
| 项目端口 | `4321` |
| Node 版本 | `v24.x.x`（需 `>= 22.12.0`） |
| 运行用户 | `www` |
| 开机启动 | 开启 |

> [!WARNING]
> 若改用宝塔 **PM2 管理器**，务必配置 `instances: 1`、`exec_mode: "fork"`，禁止开启 Cluster 多进程，并通过 `node_args: "--env-file=.env"` 或 `env` 完整注入环境变量。

启动后验证本机健康检查：

```bash
curl -fsS http://127.0.0.1:4321/health?ready && echo ""
```

然后按 [第 5.2 节宝塔面板站点配置](#52-宝塔面板站点配置绑定域名申请-ssl-与-nginx-反代) 绑定域名、申请免费 SSL（Let's Encrypt / LiteSSL）并清理默认静态资源正则块。

#### ③ 备份与恢复

在宝塔 **计划任务** → **添加任务（Shell 脚本）**，设置每天凌晨 3 点执行：

```bash
sudo -u www bash -lc '
  cd /www/wwwroot/portfolio-site
  set -a && source .env && set +a
  pnpm content:backup "/www/backup/portfolio-site/$(date +%Y%m%d-%H%M%S)"
'
find /www/backup/portfolio-site -mindepth 1 -maxdepth 1 -type d -mtime +14 -exec rm -rf {} +
```

**恢复备份**：
1. 在宝塔 **网站 → Node 项目** 中**停止** `portfolio-site`。
2. 终端执行：
   ```bash
   mv /www/wwwroot/portfolio-site-data "/www/wwwroot/portfolio-site-data.old.$(date +%Y%m%d-%H%M%S)"
   mkdir -p /www/wwwroot/portfolio-site-data
   chown www:www /www/wwwroot/portfolio-site-data
   chmod 700 /www/wwwroot/portfolio-site-data
   
   sudo -u www bash -lc '
     cd /www/wwwroot/portfolio-site
     set -a && source .env && set +a
     pnpm content:restore /www/backup/portfolio-site/20261214-030000
   '
   ```
3. 回到宝塔面板**启动** `portfolio-site` 并验证 `/health?ready`。

#### ④ 更新发版

```bash
# 1. 记录旧 commit 并热备份
PREV_COMMIT=$(sudo -u www git -C /www/wwwroot/portfolio-site rev-parse HEAD)
echo "回滚基线 commit: $PREV_COMMIT"

sudo -u www bash -lc '
  cd /www/wwwroot/portfolio-site
  set -a && source .env && set +a
  pnpm content:backup "/www/backup/portfolio-site/pre-update-$(date +%Y%m%d-%H%M%S)"
  git pull --ff-only
  pnpm install --frozen-lockfile --prod=false
  pnpm build
  pnpm db:migrate
'
```

回到宝塔 **网站 → Node 项目** 点击 **重启**，然后执行 `curl -fsS http://127.0.0.1:4321/health?ready`。

#### ⑤ 回滚

```bash
sudo -u www bash -lc '
  cd /www/wwwroot/portfolio-site
  set -a && source .env && set +a
  git checkout <PREV_COMMIT>
  pnpm install --frozen-lockfile --prod=false
  pnpm build
'
```

在宝塔面板 **重启** `portfolio-site`（如新版本涉及不可逆数据库变更，先停服按上方“③ 恢复备份”还原 `pre-update-*` 后再启动）。

---

### 3.3 在线 Docker 构建部署（服务器构建 / 镜像仓库拉取）

仓库内置已优化的多阶段 [deploy/Dockerfile](./Dockerfile) 与 [deploy/compose.yaml](./compose.yaml)，核心特性如下：
- **五阶段分层构建 + 生产依赖瘦身**（`base` → `deps` → `prod-deps` / `build` → `runtime`）：通过 BuildKit 缓存挂载加速本地构建；`package.json` 已将仅构建期依赖（`astro`、`typescript`、`three`、`tailwindcss`、`sass` 等）归入 `devDependencies`，经 `prod-deps` 裁剪后 `node_modules` 压缩层仅 **~27 MB**，完整镜像体积仅 **~141 MB**。
- **按变更频率拆层（日常增量推拉仅 ~1 MB）**：运行阶段按 `node_modules`（依赖层）→ `migrations`/`scripts`/`src/lib/server`（维护脚本层）→ `dist/`（构建产物层，压缩后约 **0.8–1 MB**）顺序复制。日常修改页面/组件/文案后，基础层与依赖层 100% 命中 `Layer already exists`，实测本地构建 + 推送仅需 **~25 秒**，服务器拉取只需几秒。
- **最小权限与健康检查**：以 `USER node`（UID `1000`）运行，`/app` 保持只读、仅 `/data` 可写，内置 `HEALTHCHECK` 与 `PUBLIC_SITE_URL` / `PUBLIC_SITE_NAME` / `PUBLIC_GA4_ID` / `PUBLIC_UMAMI_ID` 全部构建参数。

在线 Docker 支持三种构建方式：
- **模式 A（服务器直建）**：服务器有 Git 且内存 ≥ 2 GB，直接 `docker compose up -d --build`。
- **模式 B（本机 `buildx --load` + `docker push` 推腾讯云 TCR，国内服务器最推荐）**：在 Mac ARM 本机通过国内宽带直推腾讯云 TCR 个人版（`ccr.ccs.tencentyun.com`），彻底避开跨洋限流，日常增量仅 **~1 MB**，腾讯云服务器同厂满速拉取。
- **模式 C（GitHub Actions 云端构建推仓，仅推荐海外服务器配 GHCR）**：在原生 `ubuntu-latest (x86_64)` Runner 自动构建推仓，本地上传流量为 **0**（**国内腾讯云 TCR 个人版因跨洋限流不适用，详见下方踩坑说明**）。

#### ① 构建与推送

**模式 A：在 Ubuntu 服务器直接构建**

```bash
git clone https://github.com/indie-geeker/portfolio-site.git /opt/portfolio-site
cd /opt/portfolio-site

cat > deploy/.env <<'EOF'
APP_ORIGIN=https://example.com
PUBLIC_SITE_NAME=独立极客
HOST_PORT=4321

# 可选分析 ID（构建期生效，修改后需重新 build）
PUBLIC_GA4_ID=
PUBLIC_UMAMI_ID=

NOTIFY_WEBHOOK_URL=
RESEND_API_KEY=
NOTIFY_EMAIL_TO=
NOTIFY_EMAIL_FROM=
EOF
chmod 600 deploy/.env

docker compose --env-file deploy/.env -f deploy/compose.yaml build
```

**模式 B（国内服务器最推荐）：在 Mac ARM 本机跨架构构建并增量推送至腾讯云 TCR 个人版**

1. **首次开通腾讯云 TCR 个人版（免费，只需操作一次）**：
   - 登录 [腾讯云容器镜像服务控制台](https://console.cloud.tencent.com/tcr)（**不要点「新建企业版实例」付费购买页**，购买页中个人版呈灰色仅作对比）。
   - 在控制台左侧菜单进入 **「个人版」**（或将实例列表顶部地域切至 **「广州」**，TCR 个人版仅部署在广州地域，但全国任意地域服务器均可高速拉取）。
   - 在 **访问凭证** 中设置固定访问密码，记住**用户名**（通常为数字主账号 ID，如 `1000xxxxxxxx`）与密码。
   - 创建**命名空间**（如 `indiegeeker`）与私有镜像仓库 `portfolio-site`。

2. **Mac 本机登录仓库（只需执行一次，凭证会持久保存）**：

```bash
docker login ccr.ccs.tencentyun.com -u <你的TCR用户名>
```

3. **Mac 本机构建 `linux/amd64` 镜像并推送**（推荐 `--load` + 标准 `docker push`，可实时查看每层上传速度并避免 BuildKit 直推腾讯云 TCR 假死）：

```bash
# 在项目根目录执行（修改 PUBLIC_SITE_URL、命名空间为你的实际值）
# 首次推送约 141 MB（国内宽带几十秒）；后续改代码依赖层全部命中缓存，仅增量推送 ~1 MB（全程约 25 秒）
VERSION=$(date +%Y%m%d-%H%M)
REPO="ccr.ccs.tencentyun.com/indiegeeker/portfolio-site"

docker buildx build \
  --platform linux/amd64 \
  --provenance=false \
  --sbom=false \
  --build-arg PUBLIC_SITE_URL="https://indiegeeker.com" \
  --build-arg PUBLIC_SITE_NAME="indiegeeker" \
  --build-arg PUBLIC_GA4_ID="" \
  --build-arg PUBLIC_UMAMI_ID="" \
  -f deploy/Dockerfile \
  -t "${REPO}:${VERSION}" \
  -t "${REPO}:latest" \
  --load . \
&& docker push "${REPO}:${VERSION}" \
&& docker push "${REPO}:latest"
```

**模式 C（仅推荐海外服务器 + GHCR）：GitHub Actions 云端原生构建**

> [!WARNING]
> **实测避坑：为什么中国大陆服务器不推荐 GitHub Actions 直推腾讯云 TCR 个人版？**
> 1. **跨洋严重限流（核心瓶颈）**：GitHub Actions 默认运行在美国机房，实测推送至腾讯云广州 TCR 个人版（`ccr.ccs.tencentyun.com`）网络带宽仅约 **2 KB/s**；即使已将 `node_modules` 压缩层从 89 MB 瘦身至 27 MB，仍会卡在 `Waiting` 直至超时。
> 2. **BuildKit 直推假死与 OCI 兼容问题**：`docker/build-push-action` 默认 `push: true`（`docker-container` 驱动）在跨洋高并发推送时易发生半开连接假死（卡 50 分钟无进度无报错），且默认 `provenance: true` 与腾讯云 TCR 个人版不兼容。
> 3. **国内服务器拉 GHCR 卡 `0/11`**：若改推 `ghcr.io`，国内服务器拉取镜像层时会重定向到海外对象存储，同样容易卡死在 `0/11`。
>
> **正确解决方式**：
> - **中国大陆服务器**（如腾讯云国内机）：直接使用上方 **模式 B（Mac 本机国内宽带 `--load` + `docker push` 直推腾讯云 TCR）**，实测日常改代码构建+推送仅需 ~25 秒（增量上传 ~1 MB），服务器拉取秒级完成。
> - **海外服务器**（实测 `curl -I --max-time 5 https://ghcr.io/v2/` 可秒通返回 `401`）：将 [.github/workflows/docker-publish.yml](../.github/workflows/docker-publish.yml) 中的仓库地址改为 `ghcr.io/${{ github.repository }}` 并使用 `secrets.GITHUB_TOKEN` 登录即可满速自动构建。
> - 仓库内的 [.github/workflows/docker-publish.yml](../.github/workflows/docker-publish.yml) 已设为仅 `workflow_dispatch` 手动触发（并保留了 `timeout-minutes: 15`、`provenance: false`、`sbom: false` 与 `load: true` + `docker push` 防假死写法），避免每次 `git push` 误触发跨洋超时。

如需使用模式 C（例如切换至 GHCR 或其他海外高速仓库），先在 GitHub 仓库 `Settings` → `Secrets and variables` → `Actions` 配置：
- **`Variables`（Repository variables）**——注意 Name 填变量名、Value 只填值（**不要写成 `PUBLIC_SITE_URL=https://...`**），且不要误填到 `Secrets`：
  - `PUBLIC_SITE_URL`（**必填**）：正式访问源地址，如 `https://indiegeeker.com`（末尾不带 `/`）
  - `TCR_NAMESPACE`（如推 TCR 时必填）：命名空间名，如 `indiegeeker`
  - `PUBLIC_SITE_NAME` / `PUBLIC_GA4_ID` / `PUBLIC_UMAMI_ID`（可选）
- **`Secrets`（Repository secrets）**（如推私有仓库）：
  - `TCR_USERNAME` / `TCR_PASSWORD`

然后打开 GitHub 仓库 **Actions** 页面手动点 **Run workflow** 触发；推送完成后，服务器端的部署、更新与回滚步骤与 **模式 B** 完全一致。

#### ② 部署与初始化

**若使用模式 A**（使用仓库自带 `deploy/compose.yaml`）：

```bash
cd /opt/portfolio-site
docker compose --env-file deploy/.env -f deploy/compose.yaml up -d

# 首次初始化数据库与管理员（生产密码 ≥ 8 位）
docker compose --env-file deploy/.env -f deploy/compose.yaml exec site pnpm db:migrate
docker compose --env-file deploy/.env -f deploy/compose.yaml exec -it site pnpm admin:init

# 验证健康状态
curl -fsS http://127.0.0.1:4321/health?ready && echo ""
```

**若使用模式 B / 模式 C**（服务器无需代码仓库，使用纯镜像 `compose.yaml`）：

```bash
sudo mkdir -p /opt/portfolio-site /var/lib/portfolio-site /var/backups/portfolio-site
# 容器内进程以 USER node (1000:1000) 运行，宿主机挂载目录必须授权 1000:1000
sudo chown -R 1000:1000 /var/lib/portfolio-site /var/backups/portfolio-site
sudo chmod 700 /var/lib/portfolio-site /var/backups/portfolio-site
cd /opt/portfolio-site

cat > .env <<'EOF'
IMAGE_TAG=ccr.ccs.tencentyun.com/<你的命名空间>/portfolio-site:latest
APP_ORIGIN=https://example.com
HOST_PORT=4321
NOTIFY_WEBHOOK_URL=
RESEND_API_KEY=
NOTIFY_EMAIL_TO=
NOTIFY_EMAIL_FROM=
EOF
chmod 600 .env

cat > compose.yaml <<'EOF'
services:
  site:
    image: ${IMAGE_TAG:?Set IMAGE_TAG}
    container_name: portfolio-site
    environment:
      NODE_ENV: production
      HOST: 0.0.0.0
      PORT: 4321
      CONTENT_DATA_DIR: /data
      APP_ORIGIN: ${APP_ORIGIN:?Set APP_ORIGIN}
      PUBLIC_SITE_URL: ${APP_ORIGIN}
      NOTIFY_WEBHOOK_URL: ${NOTIFY_WEBHOOK_URL:-}
      RESEND_API_KEY: ${RESEND_API_KEY:-}
      NOTIFY_EMAIL_TO: ${NOTIFY_EMAIL_TO:-}
      NOTIFY_EMAIL_FROM: ${NOTIFY_EMAIL_FROM:-}
    ports:
      - "127.0.0.1:${HOST_PORT:-4321}:4321"
    volumes:
      - /var/lib/portfolio-site:/data
      - /var/backups/portfolio-site:/backups
    restart: unless-stopped
    healthcheck:
      test:
        [
          "CMD",
          "node",
          "-e",
          "fetch('http://127.0.0.1:4321/health?ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))",
        ]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 30s
EOF

# 首次登录一次腾讯云 TCR（后续凭证持久保存在 ~/.docker/config.json）
docker login ccr.ccs.tencentyun.com -u <你的TCR用户名>
docker compose pull
docker compose up -d
docker compose exec site pnpm db:migrate
docker compose exec -it site pnpm admin:init
curl -fsS http://127.0.0.1:4321/health?ready && echo ""
```

随后按 [第 5 节 Nginx 配置](#5-nginx-反向代理配置所有方式通用) 配置反代与 HTTPS。

#### ③ 备份与恢复

**热备份**（模式 B 已挂载 `/backups`，直接落盘到宿主机 `/var/backups/portfolio-site/`）：

```bash
# 模式 B（挂载了 /backups）：
docker compose exec site pnpm content:backup "/backups/$(date +%Y%m%d-%H%M%S)"

# 模式 A（未挂载 /backups 时，可先备份到 /tmp 再 docker cp 拷到宿主机并清理）：
TS=$(date +%Y%m%d-%H%M%S)
docker compose --env-file deploy/.env -f deploy/compose.yaml exec site pnpm content:backup "/tmp/backup-$TS"
sudo mkdir -p /var/backups/portfolio-site
docker cp "$(docker compose --env-file deploy/.env -f deploy/compose.yaml ps -q site):/tmp/backup-$TS" "/var/backups/portfolio-site/$TS"
docker compose --env-file deploy/.env -f deploy/compose.yaml exec site rm -rf "/tmp/backup-$TS"
```

**恢复备份**（以模式 B 宿主机挂载 `/var/lib/portfolio-site:/data` 为例）：

```bash
# 1. 停止容器并移走旧数据目录，重建空目录（保持 1000:1000 属主）
docker compose stop site
sudo mv /var/lib/portfolio-site "/var/lib/portfolio-site.old.$(date +%Y%m%d-%H%M%S)"
sudo mkdir -p /var/lib/portfolio-site
sudo chown 1000:1000 /var/lib/portfolio-site
sudo chmod 700 /var/lib/portfolio-site

# 2. 用临时容器执行校验与恢复
docker compose run --rm --no-deps site pnpm content:restore /backups/20261214-030000

# 3. 启动容器并验收
docker compose up -d
curl -fsS http://127.0.0.1:4321/health?ready && echo ""
```

> [!TIP]
> 若模式 A 使用 Docker 命名卷 `content`，恢复前可先 `docker compose ... down`，删除/重建空卷（或先备份卷内文件后清空 `/data`），再通过 `docker compose ... run --rm -v /var/backups/portfolio-site:/backups:ro site pnpm content:restore /backups/<时间>` 恢复并 `up -d`。

#### ④ 更新发版（改完网站后的日常标准流程）

- **模式 B（最常用：Mac 本机构建推送 → 腾讯云服务器一键更新）**：
  1. **Mac 本机**（先可选跑 `pnpm test:content`，再构建并增量推送，约 25 秒、仅传 ~1 MB）：
     ```bash
     VERSION=$(date +%Y%m%d-%H%M)
     REPO="ccr.ccs.tencentyun.com/indiegeeker/portfolio-site"

     docker buildx build \
       --platform linux/amd64 \
       --provenance=false --sbom=false \
       --build-arg PUBLIC_SITE_URL="https://indiegeeker.com" \
       --build-arg PUBLIC_SITE_NAME="indiegeeker" \
       -f deploy/Dockerfile \
       -t "${REPO}:${VERSION}" \
       -t "${REPO}:latest" \
       --load . \
     && docker push "${REPO}:${VERSION}" \
     && docker push "${REPO}:latest"
     ```
  2. **生产服务器**（`.env` 中 `IMAGE_TAG` 已固定指向 `:latest` 时，一行完成热备份 → 增量拉取 → 无损重建 → 迁移 → 验收）：
     ```bash
     cd /opt/portfolio-site \
       && docker compose exec site pnpm content:backup "/backups/pre-update-$(date +%Y%m%d-%H%M%S)" \
       && docker compose pull \
       && docker compose up -d \
       && docker compose exec site pnpm db:migrate \
       && curl -fsS http://127.0.0.1:4321/health?ready && echo ""
     ```
     > 若 `.env` 锁定了具体版本号，在 `docker compose pull` 前先执行 `sed -i "s|^IMAGE_TAG=.*|IMAGE_TAG=${REPO}:<新版本号>|" .env`。
- **模式 A（服务器源码直建）**：
  ```bash
  cd /opt/portfolio-site
  PREV_COMMIT=$(git rev-parse HEAD)
  # 先按步骤 ③ 备份，再更新：
  git pull --ff-only
  docker compose --env-file deploy/.env -f deploy/compose.yaml up -d --build
  docker compose --env-file deploy/.env -f deploy/compose.yaml exec site pnpm db:migrate
  curl -fsS http://127.0.0.1:4321/health?ready && echo ""
  ```

#### ⑤ 回滚

- **模式 A**：`git checkout <PREV_COMMIT>` → `docker compose --env-file deploy/.env -f deploy/compose.yaml up -d --build`（如涉及不可逆数据库变更，按步骤 ③ 恢复备份）。
- **模式 B / 模式 C**（秒级回滚）：
  ```bash
  cd /opt/portfolio-site
  sed -i 's|^IMAGE_TAG=.*|IMAGE_TAG=ccr.ccs.tencentyun.com/<你的命名空间>/portfolio-site:<旧版本号>|' .env
  docker compose pull
  docker compose up -d
  curl -fsS http://127.0.0.1:4321/health?ready && echo ""
  ```
  如新版本修改了数据库结构导致旧版不兼容，停服后按步骤 ③ 恢复 `pre-update-*` 备份再 `up -d`。

---

## 4. 路线二：离线构建部署（跨架构打包上传，如 Mac ARM → Ubuntu x86_64）

适用于**目标服务器无法访问外网（GitHub / npm / Docker Hub）**，或**开发机与服务器 CPU 架构不同**（例如本机为 Apple Silicon Mac ARM64，线上为 Ubuntu x86_64）的场景。

开始打包前，先在目标 Ubuntu 服务器确认架构与系统版本：

```bash
uname -m                   # x86_64 -> linux/amd64；aarch64 -> linux/arm64
cat /etc/os-release        # 确认 Ubuntu 22.04 还是 24.04
ldd --version | head -n 1  # 确认 glibc 版本
```

> [!TIP]
> **离线跨架构选型建议**：
> - 服务器已安装 Docker → 优先选 **[4.2 离线 Docker 镜像部署](#42-离线-docker-镜像构建部署mac-arm-导出--ubuntu-x86_64-导入)**（彻底隔离 Node 版本与 glibc 差异）；
> - 服务器是裸机 Ubuntu 或宝塔面板（不跑 Docker）→ 选 **[4.1 离线源码打包部署](#41-离线源码打包部署发布包--ubuntu-原生--宝塔面板)**。

---

### 4.1 离线源码打包部署（发布包 → Ubuntu 原生 / 宝塔面板）

为实现清晰的版本留存与秒级回滚，离线源码部署采用 **`releases/<版本>` + `current` 软链接** 目录结构：

```text
/opt/portfolio-site/                  # 宝塔对应 /www/wwwroot/portfolio-site/
├── releases/
│   ├── 20261214-0900/                # 旧版本（保留用于秒级回滚）
│   └── 20261215-1000/                # 新版本
├── current -> releases/20261215-1000 # 服务始终指向 current
└── .env                              # 宝塔将 .env 放外层，切换版本不丢失（Ubuntu 放 /etc/portfolio-site.env）
```

#### ① 跨架构构建与打包

> [!NOTE]
> **为什么离线源码包必须包含 `migrations/`、`scripts/`、`src/lib/server/` 与完整 `node_modules`？**
> 因为 `pnpm db:migrate`、`pnpm admin:init`、`pnpm content:backup`、`pnpm content:restore` 均通过 `tsx scripts/admin.ts` 执行，脚本直接引用 `src/lib/server/*` 和 `migrations/*.sql`，且 `tsx` 在 `devDependencies` 中（因此打包时不要使用 `--prod` 裁剪 `tsx`）。

**打包方式 1：在 Mac ARM 本机用 Docker 模拟 `linux/amd64` 打包（不污染本机 `node_modules`）**

前提：Mac 已安装 Docker Desktop / OrbStack / Colima（默认支持 Rosetta/QEMU 运行 `linux/amd64`）。在项目根目录执行：

```bash
VERSION=$(date +%Y%m%d-%H%M)
echo "本次构建版本号: $VERSION"
(
  set -euo pipefail

  # 1. 确认本机 Docker / OrbStack 已启动
  docker info >/dev/null
  mkdir -p release

  # 2. 跨架构打包（任一步失败会立即中止子 Shell，不会关闭当前终端，也不会生成空压缩包）
  docker run --rm --platform linux/amd64 \
    -v "$PWD:/src:ro" \
    -v "$PWD/release:/out" \
    -e VERSION="$VERSION" \
    -e PUBLIC_SITE_URL="https://example.com" \
    -e PUBLIC_SITE_NAME="独立极客" \
    -e PUBLIC_GA4_ID="" \
    -e PUBLIC_UMAMI_ID="" \
    node:24-bookworm-slim \
    bash -euo pipefail -c '
      apt-get update && apt-get install -y --no-install-recommends python3 make g++ ca-certificates && rm -rf /var/lib/apt/lists/*
      npm install -g pnpm@12.9.1
      mkdir -p /work
      tar -C /src \
        --exclude=node_modules \
        --exclude=dist \
        --exclude=.git \
        --exclude=.astro \
        --exclude=.content-data \
        --exclude=.env \
        --exclude=.env.local \
        --exclude=.env.production \
        --exclude=.env.development \
        --exclude=.env.test \
        --exclude=release \
        -cf - . | tar -C /work -xf -
      cd /work
      pnpm install --frozen-lockfile
      pnpm build
      tar -czf "/out/portfolio-site-linux-amd64-${VERSION}.tar.gz" \
        dist \
        migrations \
        scripts \
        src/lib/server \
        package.json \
        pnpm-lock.yaml \
        pnpm-workspace.yaml \
        tsconfig.json \
        .env.example \
        node_modules
    '

  # 3. 进入 release/ 目录生成校验文件（避免写入 release/ 前缀导致服务器 sha256sum -c 找不到文件）
  (cd release && shasum -a 256 "portfolio-site-linux-amd64-${VERSION}.tar.gz" > "portfolio-site-linux-amd64-${VERSION}.tar.gz.sha256")
  ls -lh "release/portfolio-site-linux-amd64-${VERSION}.tar.gz"*
)
```

> [!WARNING]
> **Ubuntu 22.04 的 glibc 兼容性提醒**：
> `node:24-bookworm-slim`（Debian 12）为 glibc 2.36，与 Ubuntu 24.04（glibc 2.39）完全兼容；Ubuntu 22.04 为 glibc 2.35，若打包时原生模块未命中预编译包而走了本机源码编译，可能在 Ubuntu 22.04 报 `GLIBC_2.36 not found`。若目标是 Ubuntu 22.04，建议改用下方 **GitHub Actions `ubuntu-22.04` 打包**，或将上面基础镜像换为 `ubuntu:22.04`（容器内通过 NodeSource 装 Node 24），或直接采用 **4.2 离线 Docker 镜像部署**。

**打包方式 2：使用 GitHub Actions（CI）在原生 `x86_64` 环境自动打包（速度更快）**

创建 `.github/workflows/release-package.yml`：

```yaml
name: Build Offline Release Package (linux/amd64)

on:
  workflow_dispatch:
    inputs:
      site_url:
        description: "生产站点地址（PUBLIC_SITE_URL，如 https://example.com）"
        required: true
      site_name:
        description: "站点名称（PUBLIC_SITE_NAME）"
        required: false
        default: "独立极客"
      target_os:
        description: "目标 Ubuntu 版本"
        type: choice
        default: "ubuntu-24.04"
        options:
          - ubuntu-24.04
          - ubuntu-22.04

jobs:
  pack:
    runs-on: ${{ inputs.target_os }}
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 12.9.1
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - name: Build
        env:
          PUBLIC_SITE_URL: ${{ inputs.site_url }}
          PUBLIC_SITE_NAME: ${{ inputs.site_name }}
          PUBLIC_GA4_ID: ${{ vars.PUBLIC_GA4_ID }}
          PUBLIC_UMAMI_ID: ${{ vars.PUBLIC_UMAMI_ID }}
        run: pnpm build
      - name: Pack tarball & sha256
        run: |
          VERSION=$(date +%Y%m%d-%H%M)
          FILE="portfolio-site-linux-amd64-${VERSION}.tar.gz"
          tar -czf "$FILE" \
            dist migrations scripts src/lib/server \
            package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json .env.example node_modules
          sha256sum "$FILE" > "${FILE}.sha256"
          echo "ARTIFACT=$FILE" >> "$GITHUB_ENV"
      - uses: actions/upload-artifact@v4
        with:
          name: portfolio-site-linux-amd64
          path: |
            ${{ env.ARTIFACT }}
            ${{ env.ARTIFACT }}.sha256
```

#### ② 上传到服务器并校验

```bash
# 1. 在 Mac 本机执行（使用步骤 ① 生成的实际 VERSION；如新开终端，先 ls release/ 查看实际版本号并赋值）
# VERSION="20261214-2056"
scp "release/portfolio-site-linux-amd64-${VERSION}.tar.gz" \
    "release/portfolio-site-linux-amd64-${VERSION}.tar.gz.sha256" \
    user@your-server:/tmp/

# 2. 登录服务器，确认已上传的实际文件名并校验完整性（必须输出 OK）
cd /tmp
ls -lh portfolio-site-linux-amd64-*
VERSION="<替换为 ls 看到的实际版本号>"
sha256sum -c "portfolio-site-linux-amd64-${VERSION}.tar.gz.sha256"
```

#### ③ 首次部署（Ubuntu 原生 / 宝塔面板）

> 目标服务器需已安装 Node.js 24（`>= 22.12.0`）和 `pnpm@12.9.1`（或提前离线安装），不需要联网拉代码和依赖。

**A. Ubuntu 原生（Systemd）**：

```bash
VERSION="20261214-0900"

# 1. 创建用户与目录结构
sudo useradd --system --create-home --shell /bin/bash portfolio 2>/dev/null || true
sudo mkdir -p "/opt/portfolio-site/releases/${VERSION}" /var/lib/portfolio-site /var/backups/portfolio-site
sudo chown -R portfolio:portfolio /opt/portfolio-site /var/lib/portfolio-site /var/backups/portfolio-site
sudo chmod 700 /var/lib/portfolio-site /var/backups/portfolio-site

# 2. 解压发布包并建立 current 软链
sudo -u portfolio tar -xzf "/tmp/portfolio-site-linux-amd64-${VERSION}.tar.gz" -C "/opt/portfolio-site/releases/${VERSION}"
sudo -u portfolio ln -sfn "/opt/portfolio-site/releases/${VERSION}" /opt/portfolio-site/current

# 3. 准备 /etc/portfolio-site.env（内容同 3.1 步骤 ①）
# ...

# 4. 执行数据库迁移与管理员初始化
sudo -u portfolio bash -lc '
  cd /opt/portfolio-site/current
  set -a && source /etc/portfolio-site.env && set +a
  pnpm db:migrate
  pnpm admin:init
'

# 5. 创建 Systemd 服务（指向 /opt/portfolio-site/current）
sudo tee /etc/systemd/system/portfolio-site.service > /dev/null <<'EOF'
[Unit]
Description=Portfolio Site (Astro SSR)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=portfolio
Group=portfolio
WorkingDirectory=/opt/portfolio-site/current
EnvironmentFile=/etc/portfolio-site.env
ExecStart=/usr/bin/node /opt/portfolio-site/current/dist/server/entry.mjs
Restart=on-failure
RestartSec=5
TimeoutStopSec=15
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/var/lib/portfolio-site

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now portfolio-site
curl -fsS http://127.0.0.1:4321/health?ready && echo ""
```

**B. 宝塔面板（BT Panel）**：

```bash
VERSION="20261214-0900"

# 1. 创建目录与统一 www 权限
mkdir -p "/www/wwwroot/portfolio-site/releases/${VERSION}" /www/wwwroot/portfolio-site-data /www/backup/portfolio-site
chown -R www:www /www/wwwroot/portfolio-site /www/wwwroot/portfolio-site-data /www/backup/portfolio-site
chmod 700 /www/wwwroot/portfolio-site-data /www/backup/portfolio-site

# 2. 解压并建立 current 软链
sudo -u www tar -xzf "/tmp/portfolio-site-linux-amd64-${VERSION}.tar.gz" -C "/www/wwwroot/portfolio-site/releases/${VERSION}"
sudo -u www ln -sfn "/www/wwwroot/portfolio-site/releases/${VERSION}" /www/wwwroot/portfolio-site/current

# 3. 将 .env 放在外层 /www/wwwroot/portfolio-site/.env（不随版本切换覆盖，内容同 3.2）
chmod 600 /www/wwwroot/portfolio-site/.env
chown www:www /www/wwwroot/portfolio-site/.env

# 4. 执行迁移与初始化管理员
sudo -u www bash -lc '
  cd /www/wwwroot/portfolio-site/current
  set -a && source /www/wwwroot/portfolio-site/.env && set +a
  pnpm db:migrate
  pnpm admin:init
'
```

在宝塔面板 **网站 → Node 项目 → 添加 Node 项目**：
- **项目目录**：`/www/wwwroot/portfolio-site/current`
- **启动选项（自定义命令）**：`node --env-file=/www/wwwroot/portfolio-site/.env dist/server/entry.mjs`
- **端口**：`4321`、**运行用户**：`www`、**Node 版本**：`v24.x.x`、开启开机自启。

随后按 [第 5 节 Nginx 配置](#5-nginx-反向代理配置所有方式通用) 配置域名与 HTTPS。

#### ④ 备份与恢复

```bash
# 在线热备份（以下为 Ubuntu 原生；宝塔将用户改为 www、目录改为 /www/wwwroot/portfolio-site/current、环境文件改为 ../.env、备份目录改为 /www/backup/portfolio-site）
sudo -u portfolio bash -lc '
  cd /opt/portfolio-site/current
  set -a && source /etc/portfolio-site.env && set +a
  pnpm content:backup "/var/backups/portfolio-site/$(date +%Y%m%d-%H%M%S)"
'
```

定时备份（Ubuntu `sudo crontab -e`，或将相同命令填入宝塔“计划任务”）：

```cron
0 3 * * * sudo -u portfolio bash -lc 'cd /opt/portfolio-site/current && set -a && source /etc/portfolio-site.env && set +a && pnpm content:backup "/var/backups/portfolio-site/$(date +\%Y\%m\%d-\%H\%M\%S)"' && find /var/backups/portfolio-site -mindepth 1 -maxdepth 1 -type d -mtime +14 -exec rm -rf {} +
```

**恢复备份**（`CONTENT_DATA_DIR` 必须为空目录）：

```bash
# 1. 停止服务（宝塔在面板“Node 项目”点击停止）并移走旧数据目录、新建空目录
sudo systemctl stop portfolio-site
sudo mv /var/lib/portfolio-site "/var/lib/portfolio-site.old.$(date +%Y%m%d-%H%M%S)"
sudo mkdir -p /var/lib/portfolio-site
sudo chown portfolio:portfolio /var/lib/portfolio-site
sudo chmod 700 /var/lib/portfolio-site

# 2. 在 current 目录执行恢复并校验
sudo -u portfolio bash -lc '
  cd /opt/portfolio-site/current
  set -a && source /etc/portfolio-site.env && set +a
  pnpm content:restore /var/backups/portfolio-site/20261214-030000
'

# 3. 启动服务并验收（宝塔在面板点击启动）
sudo systemctl start portfolio-site
curl -fsS http://127.0.0.1:4321/health?ready && echo ""
```

#### ⑤ 更新发版（零残留、原子切换）

1. 在 Mac / CI 按步骤 ①② 打包并上传新版本（如 `20261215-1000`）到 `/tmp/` 并校验 `sha256sum`。
2. 在服务器执行（以下为 Ubuntu 原生命令；宝塔将用户替换为 `www`、目录替换为 `/www/wwwroot/portfolio-site`、环境文件替换为 `/www/wwwroot/portfolio-site/.env`、备份目录替换为 `/www/backup/portfolio-site`，最后一步在宝塔面板重启 Node 项目）：

```bash
NEW_VER="20261215-1000"

# 1. 发版前记录当前版本并热备份
readlink /opt/portfolio-site/current
sudo -u portfolio bash -lc '
  cd /opt/portfolio-site/current
  set -a && source /etc/portfolio-site.env && set +a
  pnpm content:backup "/var/backups/portfolio-site/pre-update-$1"
' _ "$NEW_VER"

# 2. 解压新版本到独立目录
sudo -u portfolio mkdir -p "/opt/portfolio-site/releases/${NEW_VER}"
sudo -u portfolio tar -xzf "/tmp/portfolio-site-linux-amd64-${NEW_VER}.tar.gz" -C "/opt/portfolio-site/releases/${NEW_VER}"

# 3. 原子切换 current 软链接并执行新迁移
sudo -u portfolio ln -sfn "/opt/portfolio-site/releases/${NEW_VER}" /opt/portfolio-site/current
sudo -u portfolio bash -lc '
  cd /opt/portfolio-site/current
  set -a && source /etc/portfolio-site.env && set +a
  pnpm db:migrate
'

# 4. 重启服务并验收
sudo systemctl restart portfolio-site
curl -fsS http://127.0.0.1:4321/health?ready && echo ""

# 5. （可选）只保留最近 5 个历史版本，清理更早版本释放磁盘
ls -1dt /opt/portfolio-site/releases/* | tail -n +6 | xargs -r sudo rm -rf
```

#### ⑥ 回滚（秒级切回旧版本）

```bash
# 查看当前保留的历史版本目录
ls -1 /opt/portfolio-site/releases

# 1. 切回上一个稳定版本软链（宝塔替换为 /www/wwwroot/portfolio-site 与 www 用户）
OLD_VER="20261214-0900"
sudo -u portfolio ln -sfn "/opt/portfolio-site/releases/${OLD_VER}" /opt/portfolio-site/current

# 2. 重启服务并验收（宝塔在面板点击重启）
sudo systemctl restart portfolio-site
curl -fsS http://127.0.0.1:4321/health?ready && echo ""
```

> 若新版本包含不可逆的数据库表结构变更，先停止服务，按步骤 ④ 恢复 `pre-update-*` 备份，再切换软链并启动服务。

---

### 4.2 离线 Docker 镜像构建部署（Mac ARM 导出 → Ubuntu x86_64 导入）

这是 **Apple Silicon Mac 开发、Ubuntu x86_64 无外网部署** 最推荐的方案：Node 版本、原生依赖与系统库全部封装在镜像内，服务器只需装有 Docker 即可运行，**无需源码、无需 Node/pnpm、无需外网**。

#### ① 跨架构构建并导出镜像（Mac ARM 本机）

> [!IMPORTANT]
> 执行前请先确保 **OrbStack / Docker Desktop** 已启动（运行 `docker info` 无报错）。命令前加了 `set -euo pipefail`，任一步骤失败会立刻中止，防止 `docker save | gzip` 生成 20 字节空文件。

```bash
VERSION=$(date +%Y%m%d-%H%M)
echo "本次构建版本号: $VERSION"
(
  set -euo pipefail

  # 1. 确认 Docker / OrbStack 服务已启动
  docker info >/dev/null
  mkdir -p release

  # 2. 指定 --platform linux/amd64 跨架构构建并加载到本地 Docker，注意修改 PUBLIC_SITE_URL
  docker buildx build \
    --platform linux/amd64 \
    --build-arg PUBLIC_SITE_URL="https://indiegeeker.com" \
    --build-arg PUBLIC_SITE_NAME="indiegeeker" \
    -f deploy/Dockerfile \
    -t "portfolio-site:${VERSION}" \
    -t portfolio-site:latest \
    --load .

  # 3. 务必核对目标架构（输出必须为 linux/amd64）
  docker inspect "portfolio-site:${VERSION}" --format '{{.Os}}/{{.Architecture}}'

  # 4. 导出为压缩镜像包，并进入 release/ 目录生成不含路径前缀的 SHA-256 校验文件
  FILE="portfolio-site-image-amd64-${VERSION}.tar.gz"
  docker save "portfolio-site:${VERSION}" | gzip > "release/${FILE}"
  (cd release && shasum -a 256 "${FILE}" > "${FILE}.sha256")

  # 5. 检查文件大小（瘦身后完整镜像压缩包约为 135MB–155MB；若只有 20B 说明构建/导出失败）
  ls -lh "release/${FILE}" "release/${FILE}.sha256"
)
```

> [!TIP]
> **减少日常上传体积**：`docker save | gzip` 离线导出无法利用镜像层增量缓存，每次更新都会上传完整的 ~140 MB。如果你的服务器可以访问腾讯云 TCR 个人版，强烈建议改用 **[3.3 模式 B（本机增量直推 TCR）](#33-在线-docker-构建部署服务器构建--镜像仓库拉取)**，日常更新只需增量推送/拉取约 **~1 MB** 的 `dist/` 层。

> [!TIP]
> 若使用自定义 `docker-container` builder 不想经过 `--load`，也可直接一步导出 tar 再压缩：
> ```bash
> docker buildx build \
>   --platform linux/amd64 \
>   --build-arg PUBLIC_SITE_URL="https://example.com" \
>   --build-arg PUBLIC_SITE_NAME="独立极客" \
>   -f deploy/Dockerfile \
>   -t "portfolio-site:${VERSION}" \
>   --output "type=docker,dest=release/portfolio-site-image-amd64-${VERSION}.tar" .
> gzip -f "release/portfolio-site-image-amd64-${VERSION}.tar"
> (cd release && shasum -a 256 "portfolio-site-image-amd64-${VERSION}.tar.gz" > "portfolio-site-image-amd64-${VERSION}.tar.gz.sha256")
> ```

#### ② 上传并离线导入到 Ubuntu x86_64

```bash
# 1. Mac 本机上传镜像包与校验文件（使用步骤 ① 的实际 VERSION；若新开终端，先 ls release/ 查看并赋值）
# VERSION="20261214-2056"
scp "release/portfolio-site-image-amd64-${VERSION}.tar.gz" \
    "release/portfolio-site-image-amd64-${VERSION}.tar.gz.sha256" \
    user@your-server:/tmp/

# 2. 登录服务器，先查看 /tmp 下的实际文件名再校验并导入镜像
cd /tmp
ls -lh portfolio-site-image-amd64-*
VERSION="<替换为 ls 看到的实际版本号>"
sha256sum -c "portfolio-site-image-amd64-${VERSION}.tar.gz.sha256"
gunzip -c "portfolio-site-image-amd64-${VERSION}.tar.gz" | docker load

# 3. 确认镜像与架构（输出必须为 linux/amd64）
docker images portfolio-site
docker inspect "portfolio-site:${VERSION}" --format '{{.Os}}/{{.Architecture}}'
```

#### ③ 首次离线部署与初始化

##### 1）创建部署目录与持久化目录

```bash
# /opt/portfolio-site         存放 .env 与 compose.yaml（也可换为任意目录，如 /www/wwwroot/portfolio-site-docker）
# /var/lib/portfolio-site     持久化 SQLite 数据库与上传附件（挂载到容器 /data）
# /var/backups/portfolio-site 存放热备份文件（挂载到容器 /backups）
sudo mkdir -p /opt/portfolio-site /var/lib/portfolio-site /var/backups/portfolio-site

# 容器内进程以 USER node（UID 1000、GID 1000）运行，数据目录与备份目录必须授权给 1000:1000
sudo chown -R 1000:1000 /var/lib/portfolio-site /var/backups/portfolio-site
sudo chmod 700 /var/lib/portfolio-site /var/backups/portfolio-site
cd /opt/portfolio-site
```

##### 2）填写 `.env`（只需修改标注“必填”的两项）

先查看刚才 `docker load` 导入后的镜像名和 TAG：

```bash
docker images portfolio-site
```

假设输出中 `REPOSITORY` 为 `portfolio-site`、`TAG` 为 `20261214-2150`，则在 `/opt/portfolio-site/.env` 中写入：

```bash
cat > /opt/portfolio-site/.env <<'EOF'
# ==================== 必填项 ====================
# 1. 刚才导入的本地镜像名称与标签（格式 REPOSITORY:TAG，与 docker images 输出一致）
IMAGE_TAG=portfolio-site:20261214-2150

# 2. 站点正式访问的 HTTPS 源地址：
#    - 必须与打包镜像时 --build-arg PUBLIC_SITE_URL 填写的域名完全一致
#    - 必须为 https://，且末尾【不能】带斜杠 /（正确：https://example.com；错误：https://example.com/）
APP_ORIGIN=https://example.com

# ==================== 可选项 ====================
# 3. 宿主机监听端口（默认 4321；若 4321 被占用可改如 4322，同时修改 Nginx proxy_pass 端口）
HOST_PORT=4321

# 4. 新合作咨询通知（不需要通知时全部保持留空即可，不影响网站与后台运行）
#    Webhook 支持飞书 / 企业微信 / 钉钉 / Slack / Discord / 通用 JSON，多个用英文逗号分隔
NOTIFY_WEBHOOK_URL=
#    Resend 邮件通知（RESEND_API_KEY 与 NOTIFY_EMAIL_TO 同时填写才生效）
RESEND_API_KEY=
NOTIFY_EMAIL_TO=
#    可选发件人（须为 Resend 已验证域名），留空默认 Portfolio <onboarding@resend.dev>
NOTIFY_EMAIL_FROM=
EOF
chmod 600 /opt/portfolio-site/.env
```

**`.env` 填写核对表**：

| 字段 | 是否必填 | 怎么填 | 常见错误 |
| --- | --- | --- | --- |
| `IMAGE_TAG` | **必填** | 填 `docker images` 看到的 `镜像名:版本号`，如 `portfolio-site:20261214-2150` | 照抄文档里的示例日期导致找不到本地镜像、触发联网拉取报错 |
| `APP_ORIGIN` | **必填** | 填 `https://你的域名`（不含末尾 `/`），与打包时 `PUBLIC_SITE_URL` 一致 | 末尾多写了 `/`、写成 `http://`、或与打包域名不一致（如一个带 `www.` 一个不带） |
| `HOST_PORT` | 可选 | 默认 `4321` | 改了端口后忘记同步改 Nginx 的 `proxy_pass` |
| `NOTIFY_*` / `RESEND_*` | 可选 | 不需要咨询推送就全部留空 | — |

> [!NOTE]
> **为什么 `.env` 里不需要写 `PUBLIC_SITE_URL`、`PUBLIC_SITE_NAME`、`PUBLIC_GA4_ID`？**
> - `PUBLIC_SITE_URL` 已在下方 `compose.yaml` 中自动复用 `${APP_ORIGIN}`，无需重复填；
> - `PUBLIC_SITE_NAME` 无需在此配置，登录 `/admin` 后台的“站点设置”可直接修改网站名称；
> - `PUBLIC_GA4_ID` / `PUBLIC_UMAMI_ID` 属于构建期变量，写在运行期 `.env` 里不会生效。

##### 3）创建 `compose.yaml`（直接原样复制，无需修改）

`compose.yaml` 自动读取同目录 `.env` 中的变量，且**不含 `build:` 字段**，离线环境可直接用本地镜像启动：

```bash
cat > /opt/portfolio-site/compose.yaml <<'EOF'
services:
  site:
    # 读取 .env 中的 IMAGE_TAG，离线直接使用已 docker load 导入的镜像
    image: ${IMAGE_TAG:?请在 .env 中设置 IMAGE_TAG}
    container_name: portfolio-site
    environment:
      NODE_ENV: production
      HOST: 0.0.0.0
      PORT: 4321
      CONTENT_DATA_DIR: /data
      APP_ORIGIN: ${APP_ORIGIN:?请在 .env 中设置 APP_ORIGIN}
      # 自动与 APP_ORIGIN 保持一致，满足服务端同源校验
      PUBLIC_SITE_URL: ${APP_ORIGIN}
      NOTIFY_WEBHOOK_URL: ${NOTIFY_WEBHOOK_URL:-}
      RESEND_API_KEY: ${RESEND_API_KEY:-}
      NOTIFY_EMAIL_TO: ${NOTIFY_EMAIL_TO:-}
      NOTIFY_EMAIL_FROM: ${NOTIFY_EMAIL_FROM:-}
    ports:
      # 仅绑定宿主机 127.0.0.1，禁止公网绕过 Nginx 直接访问容器端口
      - "127.0.0.1:${HOST_PORT:-4321}:4321"
    volumes:
      # 冒号左边为宿主机目录（可按需修改，但必须 chown -R 1000:1000），冒号右边固定不要改
      - /var/lib/portfolio-site:/data
      - /var/backups/portfolio-site:/backups
    restart: unless-stopped
    healthcheck:
      test:
        [
          "CMD",
          "node",
          "-e",
          "fetch('http://127.0.0.1:4321/health?ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))",
        ]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 30s
EOF
```

**`compose.yaml` 关键配置说明**（通常保持默认即可，以下情况才需要调整）：

| 配置项 | 默认值 | 说明与何时需要修改 |
| --- | --- | --- |
| `image` | `${IMAGE_TAG}` | 自动读取 `.env`，平时发版/回滚只改 `.env`，不用改 `compose.yaml` |
| `ports` | `127.0.0.1:${HOST_PORT:-4321}:4321` | 宿主机端口由 `.env` 的 `HOST_PORT` 控制；容器内部固定 `4321` 不要改 |
| `volumes`（数据目录） | `/var/lib/portfolio-site:/data` | 冒号左边的宿主机目录可改成自定义路径（如 `/www/wwwroot/portfolio-site-data`），但新路径必须提前执行 `chown -R 1000:1000`；冒号右边 `/data` 不要改 |
| `volumes`（备份目录） | `/var/backups/portfolio-site:/backups` | 用于步骤 ④ 执行热备份时直接落盘到宿主机，同样需 `chown -R 1000:1000` |
| `restart` | `unless-stopped` | 服务器重启或进程异常退出时自动拉起 |

> [!TIP]
> **同机部署多个容器时，容器内部 `4321` 会冲突吗？**
> **不会。** 每个 Docker 容器拥有独立的网络命名空间，多个容器内部同时监听 `4321` 互相隔离、互不干扰。同一台宿主机部署多个容器时，只需把以下三项各自错开：
> 1. **宿主机映射端口**（`.env` 的 `HOST_PORT`）：例如站点 A 用 `4321`，站点 B 用 `4322`（`127.0.0.1:4322:4321`），并让各自 Nginx 的 `proxy_pass` 指向对应端口；
> 2. **容器名**（`compose.yaml` 的 `container_name`）：例如 `portfolio-site-a`、`portfolio-site-b`；
> 3. **宿主机数据与备份目录**（`volumes` 冒号左边）：例如 `/var/lib/portfolio-site-a`、`/var/lib/portfolio-site-b`（均需 `chown -R 1000:1000`）。

##### 4）启动容器、初始化数据库与管理员并验收

```bash
cd /opt/portfolio-site

# 1. 后台启动容器
docker compose up -d

# 2. 初始化 SQLite 数据库表结构（预期输出：数据库已就绪）
docker compose exec site pnpm db:migrate

# 3. 交互式创建管理员账号（生产环境密码至少 8 位）
docker compose exec -it site pnpm admin:init

# 4. 健康检查（若改了 HOST_PORT，把 4321 换成你的端口；预期返回 {"ok":true}）
curl -fsS http://127.0.0.1:4321/health?ready && echo ""
```

如启动异常，执行 `docker compose logs -f site` 查看容器报错日志。

> [!TIP]
> 如离线服务器未安装 `docker compose` 插件，可用单条 `docker run` 等价启动（把 `<你的域名>` 和 `<你的实际TAG>` 替换后再执行）：
> ```bash
> docker run -d --name portfolio-site --restart unless-stopped \
>   -p 127.0.0.1:4321:4321 \
>   -v /var/lib/portfolio-site:/data \
>   -v /var/backups/portfolio-site:/backups \
>   -e NODE_ENV=production -e HOST=0.0.0.0 -e PORT=4321 -e CONTENT_DATA_DIR=/data \
>   -e APP_ORIGIN="https://<你的域名>" -e PUBLIC_SITE_URL="https://<你的域名>" \
>   portfolio-site:<你的实际TAG>
> ```
> 随后使用 `docker exec portfolio-site pnpm db:migrate` 与 `docker exec -it portfolio-site pnpm admin:init` 完成初始化。

随后按 [第 5 节 Nginx 配置](#5-nginx-反向代理配置所有方式通用) 配置反代与 HTTPS。

#### ④ 备份与恢复

```bash
# 在线热备份（直接输出到宿主机 /var/backups/portfolio-site/<时间戳>）
cd /opt/portfolio-site
docker compose exec site pnpm content:backup "/backups/$(date +%Y%m%d-%H%M%S)"
```

定时备份（`sudo crontab -e`，每天凌晨 3 点备份并保留 14 天）：

```cron
0 3 * * * cd /opt/portfolio-site && docker compose exec -T site pnpm content:backup "/backups/$(date +\%Y\%m\%d-\%H\%M\%S)" && find /var/backups/portfolio-site -mindepth 1 -maxdepth 1 -type d -mtime +14 -exec rm -rf {} +
```

**恢复备份**：

```bash
cd /opt/portfolio-site

# 1. 停止容器并移走旧数据目录，重建空目录（保持 1000:1000）
docker compose stop site
sudo mv /var/lib/portfolio-site "/var/lib/portfolio-site.old.$(date +%Y%m%d-%H%M%S)"
sudo mkdir -p /var/lib/portfolio-site
sudo chown 1000:1000 /var/lib/portfolio-site
sudo chmod 700 /var/lib/portfolio-site

# 2. 一次性容器执行恢复并校验
docker compose run --rm --no-deps site pnpm content:restore /backups/20261214-030000

# 3. 启动容器并验收
docker compose up -d
curl -fsS http://127.0.0.1:4321/health?ready && echo ""
```

#### ⑤ 更新发版

1. 在 Mac ARM 按步骤 ①② 构建、导出并上传新版本（如 `20261215-1000`）到服务器 `/tmp/`，校验并 `docker load` 导入。
2. 在 Ubuntu 服务器执行：

```bash
cd /opt/portfolio-site
NEW_VER="20261215-1000"

# 1. 记录当前版本并先热备份
grep '^IMAGE_TAG=' .env
docker compose exec site pnpm content:backup "/backups/pre-update-${NEW_VER}"

# 2. 更新 .env 中的镜像版本并重建容器
sed -i "s|^IMAGE_TAG=.*|IMAGE_TAG=portfolio-site:${NEW_VER}|" .env
docker compose up -d

# 3. 执行新迁移并验收
docker compose exec site pnpm db:migrate
curl -fsS http://127.0.0.1:4321/health?ready && echo ""
```

> 建议保留最近 2–3 个版本的本地镜像以便随时回滚，确认稳定后再用 `docker rmi portfolio-site:<更旧版本>` 清理空间。

#### ⑥ 回滚（秒级切换）

```bash
cd /opt/portfolio-site

# 查看本机保留的镜像版本
docker images portfolio-site

# 1. 将 .env 改回上一个稳定版本 tag 并重新拉起
OLD_VER="20261214-0900"
sed -i "s|^IMAGE_TAG=.*|IMAGE_TAG=portfolio-site:${OLD_VER}|" .env
docker compose up -d

# 2. 验证健康状态
curl -fsS http://127.0.0.1:4321/health?ready && echo ""
```

如新版本包含不可逆的数据库变更，先 `docker compose stop site`，按步骤 ④ 恢复 `pre-update-*` 备份，再修改 `IMAGE_TAG` 并 `docker compose up -d`。

---

## 5. Nginx 反向代理配置（所有方式通用）

仓库提供精简反代参考片段：[deploy/nginx.example.conf](./nginx.example.conf)。无论采用在线还是离线、源码还是 Docker 部署，Node 服务统一监听 `127.0.0.1:4321`，对外由 Nginx 承接 HTTPS。

### 5.1 Ubuntu 独立 Nginx 完整配置

创建 `/etc/nginx/sites-available/portfolio-site.conf`（替换 `example.com` 和证书路径）：

```nginx
# HTTP 自动跳转到 HTTPS
server {
    listen 80;
    listen [::]:80;
    server_name example.com;

    return 301 https://$host$request_uri;
}

# HTTPS 主站点
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name example.com;

    # SSL 证书（使用 certbot --nginx -d example.com 可自动签发并写入）
    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache   shared:SSL:10m;
    ssl_session_timeout 10m;

    # 可选安全头（确认长期全站 HTTPS 后启用 HSTS）
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;

    # 与服务端单次上传上限（50 MB）保持一致
    client_max_body_size 50m;

    # Gzip 压缩
    gzip on;
    gzip_min_length 1024;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/rss+xml image/svg+xml;

    # 带哈希的构建静态资源可长期缓存
    location /_astro/ {
        proxy_pass http://127.0.0.1:4321;
        proxy_http_version 1.1;
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-Proto $scheme;
        expires 7d;
        add_header Cache-Control "public, max-age=604800, immutable";
    }

    # 主应用反代（动态页面、/admin、/api、/media、/og 均由 Node 鉴权和响应）
    location / {
        proxy_pass http://127.0.0.1:4321;
        proxy_http_version 1.1;
        # 保留原始 Host（含非默认端口），供 Astro security.allowedDomains 与 CSRF 校验
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Real-IP $remote_addr;
        # 可选：如 Nginx 已配置 GeoIP2 模块，可透传国家代码实现中国区默认中文路由
        # （若前置了 Cloudflare，CF-IPCountry 会自动透传）
        # proxy_set_header X-Country-Code $geoip2_data_country_code;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
        proxy_cache off;
    }

    access_log /var/log/nginx/portfolio-site.access.log;
    error_log  /var/log/nginx/portfolio-site.error.log;
}
```

启用配置、签发证书并重载：

```bash
sudo ln -sf /etc/nginx/sites-available/portfolio-site.conf /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d example.com
```

### 5.2 宝塔面板站点配置（绑定域名、申请 SSL 与 Nginx 反代）

> [!TIP]
> **操作顺序建议**：**先绑定域名并申请 SSL 证书，再修改 Nginx 反向代理规则**。如果先配全站反代再走文件验证，验证请求容易被转发到 Node 导致签发失败。

#### 1）添加与绑定域名（解决“SSL 页面没有显示域名”）

宝塔的 SSL 申请页面只会列出**站点已绑定的域名**。如果打开 SSL 页面发现列表为空，按以下对应场景补加域名：

- **场景 A：还没建 Nginx 站点（例如 Docker 部署或 Node 项目未建站）**
  1. 先在域名服务商（阿里云 / 腾讯云 / Cloudflare 等）添加一条 `A` 记录，将域名解析到服务器公网 IP。
  2. 进入宝塔左侧 **网站 → PHP项目 → 添加站点**（PHP 版本选 **纯静态**，根目录保持默认即可，不会影响 Docker/Node 代码）。
  3. 在 **域名** 框中填写纯域名（如 `example.com`，**不要带 `http://`、`https://` 或 `/`；不能填纯 IP**），点击提交。
- **场景 B：已经建了站点（PHP 纯静态 / 反向代理 / Node 项目），但 SSL 里没有显示域名**
  1. 在网站列表中找到该站点，点击右侧 **设置 → 域名管理**。
  2. 输入你的纯域名（如 `example.com`）并点击 **添加**。
  3. 若使用的是 **Node 项目**，还需在项目设置中确认已开启 **外网映射**，然后刷新页面再点进 **SSL** 选项卡即可看到域名。
- **场景 C：打算用非 `443` 端口（如 `:6000`）访问**
  - **先在域名管理中填纯域名 `example.com`** 申请并部署好 SSL 证书，再按 [5.4 节](#54-使用非标准-https-端口访问例如-6000) 去 **配置文件** 中把 `listen 443 ssl` 改为 `listen 6000 ssl`。

#### 2）申请免费 SSL 证书（LiteSSL vs Let's Encrypt）

进入该站点的 **设置 → SSL**，宝塔内置的免费证书主要有 **Let's Encrypt** 和 **LiteSSL** 两种，均支持宝塔自动续签，区别与选型如下：

| 对比维度 | Let's Encrypt | LiteSSL |
| --- | --- | --- |
| **证书体系** | 国际老牌非营利 CA（ISRG），全球根证书兼容性极佳 | 面向国内网络优化的免费 ACME 证书（亚数 TrustAsia 等生态支持） |
| **验证节点与连通性** | 验证节点在海外；中国大陆服务器偶发连接超时或验证失败 | 国内验证主节点，**中国大陆境内服务器签发与续签成功率更高、速度更快** |
| **有效期与续签** | 90 天，支持宝塔自动续签 | 90 天（以面板显示为准），支持宝塔自动续签 |
| **适用场景** | **海外服务器 / 面向海外与全球访客**；或国内机器实测可稳定连通时优先 | **中国大陆境内服务器**，或申请 Let's Encrypt 遇到超时/验证失败时优先切换 |

**验证方式怎么选**：
- **文件验证（HTTP-01）**：要求服务器开放 **80 端口**、域名 `A` 记录已生效，且 Nginx 未拦截 `/.well-known/`。
- **DNS 验证（DNS-01）**：**不依赖 80 端口**（使用 `:6000` 等非标准端口且不开 80 端口时**必选**，申请泛域名 `*.example.com` 时也必选）。在宝塔中选择对应 DNS 服务商并配置 API Key，即可自动添加 TXT 记录并支持自动续签。

勾选域名提交申请，签发并部署成功后，开启页面右上角的 **强制 HTTPS**（如果只开放了非标准端口如 `:6000` 且不开 80 端口，可不开启强制 HTTPS 跳转，直接按 [5.4 节](#54-使用非标准-https-端口访问例如-6000) 修改监听端口）。

#### 3）配置站点 Nginx 反向代理

1. 打开站点 **设置 → 配置文件**，**保留** 宝塔生成的 `server_name`、SSL 证书路径（`ssl_certificate` / `ssl_certificate_key`）、HTTP 跳 HTTPS 与日志路径。
2. **关键避坑（必做）**：删除或注释宝塔默认生成的以下静态资源正则块，否则 `/media/*`、`/og/card.png`、`/_astro/*` 会全部被拦截返回 **404**：
   ```nginx
   # 必须删除或注释这两段默认规则：
   # location ~ .*\.(gif|jpg|jpeg|png|bmp|swf)$ { ... }
   # location ~ .*\.(js|css)?$ { ... }
   ```
3. 在 HTTPS `server { ... }` 块中加入以下规则（保留 `/.well-known/` 优先于 `location /` 以保证文件验证自动续签）：

```nginx
    client_max_body_size 50m;

    # 保留免费证书（Let's Encrypt / LiteSSL）文件验证自动续签路径
    location ^~ /.well-known/ {
        allow all;
    }

    location /_astro/ {
        proxy_pass http://127.0.0.1:4321;
        proxy_http_version 1.1;
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-Proto $scheme;
        expires 7d;
        add_header Cache-Control "public, max-age=604800, immutable";
    }

    location / {
        proxy_pass http://127.0.0.1:4321;
        proxy_http_version 1.1;
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Real-IP $remote_addr;
        # proxy_set_header X-Country-Code $geoip2_data_country_code;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
        proxy_cache off;
    }
```

保存后宝塔自动校验并重载 Nginx。

### 5.3 关键 Nginx 参数说明

| 配置项 | 必要性与原因 |
| --- | --- |
| `client_max_body_size 50m` | 服务端 `src/lib/server/assets.ts` 单次上传上限 50 MB（单文件 10 MB，最多 50 个），Nginx 默认 1 MB 会报 `413` |
| `proxy_set_header Host $http_host` | Astro `security.allowedDomains` 与后台写接口 CSRF Origin 校验必需 |
| `proxy_set_header X-Forwarded-Proto $scheme` | 让应用识别 HTTPS 协议，保障 Secure Cookie 与正确跳转 |
| `proxy_read_timeout 120s` | 匹配服务端上传流超时 `120_000ms`，防止批量导入图片中断 |
| `proxy_cache off` | 防止反代缓存按地区/Cookie 动态跳转的页面、草稿预览及 `/media/*` 鉴权附件 |
| 地区自动语言路由 | 应用自动识别 `CF-IPCountry`、`X-Country-Code` 等请求头（中国大陆及港澳台默认 `/zh/`，其余默认 `/en/`，无头时回退 `Accept-Language`） |

### 5.4 使用非标准 HTTPS 端口访问（例如 `:6000`）

如果希望浏览器通过非 `443` 端口访问（例如 `https://example.com:6000`），请记住分工原则：**公网 `6000` 端口由 Nginx 监听并终止 HTTPS，Node / Docker 容器仍然只监听本机回环 `127.0.0.1:${HOST_PORT:-4321}`，不要让容器去绑定 `6000`**（否则会与 Nginx 端口冲突）。

需要同步修改以下 **4 处**：

1. **构建期 `PUBLIC_SITE_URL` 带上端口**
   [astro.config.mjs](../astro.config.mjs) 会把端口编译进 `site` 和 `security.allowedDomains`，构建/打包时必须写成完整源地址：
   ```bash
   # Docker 构建示例（源码构建同理，在 .env 中设置 PUBLIC_SITE_URL=https://example.com:6000 后再 pnpm build）
   --build-arg PUBLIC_SITE_URL="https://example.com:6000"
   ```

2. **运行期 `.env` 的 `APP_ORIGIN` 带上端口**
   后台登录与写接口的 CSRF `Origin` 校验会精确匹配协议 + 域名 + 端口（末尾不带 `/`）：
   ```env
   APP_ORIGIN=https://example.com:6000
   # 宿主机内部反代端口保持 4321（或其他未占用的内部端口如 4322），不要填 6000
   HOST_PORT=4321
   ```

3. **Nginx 站点配置改为监听 `6000` 并透传 `$http_host`**
   - 将 HTTPS `server` 块的监听端口改为 `6000`（宝塔面板直接在站点 **配置文件** 中修改 `listen` 行）：
     ```nginx
     server {
         listen 6000 ssl http2;
         listen [::]:6000 ssl http2;
         server_name example.com;
         ...
     ```
   - **必须保留 `proxy_set_header Host $http_host;`**（切勿改成 `$host`）：只有 `$http_host` 会保留 `:6000`，供 Astro `security.allowedDomains` 和后台校验使用。
   - `proxy_pass` 仍指向本机 `http://127.0.0.1:4321;`（若 `.env` 改了 `HOST_PORT`，同步改为该内部端口）。
   - 若同时启用了 80 端口跳转到 HTTPS，跳转目标需改为 `return 301 https://$host:6000$request_uri;`；若服务器不开放 80 端口，可删除 80 跳转 `server` 块。

4. **防火墙 / 云安全组放行与 SSL 证书续签**
   - 在云厂商控制台安全组及服务器防火墙（`ufw` / `firewalld` / 宝塔“安全”页）**放行 TCP `6000`**；`4321` 仅本机监听，**不需要**对外放行。
   - 若服务器未开放 `80` 端口，Let's Encrypt 的 HTTP-01 验证无法通过，申请和续签证书请改用 **DNS 验证（DNS-01）**（宝塔 SSL 面板直接支持选择 DNS 验证）。

### 5.5 个人备案合规模式与 Nginx 屏蔽配置

若站点部署在**中国大陆个人 ICP 备案域名**上，强烈建议同时开启**应用层个人合规模式**与 **Nginx 路径屏蔽**：

1. **开启应用层个人备案合规模式**（二选一，或同时开启）：
   - **后台动态开关**：登录 `/admin/settings` → **模块开关** → 开启 **个人备案合规模式**，并在下方 **域名备案显示（ICP）** 中填好备案号并开启显示。
   - **环境变量强制开启**（防误操作）：在 `.env` / `compose.yaml` 中设置 `PERSONAL_BEIAN_MODE=true` 后重启服务。
   - 开启后的效果（不会覆盖/破坏数据库里原有配置，关闭后可无损恢复）：
     - 仅对外展示 **首页 + 博客 + 纯展示作品**；
     - 自动强制隐藏服务、合作流程、FAQ、客户评价、实验室、关于页、合作咨询与邮件订阅；
     - 直接访问 `/contact`、`/about`、`/lab`（含 `/zh/`、`/en/` 前缀）以及 `/api/inquiries`、`/api/subscribe` 全部返回 `404`；
     - 自动清除文章底部的合作接单卡片、首页 JSON-LD 商业词、404 页默认商业导航与开屏“工作室体验”字样，并自动替换未改写的默认接单文案；
     - 根路径 `/` 默认 302 跳转至 `/zh/`（不因爬虫缺少 `Accept-Language` 或海外 IP 跳英文页），且中英文页脚均显示备案号；`/robots.txt` 不再暴露 `/admin`。

2. **配置 Nginx 双重屏蔽（公网隐藏 `/admin` 与敏感路由）**：
   直接参考仓库内完整的 [deploy/nginx-beian-compliance.example.conf](./nginx-beian-compliance.example.conf)，将其中的 `location` 块放到 HTTPS `server` 块中：
   - 对 `/contact`、`/about`、`/lab` 与 `/api/inquiries`、`/api/subscribe` 直接返回 `404`；
   - 对 `/admin` 和 `/api/admin/` 使用 IP 白名单 + `error_page 403 =404`：公网爬虫与巡检扫描器访问 `/admin` 时只会得到普通 `404`，完全看不到登录表单与“询盘”等后台文案；
   - 本人维护后台时，可将自己固定公网 IP 或 Tailscale/WireGuard 内网网段加入 `allow` 列表（或在宝塔/Nginx 中配合独立管理白名单，注意保持浏览器访问 `Origin` 与 `APP_ORIGIN` 一致以通过 CSRF 校验）。

3. **上线前自检命令**：
   ```bash
   # 1. 首页无请求头应默认跳中文页，且包含备案号、不含商业接单词
   curl -I https://example.com/
   curl -s https://example.com/zh/ | grep -E "ICP备|承接|软件定制|技术顾问|工作室"

   # 2. 敏感页面、表单接口与后台对公网均返回 404
   for p in /contact /zh/contact /en/contact /zh/about /zh/lab /admin /admin/login /api/inquiries /api/subscribe; do
     printf "%-20s -> %s\n" "$p" "$(curl -s -o /dev/null -w '%{http_code}' https://example.com$p)"
   done

   # 3. 404 页面与 robots.txt 不泄露默认商业链接或 /admin
   curl -s https://example.com/nonexistent-check | grep -E "联系合作|软件定制|技术顾问"
   curl -s https://example.com/robots.txt
   ```

---

## 6. 管理员维护与常见问题排查

### 重置管理员密码

执行后会覆盖管理员凭证并立即失效全部旧会话：

```bash
# Ubuntu 原生（离线部署将目录改为 /opt/portfolio-site/current）
sudo -u portfolio bash -lc 'cd /opt/portfolio-site && set -a && source /etc/portfolio-site.env && set +a && pnpm admin:reset-password'

# 宝塔面板（离线部署将目录改为 /www/wwwroot/portfolio-site/current，环境文件为 ../.env）
sudo -u www bash -lc 'cd /www/wwwroot/portfolio-site && set -a && source .env && set +a && pnpm admin:reset-password'

# Docker 部署
docker compose exec -it site pnpm admin:reset-password
```

### 常见问题排查

#### 1. 启动报 `APP_ORIGIN is required` / `HTTPS is required` / `PUBLIC_SITE_URL and APP_ORIGIN must match` / `APP_ORIGIN must be an origin`
- 确认进程真正加载了环境变量（`node dist/server/entry.mjs` 不自动读取 `.env`）。
- 确认 `APP_ORIGIN` 与 `PUBLIC_SITE_URL` 协议、域名、端口完全一致，且 `APP_ORIGIN` **末尾不带 `/`**（正确：`https://example.com`）。
- `NODE_ENV=production` 下，非 `localhost` / `127.0.0.1` 必须使用 `https://`。

#### 2. `/health?ready` 返回 `503` 或日志提示 `Run db:migrate first` / `SQLITE_READONLY`
- 尚未执行 `pnpm db:migrate`，或迁移时未加载生产 `.env` 导致写到了 `.content-data`。
- 或以 `root` 执行了迁移导致属主错误，修正权限：
  ```bash
  sudo chown -R portfolio:portfolio /var/lib/portfolio-site   # Ubuntu 原生
  sudo chown -R www:www /www/wwwroot/portfolio-site-data      # 宝塔面板
  sudo chown -R 1000:1000 /var/lib/portfolio-site             # Docker 宿主机挂载
  ```

#### 3. 后台 `/admin` 登录或保存报 `403 CSRF`（“会话校验失败，请刷新后重试”）
- 浏览器访问域名/协议与 `APP_ORIGIN` 不一致（如同时解析了 `www.` 与裸域，请在 Nginx 将其一 301 跳转至主域名）。
- Nginx 漏配 `Host $http_host` 或 `X-Forwarded-Proto $scheme`。
- 未使用 `https://` 访问（生产 Secure Cookie 仅在 HTTPS 下由浏览器发送）。

#### 4. 上传图片或导入 Markdown 压缩包返回 `413`
- Nginx 未设置 `client_max_body_size 50m;` 或修改后未重载。

#### 5. 宝塔部署后 `/media/*`、`/og/card.png`、`/_astro/*` 返回 `404`
- 未删除宝塔站点配置文件里默认的图片与 `js/css` 正则 `location` 块（见 [5.2 节](#52-宝塔面板站点配置绑定域名申请-ssl-与-nginx-反代)）。

#### 6. 启动报 `better_sqlite3.node` / `argon2` / `sharp` 无法加载
- 跨平台拷贝了 macOS/Windows 的 `node_modules` 或切换了 Node 主版本。在线环境执行 `rm -rf node_modules && pnpm install --frozen-lockfile --prod=false`；离线环境按 [4.1 节](#41-离线源码打包部署发布包--ubuntu-原生--宝塔面板) 重新用 `--platform linux/amd64` 打包，或改用 [4.2 节 Docker 离线部署](#42-离线-docker-镜像构建部署mac-arm-导出--ubuntu-x86_64-导入)。

#### 7. Docker 在 Ubuntu 启动报 `exec format error` 或 `platform (linux/arm64) does not match`
- 在 Mac ARM 上构建镜像时漏加 `--platform linux/amd64`。用 `docker inspect <image> --format '{{.Os}}/{{.Architecture}}'` 确认必须输出 `linux/amd64`，否则按 [4.2 步骤 ①](#①-跨架构构建并导出镜像mac-arm-本机) 重建导出。

#### 8. 离线源码包在 Ubuntu 22.04 启动报 `GLIBC_2.36 not found`
- `node:24-bookworm-slim`（glibc 2.36）高于 Ubuntu 22.04（glibc 2.35）。改用 [4.2 离线 Docker 镜像部署](#42-离线-docker-镜像构建部署mac-arm-导出--ubuntu-x86_64-导入)，或使用 GitHub Actions `ubuntu-22.04` / `ubuntu:22.04` 容器打包离线压缩包。

#### 9. Docker 中执行 `pnpm db:migrate` / `pnpm admin:init` 报 `ERR_PNPM_PACKAGE_MANAGER_REMOVE_MODULES_DIR`（`Permission denied`）
- `pnpm@12` 默认启用 `verifyDepsBeforeRun: install`，在执行脚本前会校验 `node_modules`；镜像构建阶段由 `root` 安装依赖，运行阶段切换为非特权用户 `USER node`，pnpm 尝试自动重装并清理 `/app/node_modules/.bin` 时触发权限拒绝（但随后仍会继续执行脚本本身）。
- 最新 `deploy/Dockerfile` 已在运行阶段默认设置 `PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN=false`。若服务器运行的是旧镜像且暂不重建，可直接在宿主机 `compose.yaml` 的 `environment` 中追加 `PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN: "false"` 并 `docker compose up -d`，或单次执行时加上 `-e PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN=false`（不要对 `/app/node_modules` 执行 `chown`）。

#### 10. 源码部署执行 `pnpm db:migrate` / `pnpm content:backup` 报 `tsx: not found`
- 原因：`source .env` 后环境变量中存在 `NODE_ENV=production`，直接执行 `pnpm install --frozen-lockfile` 会跳过 `devDependencies`（`tsx` 位于 `devDependencies`）。
- 解决：在源码部署环境下安装依赖时显式加上 `--prod=false`，即 `pnpm install --frozen-lockfile --prod=false`（Docker 镜像已在运行阶段全局预装 `tsx`，不受此影响）。

#### 11. 服务器 `docker compose pull` 报 `401 Unauthorized`（`failed to fetch anonymous token`）
- 原因：服务器当前用户（如 `root`）尚未登录私有镜像仓库，Docker 尝试匿名拉取被拒绝；或 `.env` 中的 `IMAGE_TAG` 命名空间/仓库名与 TCR 控制台不一致。
- 解决：在服务器当前执行 `docker compose` 的同一用户下登录并确认输出 `Login Succeeded`，再重新拉取：
  ```bash
  docker login ccr.ccs.tencentyun.com -u <你的TCR用户名>
  cd /opt/portfolio-site && docker compose pull && docker compose up -d
  ```

#### 12. 腾讯云 TCR 个人版入口灰掉 / GitHub Actions 推送 TCR 卡死（约 2 KB/s）
- **个人版灰掉**：点进了“新建企业版实例”付费下单页或选了非「广州」地域。关闭购买页，回到 [TCR 控制台](https://console.cloud.tencent.com/tcr) 左侧菜单进入 **个人版**（或切换顶部地域为 **广州**）即可免费初始化密码使用。
- **GitHub Actions 推 TCR 卡死 / 极慢**：美国 GitHub Actions 机房直连腾讯云广州 TCR 个人版存在严重跨洋限流（实测约 2 KB/s），且 BuildKit 默认并发直推容易无报错假死。**不要使用 GitHub Actions 推国内腾讯云 TCR 个人版**，直接改用 [3.3 模式 B（Mac 本机 `--load` + `docker push` 直推 TCR）](#33-在线-docker-构建部署服务器构建--镜像仓库拉取)，日常仅增量推送 ~1 MB、全程约 25 秒。
