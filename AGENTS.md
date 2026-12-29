# GoEdge

## 仓库结构

- `Admin/`: 管理平台
- `API/`: API 节点
- `Node/`: 边缘节点
- `Common/`: 公共 Go 模块
- `firewall-server/`, `toa/`: 辅助组件
- `dns/`: 基于 OpenFlare `components/dns` 的 DNS 组件 (Rust), 保留上游提交历史, 采用 AGPL-3.0-only 协议, 许可文本见 `dns/LICENSE`

## 构建约定

- 各组件是独立 Go module, `Admin`, `API`, `Node` 通过 `go.mod` 中的 `replace` 引用 `../Common`.
- 使用 Go 1.22.
- 构建脚本位于各组件 `build/build.sh`, 参数为 `OS ARCH [TAG]`, 例如 `./build.sh linux amd64 community`.
- 脚本默认 `TAG=community`, 在组件 `build` 目录执行.
- 产物文件名为 `edge-{component}-linux-{arch}-v{version}.zip`.
- `API/build/build.sh` 需要 `Node/dist` 中的对应产物.
- `Admin/build/build.sh` 需要 `API/dist` 中的对应产物.
- 交叉编译 `arm64` 需要 `aarch64-linux-gnu-gcc` 和 `aarch64-linux-gnu-g++`; 脚本优先使用 musl 工具链, 未找到时回退到系统或交叉 gcc.

## 发布工作流

- `.github/workflows/release.yml` 在推送 `vX.Y.Z` 格式 tag 时触发.
- 按 `node -> api -> admin` 顺序构建: `Node` 构建 Linux `amd64` 和 `arm64`, `API` 和 `Admin` 只构建 Linux `amd64`, 并创建 GitHub Release.
- Release 说明从 `CHANGELOG.md` 中对应 `vX.Y.Z` 段落提取, 并追加 `Full Changelog` 链接.

## 更新检查

- Admin 通过 GitHub Releases API `https://api.github.com/repos/yeqing-me/GoEdge/releases/latest` 检查最新版本.
- 更新包按 `edge-admin-linux-amd64-v{version}.zip` 匹配 Release 资产, 使用资产的 `browser_download_url` 下载并覆盖 Admin 安装目录, 包内包含内置 `edge-api`.
- Admin 和 API 只提供 Linux `amd64`, 只有 Node 同时提供 Linux `amd64` 和 `arm64`.

## 安装向导

- Admin 安装向导通过 `POST /setup/detectDB` 探测本地 MySQL, 仅探测回环地址和本机直连网段内的 `172.20.0.2`, 探测连接和 Ping 设置超时.
- 根目录 `install-mysql.sh` 从 `dev.mysql.com` 和 `cdn.mysql.com` 下载最新 MySQL Community Server LTS 版本, 安装到 `/usr/local/mysql`, 写入 `/usr/local/mysql/generated-password.txt` 并注册 `mysqld.service`.
- 安装向导方法一命令使用 `https://raw.githubusercontent.com/yeqing-me/GoEdge/main/install-mysql.sh`; 方法二本机自动安装同样下载最新 MySQL LTS 版本, 并兼容 `libaio1t64`/`libncurses6` 等新包名及 `libaio.so.1t64` 库名, 临时目录放在目标目录同级避免跨文件系统移动失败.

## 节点创建向导

