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

- 新控制台 `/setup` 安装向导按介绍, API 节点, MySQL 数据库, 管理员账号和确认安装 5 步推进, 使用 `/api/v1/setup/*` 完成校验, 探测, 安装与状态轮询; 支持自动启动新 API 节点或使用已安装 API 节点, 并支持本机自动安装 MySQL LTS 与日志/状态进度展示.
- 新控制台 `/setup/confirm` 提供迁移后的 API 节点地址, NodeId 和 Secret 确认保存页面, 通过 `GET/POST /api/v1/setup/confirm` 校验并重载 RPC 配置.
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

- 旧前端保留在 `Admin/web` 的 `public` 与 `views` 目录; 新控制台前端位于仓库根目录 `web/` (`src/`, `index.html`, `vite.config.ts`, `package.json`, `tsconfig.json`), 技术栈为 pnpm + React + TypeScript + Vite + Tailwind CSS, UI 使用 shadcn/ui (`src/components/ui`, `components.json`) 与 `@cloudflare/kumo`, 图标统一使用 lucide-react (`@phosphor-icons/react` 仅作为 `@cloudflare/kumo` 依赖保留), 使用单 SPA 和 URL 路径路由.
- 新前端为开发期 CSR 控制台, 在仓库根目录 `web` 执行 `pnpm dev` 启动, 并将 `/api` 代理到 `http://127.0.0.1:7788`; 可通过 `pnpm dev --backend <url>` (或 `pnpm dev -- --backend <url>`) 和 `VITE_API_PROXY_TARGET` 覆盖后端地址. `Admin/build/build.sh` 只打包旧前端的 `public` 与 `views`, 新前端不参与构建.
- `web` 提供 `pnpm typecheck`, `pnpm build` 和 `pnpm test`; 测试使用 Vitest, jsdom 与 Testing Library, 配置位于 `vite.config.ts` 和 `src/test/setup.ts`.
- 全站操作提示使用 shadcn/ui Sonner 通知组件 (`src/components/ui/sonner.tsx`), 从页面顶部弹出, 支持同时显示多个并在悬停时展开; 提示消息组件按消息内容去重, 避免 StrictMode 重复触发通知.
- 新前端页面组件统一优先使用 `@cloudflare/kumo`, 必要时使用 shadcn/ui, 非必要不新增自定义 CSS 或手写组件样式; 页面布局避免卡片嵌套; 页面文案, 菜单名称和字段说明统一沿用旧版 UI 文案, 通用 `ConfigForm` 使用分组行式布局, 每项展示名称, 描述和右侧控件, 字段 `description` 支持静态字符串或按当前值和配置返回描述的函数, 新控制台表单选项均保留对应旧版说明文字.
- 新前端表格统一使用 `src/components/common/Table.tsx` 封装的 kumo `Table`, 自带圆角边框容器, 横向滚动, 表头 `bg-kumo-recessed` 和行悬停 `bg-kumo-tint`; 分页表格通过 `Table` 的 `footer` 放置 `PaginationBar`, 展示总数与当前区间, 每页条数选择及分页控件; CNAME 地址使用 kumo `ClipboardText` 展示并支持一键复制; 有详情页的表格整行可点击进入详情, 行内勾选, 复制和操作按钮阻止事件冒泡; 网站列表不显示部署集群列, 域名单独展示首域名, 多余域名用 `+N` 标记并悬浮显示.
- 顶栏调色盘按钮点击弹出主题色面板, 参考 fuwari 使用 0-360 彩虹色相滑块选择自定义主题色并实时预览, 支持恢复默认主题色并在默认主题下隐藏重置按钮; 主题色仅保存在浏览器 `localStorage` (`goedge_theme`), 刷新后保持, 不经过后端.
- 新控制台按钮与侧边栏菜单 SVG 图标统一为 16px, 顶栏右侧操作按钮与表格操作图标按钮仅显示 SVG 并采用 32px 正方形高亮区域, 通过 `aria-label` 与 `title` 提供名称和状态提示.
- 新控制台横向 `Tabs` 统一按内容宽度显示, 不显示右侧空白轨道区域.
- 系统设置左侧栏仅保留 `基础设置` 和 `高级设置` 两个入口; `基础设置` 使用顶部 Tab 切换 `Web服务`, `管理界面设置`, `安全设置`, `检查更新`, `登录设置`, `高级设置` 使用顶部 Tab 切换 `数据库`, `API节点`, `日志数据库`, `迁移`; API 节点详情和数据库节点详情同样使用顶部 Tab, 不再使用二级侧边栏; 设置页面内容统一使用 `max-w-6xl` 宽度; 顶部 Tab 通过布局路由保持挂载, 切换时指示条滑动且内容带左右滑入过渡动画.
- 个人资料页面独立为 `/profile` 路由, 不放在系统设置顶部 Tab 中, 旧 `/settings/profile` 重定向至 `/profile`, 顶栏个人资料图标直接进入.
- 详情页侧边栏通过 Portal 显示在页面最左侧并替换全局导航, 顶部保留全局产品标题不变, 导航项带 SVG 图标, 侧边栏隐藏原生滚动条并使用极简自定义滚动进度条, 顶部提供返回按钮; 网站管理页左侧栏移除网站名称和网站类型副标题, 概述和域名与接入独立在基本分组之前并保留上下间隔, 返回网站列表与菜单项样式和 36px 行高一致且无间隔连续排列, 返回按钮上下间距均分且下方增加分隔线, 进入详情侧边栏时向左滑入, 返回时向右滑入, 并按网站类型以带展开/收起过渡动画的可折叠母菜单分组, 网站编辑页侧边栏包含概述, 域名与接入, 基础设置, 域名, DNS, HTTP, HTTPS, 源站, 路由规则, 重定向, 重写规则, 条件编辑, 流量限制, Unix 监听, WAF, 缓存, 刷新缓存, 预热缓存, 认证, 防盗链, User-Agent, 客户端 IP, 请求限制, 压缩, 页面, HTTP Headers, WebSocket, WebP, FastCGI, 字符编码, 静态资源, 其他设置, 流量/地区/运营商/客户端/WAF 统计, 访问日志和删除网站; 域名与接入页展示 CNAME 接入地址并复用 kumo `ClipboardText` 复制控件, 域名/端口与协议 Tab, 域名列表支持勾选批量删除/批量申请证书/批量添加/添加, 行内绑定已有证书并展示 DNS 解析状态.
- 新前端已覆盖网站服务详情与设置, 网站概述展示基础信息和源站概览, 网站流量限制, 条件编辑, Unix 监听占位页, 路由规则子设置, 重定向/重写规则专用编辑弹窗, FastCGI 服务弹窗与引用配置, WebSocket 来源域与请求来源配置, 网站分组详情与全局设置, 分组专用 WAF 规则分组/规则集/IP 管理页面与缓存刷新预热, SSL 证书详情/筛选/下载/证书包, ACME 任务/用户/账号, OCSP 监控, 缓存策略详情/测试/统计/清理/刷新/预热, 缓存任务详情, WAF 策略/分组/规则集规则与动作编辑/排序/正则测试/模板升级/IP 管理(国家/地区, 省份, 运营商, 公用名单, IP 检查)/公用名单绑定/导入导出, IP 名单条目/测试/导入导出/筛选/访问日志/已读/批量删除/按筛选批量清理与公用名单提示, IPBox 弹窗(点击访问日志 IP 查看区域/ISP/所在名单/加入或移出公共黑名单/最近访问日志), 网站 HTTPS 免费证书申请, 源站 HTTPS 探测与启停, 网站批量删除与域名审核, 认证策略与错误页面独立弹窗 CRUD, 网站级 WAF 规则分组/IP 管理/白名单/黑名单/灰名单入口, 安全设置完整选项与 XFF 提示关闭, 顶栏主题色调色盘, 统计指标/图表/图表详情可视化/数据, 集群设置/解析记录/DDoS 与 Systemd 服务状态, 集群置顶/选项接口/批量创建节点/安装包列表与下载/建议 SSH 端口, 节点分组重命名, 节点详情与设置/安装状态/上线/卸载/同步 DNS 线路/SSH 连接测试, 节点日志已读/修复/按关键词删除, 节点同步任务批量删除与清空, 区域节点, SSH 认证详情与测试, DNS 集群/服务商/域名详情与问题修复/域名节点与服务校验/任务清空, 用户详情/功能权限/AccessKey/OTP 二维码, 管理员详情/权限/AccessKey/OTP 二维码, 数据库节点详情/表清理/日志, 访问日志与设置/详情弹窗/分区, 审计日志查询/导出/设置/清理, 管理平台服务器/登录/数据库配置与清理策略, 版本检查与安装升级, 迁移向导, 恢复模式 API 配置向导, 安装向导 5 步流程与迁移确认, MySQL 自动安装日志进度, API 节点详情/配置/日志/安装/升级检查/方法耗时统计, 仪表盘本地 API 节点重启提醒与操作, 全局节点 `/clusters/nodes` 与全局创建节点 `/clusters/createNode`, 集群创建/基础设置/解析记录与同步/健康检查, 节点创建/更新/IP 管理/结构化 DDoS/系统/缓存设置, 节点日志筛选与目标列, 同步任务类型本地化与对象列, 区域/分组计数与排序, DNS 服务商筛选与厂商参数表单/最小 TTL, DNS 域名节点与网站解析详情, DNS 集群 CNAME 编辑/节点与网站解析修改/问题修复/任务删除, DNS 问题修复与任务自动刷新, 用户待审核与手机绑定筛选/创建字段, 管理员搜索/弱密码筛选/财务模块/OTP 与 AccessKey 最近访问, 审计日志来源区域, 数据库节点版本用量/日志筛选分页/表清理排序, API 节点监控字段/结构化监听与证书配置/日志筛选分页/方法统计排序/安装下载与升级轮询, 网站统计未开启提示, 流量限制提示页模板, 缓存策略默认条件结构化编辑, WAF IP 管理入站配置结构化编辑; `web/LEGACY_PARITY_CHECKLIST.md` 记录旧 views/actions 与新路由/页面/API 的逐项对照, 并按旧 action 文件逐项列出 747 条映射, 状态均已完成核对.
- Admin 新增 `Admin/internal/web/apiv1`, 使用 Gin 提供 `/api/v1` JSON API 并挂载在现有 TeaGo 服务上; 成功响应格式为 `{"data": ...}`, 错误响应格式为 `{"error": {"code": "...", "message": "..."}}`, 未匹配路由和方法也返回 JSON.
- `/api/v1` 全部由 Gin 实现, 覆盖 `/health`, `/system/status`, `/setup/*` (含迁移确认与 MySQL 自动安装/日志/状态), `/recover/status`, `/auth/*` (含登录票据 `/auth/ticket`), `/dashboard` (含本地 API 节点重启), `/messages/*`, `/clusters/*` (含节点创建检查 `inspect`, 批量创建, 远程安装/状态, 节点上线/卸载/安装状态/同步 DNS 线路, 节点日志已读/修复/删除, 同步任务检查/批量删除/清空, 集群置顶/选项/安装包/建议 SSH 端口, 分组创建/排序/重命名, 日志, 区域及区域节点/排序, SSH认证详情/选项与测试, 同步任务详情, 集群设置, 集群解析记录含网站与问题任务, DDoS 与 Systemd 服务状态检查, 节点设置, 全区域节点 `/clusters/regions/nodes`, 全局节点 `/clusters/nodes`), `/servers/*` (含网站服务及其分组设置和各设置子项, 网站域名解析状态 `/servers/:serverId/domains/status`, 认证策略 CRUD, 错误页面 CRUD, 重定向与重写规则, FastCGI 服务配置 `fastcgi-configs`, WebSocket 配置保存, 网站级 WAF 策略上下文与白/黑/灰名单入口, 批量删除, 附近网站, 流量限制, 条件选项与校验, 位置规则与位置设置/排序, 源站及 HTTPS 探测/启停, HTTP Headers 与公共头选项, 访问日志与设置/统计/存在性检查/分区/详情, 网站 DNS CNAME 重新生成, 域名审核, SSL证书详情/筛选/批量上传/下载, ACME 用户/账号/任务, OCSP, 缓存策略详情/更新/测试/统计/清理/刷新/预热, 网站 HTTPS 免费证书申请, 分组专用 WAF 规则与 IP 管理接口, 网站与分组缓存刷新/预热任务, WAF策略/分组/规则集/规则选项/正则测试/排序/模板升级/IP管理/公用名单绑定/导入导出, IP名单与条目/导入导出/测试/访问日志/批量删除/按筛选批量清理/全部已读/公用名单绑定/公用名单选项 `ip-lists/options`, IPBox 查询与增删 `/servers/ipbox`, 用户/分组选项 `/servers/users/options`, `/servers/groups/options`, 统计指标/图表详情/数据), `/dns/*` (含集群/服务商/域名详情与问题修复, 域名/服务商选项, 服务商域名/类型筛选与最小 TTL, 域名关联节点与服务校验, 域名/子域名格式校验与删除引用保护, 集群 CNAME 更新, 问题域名同步, 节点解析修改, 任务检查/清空/删除), `/users/*` (含功能权限, 审核, AccessKey, OTP 二维码, 选项 `/users/options`), `/admins/*` (含 AccessKey, OTP 二维码, 选项 `/admins/options`), `/logs/*` (含日志查询/导出/设置与清理), `/db/*` (含数据表清理与日志), `/settings/*` (含服务器/登录/数据库配置与清理策略, 版本检查与安装升级, 迁移向导, API节点详情/安装/日志/升级/升级检查/方法耗时统计/证书选项/结构化监听证书配置, 语言切换, XFF 提示关闭, 系统配置读写), `/recover/*` (含恢复模式 API 节点验证与地址修改), `/ui/options/*` (国家/省份/运营商/城市/事件级别选项), `/files/*` 与 `/ui/image/*` 文件读取, `/ui/theme` 与 `/ui/theme/switch` 主题读取与切换, `/ui/tips/:code` 与 `/ui/tips/:code/hide` 旧提示系统 `tip.cache.json` 持久化(兼容 `/ui/showTip`, `/ui/hideTip`), `/ui/download` 下载; 登录会话复用 `geadsid` Cookie 与 `edgeLoginSessions`, 并按模块权限校验; 删除接口检查集群/分组/区域/SSH 认证/证书/ACME/缓存策略/WAF 策略/API 节点引用, 网站与集群接口校验域名重复/CNAME 格式长度唯一性/HTTPS 端口范围与冲突, 系统设置接口校验 HTTPS 证书/确认密码/UI 字段保留/ACME/缓存 key.

## 文档约定

- 被移除的功能、开关和实现不写入 `AGENTS.md`.
