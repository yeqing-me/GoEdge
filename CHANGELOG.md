# Changelog

## v0.0.4-rc.1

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
