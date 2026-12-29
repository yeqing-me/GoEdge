# Changelog

## v0.0.5

- 节点创建向导调整为 `1. 填写节点信息`, `2. 安装节点`, `3. 完成`, 第 1 步直接展示 SSH 配置, SSH 主机地址, 端口和登录认证均为必填, 端口默认填入 22.
- 第 2 步通过第 1 步的 SSH 连接信息扫描并展示节点 CPU, 内存与 Swap, 硬盘, 系统, 到主控 gRPC 的网络延迟, IPv4/IPv6 支持, TCP 拥塞算法和时间同步信息, 下方提供远程安装和手动安装按钮.
- 手动安装跳转到节点安装页面.
- 非 Debian 系统提示推荐使用 Debian, 时间存在偏差时标红显示.
- 未配置 Swap 时内存信息不再显示 Swap.
- 节点详情页增加节点信息展示, 并复用节点检查表格组件.
- 新增集群基础设置 `自动启用BBR`（默认启用）, 由边缘节点自动配置 `bbr` 拥塞控制算法和 `fq` 队列.
- `自动同步节点时钟` 开启时由节点自动安装并配置 `chrony` 定期同步, 同时将系统时区设置为集群时区; 关闭后已有 `chrony` 配置保持不变.
- 修复节点 CPU 型号解析误将 `/proc/cpuinfo` 中的 `model` 字段当作型号显示为数字的问题.
- 在 `Admin/web` 新增基于 pnpm + React + TypeScript + Vite + Tailwind CSS + shadcn/ui + `@cloudflare/kumo` 的控制台前端工程, 提供登录和仪表盘页面, 开发期通过 Vite 代理访问 Admin 后端, 支持 `pnpm dev --backend <url>` 指定后端地址, 不参与发布构建.
- Admin 新增基于 Gin 的 `/api/v1` JSON API, 统一 JSON 响应格式, 提供健康检查, 系统状态, 登录与 OTP 校验, 登出, 当前用户和仪表盘接口, 并复用现有登录会话.

## v0.0.4

- 引入 OpenFlare 的 `dns/` 组件, 保留原作者提交记录.
- README 增加 OpenFlare DNS 致谢与 AGPL-3.0-only 许可说明, 添加 `dns/LICENSE`.

## v0.0.3

- 移除社区版中的 Plus 占位实现与空代理入口.
- 移除过时缓存功能及其配置项.
- 清理高防 IP 相关残留字段, 数据表, RPC 定义与语言资源.
- 开放健康检查按 IP 上下线, 移除相关 Plus 提示文案.
- 删除无实现的计费, 工单, 文章, 脚本, 访问日志策略等残留模型与接口定义.
- 新增 `todo.md`, 记录有源码但被禁用或不完整的功能及可优先补完的改动.
- 修复安装向导 MySQL 探测在 Docker 网段地址经代理路由时请求超时的问题.
- 新增根目录 `install-mysql.sh`, 直接从 MySQL 官网和 CDN 下载最新 LTS 版本并安装到 `/usr/local/mysql`; 安装向导方法一改用仓库脚本, 本机自动安装同步改为最新 LTS 版本.
- 修复本机自动安装 MySQL 在 Debian 13 等系统上因 `libaio1`/`libncurses5` 包名变化导致依赖安装失败的问题.
- 修复 Debian 13 上 `libaio1t64` 只提供 `libaio.so.1t64` 导致 MySQL 找不到 `libaio.so.1` 的问题, 自动创建兼容软链接.
- 修复本机自动安装 MySQL 时临时目录与目标目录跨文件系统导致移动失败的问题.

## v0.0.2

- Admin 更新检查、定时检查和 `edge-admin upgrade` 改为读取 GitHub Releases.
- Admin 界面移除底部开源信息栏及相关显示开关.