- `Admin` 创建节点向导按 `1. 填写节点信息`, `2. 安装节点`, `3. 完成` 推进.
- 第 1 步直接展示并提交 SSH 主机地址, 端口和登录认证, 三项均为必填且 SSH 端口默认填入 22.
- 进入第 2 步后调用 `POST /clusters/cluster/inspectNode`, 使用第 1 步的连接信息通过 SSH 扫描节点, 扫描期间显示 `检查中...`, 完成后展示节点 CPU, 内存与 Swap, 硬盘, 系统, 网络延迟与 IPv4/IPv6, TCP 拥塞算法, 时间, 下方提供 `远程安装` 和 `手动安装` 按钮.
- 节点检查通过 `API` 的 `inspectNode` RPC 执行, 延迟从目标节点测到主控 API 节点的 gRPC 地址, 时间偏差标红, 非 Debian 系统提示推荐使用 Debian.
- 硬盘首项为 `/` 根目录, 后续项标注挂载路径或 `未挂载`.
- 节点详情页 `clusters/cluster/node/detail` 也调用 `/clusters/cluster/inspectNode` 展示同一套节点信息, 表格复用 `node-inspect-info` 组件.
- 节点 SSH 主机地址, 端口和登录认证在节点设置的 SSH 页面维护.
- `手动安装` 跳转到 `/clusters/cluster/node/install?clusterId=<clusterId>&nodeId=<nodeId>`.

## BBR 配置

- 集群基础设置的 `自动安装nftables` 下方提供 `自动启用BBR`, 默认启用并同步到节点配置.
- 边缘节点在 Linux 且为 root 时监听配置重载事件, 自动加载 `sch_fq` / `tcp_bbr` 模块并设置 `net.core.default_qdisc=fq` 与 `net.ipv4.tcp_congestion_control=bbr`.

## 节点时钟同步

- 集群基础设置 `自动同步节点时钟` 开启时, 边缘节点在 Linux 且为 root 时自动安装 `chrony`, 将 `Clock.Server`（为空时使用 `pool.ntp.org`）写入 chrony 配置并启用/启动 chrony 服务.
- 自动同步节点时钟开启时, 节点系统时区同步设置为当前集群的时区.
- 关闭自动同步节点时钟后, 节点不再安装或配置 chrony, 已安装并启用的 chrony 服务保持不变.

## Admin 前端与 API v1

- `Admin/web` 同时存放旧前端静态资源和新的控制台前端. 旧前端保留在 `Admin/web/public` 与 `Admin/web/views`; 新前端位于 `Admin/web` 根目录 (`src/`, `index.html`, `vite.config.ts`, `package.json`, `tsconfig.json`), 技术栈为 pnpm + React + TypeScript + Vite + Tailwind CSS, UI 使用 shadcn/ui (`src/components/ui`, `components.json`) 与 `@cloudflare/kumo`, 图标使用 lucide-react 与 `@phosphor-icons/react`, 使用单 SPA 和 URL 路径路由.
- 新前端为开发期 CSR 控制台, 在 `Admin/web` 执行 `pnpm dev` 启动, 并将 `/api` 代理到 `http://127.0.0.1:7788`; 可通过 `pnpm dev --backend <url>` (或 `pnpm dev -- --backend <url>`) 和 `VITE_API_PROXY_TARGET` 覆盖后端地址. `Admin/build/build.sh` 只打包旧前端的 `public` 与 `views`, 新前端不参与构建.
- 新前端页面组件统一使用 shadcn/ui 与 `@cloudflare/kumo`, 非必要不新增自定义 CSS 或手写组件样式.
- Admin 新增 `Admin/internal/web/apiv1`, 使用 Gin 提供 `/api/v1` JSON API 并挂载在现有 TeaGo 服务上; 成功响应格式为 `{"data": ...}`, 错误响应格式为 `{"error": {"code": "...", "message": "..."}}`, 未匹配路由和方法也返回 JSON.
- `/api/v1` 全部由 Gin 实现, 覆盖 `/health`, `/system/status`, `/setup/*`, `/recover/status`, `/auth/*`, `/dashboard`, `/messages/*`, `/clusters/*` (含节点创建检查 `inspect`, 远程安装/状态, 分组, 日志, 区域, SSH认证, 同步任务), `/servers/*` (含网站服务, 分组, 访问日志, SSL证书, 缓存策略与刷新预热, WAF策略, IP名单, 统计指标), `/dns/*`, `/users/*`, `/admins/*`, `/logs/*`, `/db/*`, `/settings/*`; 登录会话复用 `geadsid` Cookie 与 `edgeLoginSessions`, 并按模块权限校验.

## 文档约定

- 被移除的功能、开关和实现不写入 `AGENTS.md`.
