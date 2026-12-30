# 旧前端功能对照清单

本清单对比 `Admin/web/views` 与 `Admin/internal/web/actions/default` 中的旧页面和动作, 记录新前端 `Admin/web/src` 中的路由, 页面组件与 `/api/v1` 接口覆盖情况. 旧版弹窗和二级弹出页统一合并为新前端的表单弹窗, 详情侧边栏或配置区块.

## 1. 基础与全局

| 旧 views/actions | 新路由/页面 | 新 API | 状态 |
| --- | --- | --- | --- |
| `login/` | `/login` `LoginPage.tsx` | `/auth/login`, `/auth/otp`, `/auth/logout` | 已覆盖 |
| `setup/`, `setup/confirm/`, `setup/mysql/` | `/setup` `SetupPage.tsx` 5 步向导; `/setup/confirm` `SetupConfirmPage.tsx` | `/setup/status`, `/setup/detect-db`, `/setup/validate-db`, `/setup/validate-db-config`, `/setup/check-local-ip`, `/setup/validate-api`, `/setup/validate-admin`, `/setup/install`, `/setup/install-status`, `/setup/confirm`, `/setup/mysql/install`, `/setup/mysql/install-logs`, `/setup/mysql/install-status` | 已覆盖, 支持 MySQL 自动安装与日志进度 |
| `recover/` | `/recover` `RecoverPage.tsx` | `/recover/status`, `/recover/validate-api`, `/recover/update-hosts` | 已覆盖 |
| `dashboard/`, `settings/security/dismissXFFPrompt` | `/dashboard` `DashboardPage.tsx` | `/dashboard`, `/dashboard/restart-local-api`, `/settings/security/dismiss-xff-prompt` | 已覆盖, 反向代理提示可关闭 |
| `messages/` | `/messages` `MessagesPage.tsx` | `/messages`, `/messages/badge`, `/messages/read`, `/messages/read-all` | 已覆盖 |
| `about/` | `/about` `AboutPage.tsx` | `/system/status` | 已覆盖 |
| `ui/theme.go` | 顶栏主题色调色盘 | `/ui/theme`, `/ui/theme/switch` | 已覆盖 |

## 2. 网站服务

| 旧 views/actions | 新路由/页面 | 新 API | 状态 |
| --- | --- | --- | --- |
| `servers/index.html`, `servers/create.go`, `servers/deleteServers.go` | `/servers`, `/servers/create` `ServersPage.tsx`, `ServerCreatePage.tsx` | `/servers`, `/servers/delete-batch`, `/servers/nearby`, `/servers/:serverId` | 已覆盖, 支持批量删除 |
| `servers/server/index.html` | `/servers/:serverId` `ServerOverviewPage.tsx` | `/servers/:serverId` | 已覆盖 |
| `servers/server/settings/index.go` | `/servers/:serverId/settings/basic` `ServerSettingsPage.tsx` | `/servers/:serverId/basic` | 已覆盖 |
| `servers/server/settings/serverNames/` | `/servers/:serverId/settings/domains` | `/servers/:serverId/domains` | 已覆盖 |
| `servers/server/settings/dns/` | `/servers/:serverId/settings/dns` | `/servers/:serverId/settings/dns` | 已覆盖 |
| `servers/server/settings/http/` | `/servers/:serverId/settings/http` | `/servers/:serverId/settings/http` | 已覆盖 |
| `servers/server/settings/https/`, `https/requestCertPopup` | `/servers/:serverId/settings/https` | `/servers/:serverId/settings/https`, `/servers/:serverId/https/cert-request` | 已覆盖 |
| `servers/server/settings/tcp/`, `tls/`, `udp/`, `unix/` | `/servers/:serverId/settings/tcp`, `tls`, `udp`, `unix` | `/servers/:serverId/settings/tcp`, `tls`, `udp`, `unix` | 已覆盖, Unix 为旧占位页 |
| `servers/server/settings/traffic/` | `/servers/:serverId/settings/traffic` | `/servers/:serverId/settings/traffic` | 已覆盖 |
| `servers/server/settings/reverseProxy/`, `origins/`, `detectHTTPS`, `updateIsOn` | `/servers/:serverId/settings/reverseProxy` | `/servers/:serverId/settings/reverseProxy`, `/servers/:serverId/origins`, `/origins/detect-https`, `/origins/:originId/on` | 已覆盖 |
| `servers/server/settings/waf/*` (groups, group, ipadmin countries/provinces/providers/allow/deny/grey/test) | `/servers/:serverId/settings/waf`, `/servers/:serverId/waf/groups`, `/servers/:serverId/waf/groups/:wafGroupId`, `/servers/:serverId/waf/ipadmin`, `/servers/:serverId/waf/ip-lists/:type` `ServerWAFPages.tsx` | `/servers/:serverId/waf-policy`, `/servers/:serverId/waf-ip-lists/:type` + WAF 策略/名单接口 | 已覆盖, 网站级 WAF 规则分组与 IP 管理入口 |
| `servers/server/settings/locations/` | `/servers/:serverId/settings/locations`, `/servers/:serverId/locations/:locationId/settings/:section` `LocationSettingsPage.tsx` | `/servers/:serverId/locations/*`, `/servers/:serverId/locations/:locationId/settings/*` | 已覆盖 |
| `servers/server/settings/conds/` | 条件编辑组件 `CondsEditor.tsx`, `/servers/:serverId/settings/conds` | `/servers/conds/options`, `/servers/conds/validate` | 已覆盖 |
| `servers/server/settings/redirects/`, `rewrite/` | `/servers/:serverId/settings/redirects`, `rewrite` | `/servers/:serverId/settings/redirects`, `rewrite` | 已覆盖, 条件由条件编辑器编辑 |
| `servers/server/settings/pages/`, `web/`, `stat/`, `accessLog/`, `compression/`, `referers/`, `userAgent/`, `remoteAddr/`, `requestLimit/`, `charset/`, `webp/`, `waf/`, `access/`, `websocket/`, `fastcgi/`, `headers/`, `common/` | `/servers/:serverId/settings/:section` `ServerSettingsPage.tsx`, `WebAccessPagesSections.tsx`, `ServerWAFPages.tsx` | `/servers/:serverId/settings/:section`, `/servers/:serverId/settings/access/policies/*`, `/servers/:serverId/settings/pages/items/*`, `/servers/:serverId/headers/*` | 已覆盖, 认证策略与页面提供独立弹窗 CRUD |
| `servers/server/settings/cache/`, `cache/purge`, `cache/fetch` | `/servers/:serverId/settings/cache`, `cachePurge`, `cacheFetch` | `/servers/:serverId/settings/cache`, `/servers/:serverId/cache/purge`, `/servers/:serverId/cache/fetch` | 已覆盖 |
| `servers/server/delete/` | `/servers/:serverId/settings/delete` | `DELETE /servers/:serverId` | 已覆盖 |
| `servers/server/log/`, `servers/logs/` | `/servers/logs`, `/servers/:serverId/logs`, `/servers/logs/settings` `AccessLogsPage.tsx`, `AccessLogSettingsPage.tsx` | `/servers/logs`, `/servers/logs/settings`, `/servers/logs/has-logs`, `/servers/logs/partitions`, `/servers/logs/detail` | 已覆盖, 支持日志详情弹窗 |
| `servers/server/stat/` | `/servers/:serverId/stats/:section` `ServerStatsPage.tsx` | `/servers/:serverId/stats` | 已覆盖 |
| `servers/groups/`, `groups/group/settings/*` | `/servers/groups`, `/servers/groups/:groupId`, `/servers/groups/:groupId/settings/:section` `ServerGroupsPage.tsx`, `ServerGroupDetailPage.tsx` | `/servers/groups/*`, `/servers/groups/:groupId/reverse-proxy/:protocol` | 已覆盖 |
| `servers/groups/group/settings/waf/*` | `/servers/groups/:groupId/settings/waf` 以及分组 WAF 页面 `/servers/groups/:groupId/waf/groups`, `/servers/groups/:groupId/waf/groups/:wafGroupId`, `/servers/groups/:groupId/waf/ipadmin`, `/servers/groups/:groupId/waf/ipadmin/:ipSection` | `/servers/waf-policies/:policyId/groups/*`, `/servers/waf-policies/:policyId/ipadmin/*` | 已覆盖, 保持分组上下文侧边栏 |
| `servers/groups/group/settings/cache/purge`, `fetch` | `/servers/groups/:groupId/settings/cachePurge`, `cacheFetch` | `/servers/groups/:groupId/cache/purge`, `/servers/groups/:groupId/cache/fetch` | 已覆盖 |
| `servers/certs/`, `certs/acme/*`, `certs/ocsp/*`, `certs/uploadPopup`, `uploadBatchPopup`, `updatePopup`, `downloadCert`, `downloadKey`, `downloadZip` | `/servers/certs`, `/servers/certs/:certId`, `/servers/certs/acme`, `acme/users`, `acme/accounts`, `/servers/certs/ocsp` `CertsPage.tsx`, `CertDetailPage.tsx`, `AcmePages.tsx` | `/servers/certs/*`, `/servers/certs/:certId/download/cert|key|zip`, `/servers/certs/acme/*`, `/servers/certs/ocsp/*` | 已覆盖 |
| `servers/components/cache/*`, `batch/*` | `/servers/components/cache`, `/servers/components/cache/:policyId/:section`, `/servers/components/cache/batch`, `/servers/components/cache/batch/tasks/:taskId` `CachePoliciesPage.tsx`, `CachePolicyDetailPage.tsx`, `CacheBatchPage.tsx`, `CacheTaskDetailPage.tsx` | `/servers/cache-policies/*`, `/servers/cache-tasks/*` | 已覆盖 |
| `servers/components/waf/*`, `waf/group`, `waf/groups`, `waf/ipadmin/*` (国家/地区, 省份, 运营商, 白/黑/灰名单, IP 检查), `testRegexp`, `sortGroups`, `sortSets`, `updateSetPopup`, `updateGroupPopup`, `upgradeTemplate` | `/servers/components/waf`, `/servers/components/waf/:policyId/:section`, `/servers/components/waf/:policyId/ipadmin/:ipSection`, `/servers/components/waf/:policyId/groups/:groupId` `WAFPoliciesPage.tsx`, `WAFPolicyDetailPage.tsx`, `WAFGroupDetailPage.tsx` | `/servers/waf-policies/*`, `/servers/waf-policies/rule-options`, `/servers/waf-policies/test-regexp`, `/servers/waf-policies/:policyId/upgrade-template`, `/servers/waf-policies/:policyId/groups/sort`, `/servers/waf-policies/:policyId/groups/:groupId/sets/sort` | 已覆盖, 规则集支持规则与动作编辑, IP 管理拆分为独立子页 |
| `servers/components/log/index.html` | 旧版占位页 | 无 | 旧版未开放 |
| `servers/metrics/`, `metrics/charts/*` | `/servers/metrics`, `/servers/metrics/:itemId/:section`, `/servers/metrics/:itemId/charts/:chartId` `MetricsPage.tsx`, `MetricDetailPage.tsx`, `MetricChartDetailPage.tsx` | `/servers/metrics/*` | 已覆盖 |
| `servers/iplists/`, `items`, `list`, `test`, `import`, `export`, `accessLogsPopup`, `bindHTTPFirewallPopup`, `readAll`, `deleteItems`, `deleteCount` | `/servers/iplists`, `/servers/iplists/:listId/:section`, `/servers/iplists/:listId/items/:itemId/logs` `IPListsPage.tsx`, `IPListDetailPage.tsx` | `/servers/ip-lists/*`, `/servers/ip-lists/items/:itemId/access-logs`, `/servers/ip-lists/read-all`, `/servers/ip-lists/:listId/items/delete-count`, `/servers/waf-policies/:policyId/ipadmin/public-lists` | 已覆盖 |
| `servers/ipbox/` | 访问日志点击 IP 打开 IPBox 弹窗 `IPBoxDialog.tsx` | `/servers/ipbox`, `/servers/ipbox/add`, `/servers/ipbox/delete` | 已覆盖 |

## 3. 边缘节点

| 旧 views/actions | 新路由/页面 | 新 API | 状态 |
| --- | --- | --- | --- |
| `clusters/index.html`, `clusters/create.html`, `pin.go`, `options.go`, `nodeOptions.go`, `selectPopup.go` | `/clusters` `ClustersPage.tsx` | `/clusters`, `/clusters/options`, `/clusters/:clusterId/pinned`, `/clusters/:clusterId/node-options`, `/clusters/:clusterId/group-options`, `/clusters/regions/options` | 已覆盖, 支持置顶与选项接口 |
| `clusters/cluster/index.html`, `nodes`, `createNode`, `createBatch`, `installManual`, `installNodes`, `installRemote`, `upgradeRemote`, `delete`, `downloadInstaller`, `suggestLoginPorts` | `/clusters/:clusterId`, `/clusters/:clusterId/nodes/create` `ClusterDetailPage.tsx`, `NodeCreateWizardPage.tsx` | `/clusters/:clusterId/*`, `/clusters/:clusterId/nodes/inspect`, `/nodes/batch`, `/install`, `/install-status`, `/clusters/installers`, `/clusters/download-installer`, `/clusters/suggest-login-ports` | 已覆盖, 支持批量创建与安装包下载 |
| `clusters/cluster/node/*` (`status`, `up`, `uninstall`, `syncDomain`, `updateIsOn`, `updateInstallStatus`, `start`, `stop`, `install`) | `/clusters/:clusterId/nodes/:nodeId`, `install`, `logs`, `settings/:section` `NodeDetailPage.tsx`, `NodeLogsPage.tsx`, `NodeSettingsPage.tsx` | `/clusters/:clusterId/nodes/:nodeId/status`, `/on`, `/up`, `/uninstall`, `/installed`, `/sync-domain`, `/start`, `/stop`, `/install`, `/install-status` | 已覆盖 |
| `clusters/cluster/settings/*` | `/clusters/:clusterId/settings/:section` `ClusterSettingsPage.tsx` | `/clusters/:clusterId/settings/:section`, `/health/run`, `/ddosProtectionStatus`, `/serviceStatus`, `/firewall-actions/*` | 已覆盖 |
| `clusters/cluster/groups/*` | 集群详情节点分组页签 | `/clusters/:clusterId/groups/*`, `/clusters/:clusterId/groups/sort` | 已覆盖 |
| `clusters/regions/*` | `/clusters/regions`, `/clusters/regions/:regionId/nodes` `RegionsPage.tsx`, `RegionNodesPage` | `/clusters/regions/*`, `/clusters/regions/sort` | 已覆盖 |
| `clusters/grants/*` | `/clusters/grants`, `/clusters/grants/:grantId`, `/clusters/grants/:grantId/test` `GrantsPage.tsx`, `GrantDetailPage` | `/clusters/grants/*` | 已覆盖 |
| `clusters/logs/*` (`index`, `fix`, `fixAll`, `readLogs`, `readAllLogs`, `deleteAll`) | `/clusters/logs`, `/clusters/:clusterId/nodes/:nodeId/logs` `NodeLogsPage.tsx` | `/clusters/logs`, `/clusters/logs/fix`, `/clusters/logs/read`, `/clusters/logs/read-all`, `/clusters/logs/delete` | 已覆盖, 支持已读, 修复与按关键词删除 |
| `clusters/tasks/*` (`listPopup`, `check`, `delete`, `deleteAll`, `deleteBatch`) | `/clusters/tasks`, `/clusters/tasks/:taskId` `NodeTasksPage.tsx`, `NodeTaskDetailPage` | `/clusters/tasks/*`, `/clusters/tasks/check`, `/clusters/tasks/delete-all`, `/clusters/tasks/delete-batch` | 已覆盖, 支持批量与清空 |

## 4. DNS

| 旧 views/actions | 新路由/页面 | 新 API | 状态 |
| --- | --- | --- | --- |
| `dns/index.html`, `updateClusterPopup` | `/dns` `DNSClustersPage.tsx` | `/dns/clusters`, `/dns/clusters/:clusterId` | 已覆盖 |
| `dns/clusters/cluster.html`, `sync` | `/dns/clusters/:clusterId` `DNSClusterDetailPage` | `/dns/clusters/:clusterId`, `/sync` | 已覆盖 |
| `dns/providers/*` | `/dns/providers`, `/dns/providers/:providerId` `DNSProvidersPage.tsx`, `DNSProviderDetailPage` | `/dns/providers/*` | 已覆盖 |
| `dns/domains/*` (`clustersPopup`, `nodesPopup`, `routesPopup`, `serversPopup`, `selectPopup`, `updatePopup`) | `/dns/domains/:domainId` `DNSDomainDetailPage` | `/dns/domains/*`, `/dns/domains/:domainId/servers`, `/dns/domains/:domainId/nodes`, `/dns/domain-options`, `/dns/provider-options` | 已覆盖 |
| `dns/issues/*` (`index`, `syncDomain`, `updateNodePopup`) | `/dns/issues` `DNSIssuesPage.tsx` | `/dns/issues`, `/dns/issues/sync-domain`, `/dns/issues/node-dns` | 已覆盖 |
| `dns/tasks/*` (`listPopup`, `check`, `delete`, `deleteAll`) | `/dns/tasks` `DNSTasksPage.tsx` | `/dns/tasks/*`, `/dns/tasks/check`, `/dns/tasks/delete-all` | 已覆盖, 支持清空 |

## 5. 用户, 管理员, 日志, 数据库

| 旧 views/actions | 新路由/页面 | 新 API | 状态 |
| --- | --- | --- | --- |
| `users/index`, `createPopup`, `update`, `delete`, `verifyPopup` | `/users`, `/users/:userId`, `/users/:userId/update` `UsersPage.tsx`, `UserDetailPage.tsx` | `/users/*` | 已覆盖 |
| `users/features.html`, `users/accesskeys/*`, `users/otpQrcode.go` | `/users/:userId/features`, `/users/:userId/accesskeys` | `/users/:userId/features`, `/users/:userId/access-keys/*`, `/users/:userId/otp-qrcode` | 已覆盖 |
| `users/user.html`, `user/servers` | `/users/:userId`, `/users/:userId/servers` | `/users/:userId`, `/servers?userId=` | 已覆盖 |
| `admins/*`, `admins/accesskeys/*`, `admins/otpQrcode.go` | `/admins`, `/admins/:adminId/:section` `AdminsPage.tsx`, `AdminDetailPage.tsx` | `/admins/*`, `/admins/:adminId/otp-qrcode` | 已覆盖 |
| `log/index`, `clean`, `settings`, `delete`, `exportExcel` | `/log`, `/log/settings`, `/log/clean` `AuditLogsPage.tsx`, `LogExtrasPages.tsx` | `/logs`, `/logs/export`, `/logs/settings`, `/logs/size`, `/logs/clean`, `/logs/clean-all`, `DELETE /logs/:logId` | 已覆盖 |
| `db/index`, `node`, `createPopup`, `update`, `status`, `clean`, `logs`, `deleteTable`, `truncateTable` | `/db`, `/db/:nodeId/:section` `DBNodesPage.tsx`, `DBNodeDetailPage.tsx` | `/db/*`, `/db/:nodeId/tables/:table/clean`, `DELETE /db/:nodeId/tables/:table` | 已覆盖 |
| `nodes/ipAddresses/*` | `/clusters/:clusterId/nodes/:nodeId` IP 地址管理 | `/clusters/:clusterId/nodes/:nodeId/ip-addresses/*` | 已覆盖 |

## 6. 系统设置

| 旧 views/actions | 新路由/页面 | 新 API | 状态 |
| --- | --- | --- | --- |
| `settings/index.html`, `ui`, `profile`, `security`, `lang/switch` | `/settings`, `/settings/ui`, `/settings/security`, `/settings/updates`, `/settings?tab=security` `SettingsPage.tsx`, 顶部 Tab `SettingsTopTabs.tsx`; `/profile` `ProfilePage.tsx` | `/settings/ui`, `/settings/security`, `/settings/security/dismiss-xff-prompt`, `/settings/profile`, `/settings/lang/switch` | 已覆盖 |
| `settings/updates`, `update`, `ignoreVersion`, `resetIgnoredVersion`, `upgrade` | `/settings/updates` `SettingsPage.tsx` | `/settings/updates`, `/updates/check`, `/updates/ignore`, `/updates/reset-ignored`, `/updates/upgrade` | 已覆盖 |
| `settings/server/*` | `/settings/server` `SettingsResourcesPages.tsx` | `/settings/server`, `/settings/server/http`, `/settings/server/https` | 已覆盖 |
| `settings/login/*` | `/settings/login` `SettingsResourcesPages.tsx` | `/settings/login` | 已覆盖 |
| `settings/database/*`, `clean`, `cleanSetting`, `update` | `/settings/database`, `/settings/database/clean`, `/settings/database/clean-setting` | `/settings/database/*`, `/settings/database/tables/*` | 已覆盖 |
| `settings/transfer/*` | `/settings/transfer` `SettingsTransferPage.tsx` | `/settings/transfer/validate-api`, `/update-hosts`, `/stat-nodes`, `/upgrade-nodes` | 已覆盖 |
| `settings/api/*`, `node/*`, `methodStats` | `/settings/api`, `/settings/api/nodes/:nodeId/:section`, `/settings/api/method-stats` `APINodesPage.tsx`, `APINodeDetailPage.tsx` | `/settings/api-nodes/*`, `/settings/api/method-stats` | 已覆盖 |
| `settings/upgrade/` | `/settings/upgrade` | 旧版占位页 | 保留占位 |
| `settings/backup/` | `/settings/backup` | 旧版未启用 | 保留占位 |

## 7. 说明

- 旧弹窗类页面 `createPopup`, `updatePopup`, `selectPopup` 均并入对应新详情页或列表页的表单弹窗.
- 旧 `server/settings/conds` 作为通用条件弹窗并入 `CondsEditor`, 用于重定向, 重写规则与路由规则.
- 旧 `servers/components/log` 与 `settings/backup` 原本为未启用占位页, 新前端保留对应说明.
- 所有分组 WAF 页面保持在 `/servers/groups/:groupId/waf/*` 分组路由下, 使用分组上下文侧边栏并复用 WAF 策略数据.
- 系统设置左侧栏仅保留 `基础设置` 和 `高级设置` 两个入口, 基础设置使用顶部 Tab 切换 Web服务/管理界面设置/安全设置/检查更新/登录设置, 高级设置使用顶部 Tab 切换数据库/API节点/日志数据库/迁移; API 节点详情和数据库节点详情同样使用顶部 Tab, 设置区不显示二级侧边栏; 个人资料独立为 `/profile` 页面, 旧 `/settings/profile` 重定向至 `/profile`.
- 第 8 节按旧 actions `.go` 文件逐项给出映射, 共 747 条; 旧弹窗和二级流程以新弹窗, 配置区块或对应接口覆盖. 迁移确认, MySQL 自动安装日志, 主题切换, 认证策略与页面编辑, 网站级 WAF 入口均已提供实际页面或接口.

## 8. 旧 actions 文件逐项对照

以下按 `Admin/internal/web/actions/default` 下全部 747 个旧 action `.go` 文件逐项列出新接口, 页面或归类. `内部支撑` 表示旧版初始化, 路由注册, 工具函数, 构建扩展文件或重构后的组件库; `旧版占位` 表示旧版原本未启用或仅占位.

当前逐项状态统计: 已覆盖, 内部支撑与旧版占位之外无未完成条目; 旧弹窗和二级流程均已有对应新弹窗, 表单区块或接口. 已按 `web-todo.md` 逐项复核字段, 筛选, 校验, 排序, 删除引用保护和交互覆盖.

| 旧 action 文件 | 新路由/页面/API 或归类 | 状态 |
| --- | --- | --- |
| `about/init.go` | 内部初始化 | 内部支撑 |
| `about/qq.go` | `/about` AboutPage.tsx | 已覆盖 |
| `admins/accesskeys/createPopup.go` | `POST /api/v1/admins/:adminId/access-keys` | 已覆盖 |
| `admins/accesskeys/delete.go` | `DELETE /api/v1/admins/:adminId/access-keys/:keyId` | 已覆盖 |
| `admins/accesskeys/index.go` | `/admins/:adminId/accesskeys` + `/api/v1/admins/:adminId/access-keys` | 已覆盖 |
| `admins/accesskeys/updateIsOn.go` | `PUT /api/v1/admins/:adminId/access-keys/:keyId` | 已覆盖 |
| `admins/admin.go` | `/admins/:adminId` AdminDetailPage.tsx, `GET /api/v1/admins/:adminId` | 已覆盖 |
| `admins/adminutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `admins/createPopup.go` | `POST /api/v1/admins` + 创建管理员弹窗 | 已覆盖 |
| `admins/delete.go` | `DELETE /api/v1/admins/:adminId` | 已覆盖 |
| `admins/index.go` | `/admins` AdminsPage.tsx, `/api/v1/admins` | 已覆盖 |
| `admins/init.go` | 内部初始化/工具 | 内部支撑 |
| `admins/options.go` | `GET/POST /api/v1/admins/options` 列表选项 | 已覆盖 |
| `admins/otpQrcode.go` | `GET /api/v1/admins/:adminId/otp-qrcode` | 已覆盖 |
| `admins/update.go` | `PUT /api/v1/admins/:adminId` | 已覆盖 |
| `clusters/cluster/createBatch.go` | `POST /api/v1/clusters/:clusterId/nodes/batch` + ClusterDetailPage 批量创建弹窗 | 已覆盖 |
| `clusters/cluster/createNode.go` | `/clusters/:clusterId/nodes/create` NodeCreateWizardPage.tsx | 已覆盖 |
| `clusters/cluster/createNodeInstall.go` | `/clusters/:clusterId/nodes/create` 安装步骤 + `POST /nodes/:nodeId/install` | 已覆盖 |
| `clusters/cluster/delete.go` | `DELETE /api/v1/clusters/:clusterId` | 已覆盖 |
| `clusters/cluster/downloadInstaller.go` | `GET /api/v1/clusters/download-installer?name=` | 已覆盖 |
| `clusters/cluster/groups/createPopup.go` | `POST /api/v1/clusters/:clusterId/groups` | 已覆盖 |
| `clusters/cluster/groups/delete.go` | `DELETE /api/v1/clusters/:clusterId/groups/:groupId` | 已覆盖 |
| `clusters/cluster/groups/index.go` | `/clusters/:clusterId` 节点分组页签, `GET /api/v1/clusters/:clusterId/groups` | 已覆盖 |
| `clusters/cluster/groups/selectPopup.go` | `GET /api/v1/clusters/:clusterId/group-options` + Select 组件 | 已覆盖 |
| `clusters/cluster/groups/sort.go` | `POST /api/v1/clusters/:clusterId/groups/sort` | 已覆盖 |
| `clusters/cluster/groups/updatePopup.go` | `PUT /api/v1/clusters/:clusterId/groups/:groupId` + ClusterDetailPage 分组编辑弹窗 | 已覆盖 |
| `clusters/cluster/index.go` | `/clusters/:clusterId` ClusterDetailPage.tsx, `GET /api/v1/clusters/:clusterId` | 已覆盖 |
| `clusters/cluster/init.go` | 内部初始化/工具 | 内部支撑 |
| `clusters/cluster/inspectNode.go` | `POST /api/v1/clusters/:clusterId/nodes/inspect` + NodeInspectInfo | 已覆盖 |
| `clusters/cluster/installManual.go` | 节点详情安装页手动安装配置 + `GET /clusters/installers` | 已覆盖 |
| `clusters/cluster/installNodes.go` | 节点创建向导安装步骤 (手动注册配置) | 已覆盖 |
| `clusters/cluster/installRemote.go` | `POST /api/v1/clusters/:clusterId/nodes/:nodeId/install` + NodeDetailPage 安装页 | 已覆盖 |
| `clusters/cluster/installStatus.go` | `GET /api/v1/clusters/:clusterId/nodes/:nodeId/install-status` | 已覆盖 |
| `clusters/cluster/node/detail.go` | `/clusters/:clusterId/nodes/:nodeId` NodeDetailPage.tsx, `GET /api/v1/clusters/:clusterId/nodes/:nodeId` | 已覆盖 |
| `clusters/cluster/node/index.go` | 节点详情重定向 `/clusters/:clusterId/nodes/:nodeId` | 已覆盖 |
| `clusters/cluster/node/install.go` | NodeDetailPage 安装页 + `POST /nodes/:nodeId/install` | 已覆盖 |
| `clusters/cluster/node/logs.go` | `/clusters/:clusterId/nodes/:nodeId/logs` NodeLogsPage.tsx | 已覆盖 |
| `clusters/cluster/node/nodeutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `clusters/cluster/node/settings/cache/index.go` | `/clusters/:clusterId/nodes/:nodeId/settings/cache` | 已覆盖 |
| `clusters/cluster/node/settings/ddos-protection/index.go` | `/clusters/:clusterId/nodes/:nodeId/settings/ddosProtection` | 已覆盖 |
| `clusters/cluster/node/settings/ddos-protection/status.go` | `GET /clusters/:clusterId/nodes/:nodeId/settings/ddosProtection` + 检查接口 | 已覆盖 |
| `clusters/cluster/node/settings/dns/index.go` | `/clusters/:clusterId/nodes/:nodeId/settings/dns` | 已覆盖 |
| `clusters/cluster/node/settings/ssh/index.go` | `/clusters/:clusterId/nodes/:nodeId/settings/ssh` | 已覆盖 |
| `clusters/cluster/node/settings/ssh/test.go` | NodeDetailPage 测试 SSH 连接按钮 + `POST /api/v1/clusters/grants/:grantId/test` | 已覆盖 |
| `clusters/cluster/node/settings/system/index.go` | `/clusters/:clusterId/nodes/:nodeId/settings/system` | 已覆盖 |
| `clusters/cluster/nodes.go` | `GET /api/v1/clusters/:clusterId/nodes` | 已覆盖 |
| `clusters/cluster/node/start.go` | `POST /api/v1/clusters/:clusterId/nodes/:nodeId/start` | 已覆盖 |
| `clusters/cluster/node/status.go` | `GET /api/v1/clusters/:clusterId/nodes/:nodeId/status` | 已覆盖 |
| `clusters/cluster/node/stop.go` | `POST /api/v1/clusters/:clusterId/nodes/:nodeId/stop` | 已覆盖 |
| `clusters/cluster/node/syncDomain.go` | `POST /api/v1/clusters/:clusterId/nodes/:nodeId/sync-domain` + NodeSettingsPage DNS 同步线路 | 已覆盖 |
| `clusters/cluster/node/uninstall.go` | `POST /api/v1/clusters/:clusterId/nodes/:nodeId/uninstall` | 已覆盖 |
| `clusters/cluster/node/updateDNSPopup.go` | NodeSettingsPage DNS 设置 + `PUT /settings/dns` | 已覆盖 |
| `clusters/cluster/node/update.go` | `PUT /api/v1/clusters/:clusterId/nodes/:nodeId` | 已覆盖 |
| `clusters/cluster/node/update_hook.go` | `PUT /api/v1/clusters/:clusterId/nodes/:nodeId` | 已覆盖 |
| `clusters/cluster/node/updateInstallStatus.go` | `PUT /api/v1/clusters/:clusterId/nodes/:nodeId/installed` | 已覆盖 |
| `clusters/cluster/node/updateIsOn.go` | `PUT /api/v1/clusters/:clusterId/nodes/:nodeId/on` + 基础设置 | 已覆盖 |
| `clusters/cluster/node/up.go` | `POST /api/v1/clusters/:clusterId/nodes/:nodeId/up` | 已覆盖 |
| `clusters/cluster/settings/cache/index.go` | `/clusters/:clusterId/settings/cache` | 已覆盖 |
| `clusters/cluster/settings/ddos-protection/index.go` | `/clusters/:clusterId/settings/ddosProtection` | 已覆盖 |
| `clusters/cluster/settings/ddos-protection/status.go` | `POST /api/v1/clusters/:clusterId/settings/ddosProtectionStatus` | 已覆盖 |
| `clusters/cluster/settings/dns/index.go` | `/clusters/:clusterId/settings/dns` | 已覆盖 |
| `clusters/cluster/settings/dns/randomName.go` | `/clusters/:clusterId/settings/dns` 随机生成按钮 | 已覆盖 |
| `clusters/cluster/settings/dns/records.go` | `/clusters/:clusterId/settings/dnsRecords` | 已覆盖 |
| `clusters/cluster/settings/firewall-actions/createPopup.go` | `POST /api/v1/clusters/:clusterId/settings/firewall-actions` | 已覆盖 |
| `clusters/cluster/settings/firewall-actions/delete.go` | `DELETE /api/v1/clusters/:clusterId/settings/firewall-actions/:actionId` | 已覆盖 |
| `clusters/cluster/settings/firewall-actions/index.go` | `/clusters/:clusterId/settings/firewallAction` | 已覆盖 |
| `clusters/cluster/settings/firewall-actions/updatePopup.go` | `PUT /api/v1/clusters/:clusterId/settings/firewall-actions/:actionId` | 已覆盖 |
| `clusters/cluster/settings/global-server-config/index.go` | `/clusters/:clusterId/settings/globalServerConfig` | 已覆盖 |
| `clusters/cluster/settings/health/checkDomain.go` | `POST /api/v1/clusters/:clusterId/settings/health/run` | 已覆盖 |
| `clusters/cluster/settings/health/index.go` | `/clusters/:clusterId/settings/health` | 已覆盖 |
| `clusters/cluster/settings/health/runPopup.go` | `POST /api/v1/clusters/:clusterId/settings/health/run` | 已覆盖 |
| `clusters/cluster/settings/index.go` | `/clusters/:clusterId/settings/:section` ClusterSettingsPage.tsx | 已覆盖 |
| `clusters/cluster/settings/init.go` | 内部初始化/工具 | 内部支撑 |
| `clusters/cluster/settings/metrics/createPopup.go` | `POST /api/v1/clusters/:clusterId/settings/metrics/:itemId` | 已覆盖 |
| `clusters/cluster/settings/metrics/delete.go` | `DELETE /api/v1/clusters/:clusterId/settings/metrics/:itemId` | 已覆盖 |
| `clusters/cluster/settings/metrics/index.go` | `/clusters/:clusterId/settings/metrics` | 已覆盖 |
| `clusters/cluster/settings/services/index.go` | `/clusters/:clusterId/settings/service` | 已覆盖 |
| `clusters/cluster/settings/services/status.go` | `POST /api/v1/clusters/:clusterId/settings/serviceStatus` | 已覆盖 |
| `clusters/cluster/settings/waf/index.go` | `/clusters/:clusterId/settings/waf` | 已覆盖 |
| `clusters/cluster/settings/webp/index.go` | `/clusters/:clusterId/settings/webp` | 已覆盖 |
| `clusters/cluster/suggestLoginPorts.go` | `POST /api/v1/clusters/suggest-login-ports` + NodeDetailPage SSH 检测 | 已覆盖 |
| `clusters/cluster/updateNodeSSH.go` | `PUT /api/v1/clusters/:clusterId/nodes/:nodeId/ssh` | 已覆盖 |
| `clusters/cluster/upgradeRemote.go` | `POST /api/v1/clusters/:clusterId/nodes/:nodeId/upgrade` | 已覆盖 |
| `clusters/cluster/upgradeStatus.go` | `GET /api/v1/clusters/:clusterId/nodes/:nodeId/status` | 已覆盖 |
| `clusters/clusterutils/cluster_helper.go` | 内部初始化/工具 | 内部支撑 |
| `clusters/clusterutils/clusters_helper.go` | 内部初始化/工具 | 内部支撑 |
| `clusters/cluster/utils.go` | 内部工具 | 内部支撑 |
| `clusters/clusterutils/installer.go` | 内部初始化/工具 | 内部支撑 |
| `clusters/create.go` | `POST /api/v1/clusters` | 已覆盖 |
| `clusters/createNode.go` | `/clusters/:clusterId/nodes/create` NodeCreateWizardPage.tsx | 已覆盖 |
| `clusters/grants/create.go` | `POST /api/v1/clusters/grants` | 已覆盖 |
| `clusters/grants/createPopup.go` | `POST /api/v1/clusters/grants` | 已覆盖 |
| `clusters/grants/delete.go` | `DELETE /api/v1/clusters/grants/:grantId` | 已覆盖 |
| `clusters/grants/grant.go` | `/clusters/grants/:grantId` GrantDetailPage | 已覆盖 |
| `clusters/grants/grantutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `clusters/grants/index.go` | `/clusters/grants` GrantsPage.tsx, `GET /api/v1/clusters/grants` | 已覆盖 |
| `clusters/grants/init.go` | 内部初始化/工具 | 内部支撑 |
| `clusters/grants/selectPopup.go` | `GET/POST /api/v1/clusters/grants/options` + Select 组件 | 已覆盖 |
| `clusters/grants/test.go` | `POST /api/v1/clusters/grants/:grantId/test` | 已覆盖 |
| `clusters/grants/update.go` | `PUT /api/v1/clusters/grants/:grantId` | 已覆盖 |
| `clusters/grants/updatePopup.go` | `PUT /api/v1/clusters/grants/:grantId` | 已覆盖 |
| `clusters/index.go` | `/clusters` ClustersPage.tsx, `GET /api/v1/clusters` | 已覆盖 |
| `clusters/init.go` | 内部初始化/工具 | 内部支撑 |
| `clusters/logs/deleteAll.go` | `POST /api/v1/clusters/logs/delete` | 已覆盖 |
| `clusters/logs/fixAll.go` | `POST /api/v1/clusters/logs/fix` (空 ids) | 已覆盖 |
| `clusters/logs/fix.go` | `POST /api/v1/clusters/logs/fix` | 已覆盖 |
| `clusters/logs/index.go` | `/clusters/logs` NodeLogsPage.tsx, `GET /api/v1/clusters/logs` | 已覆盖 |
| `clusters/logs/init.go` | 内部初始化/工具 | 内部支撑 |
| `clusters/logs/readAllLogs.go` | `POST /api/v1/clusters/logs/read-all` | 已覆盖 |
| `clusters/logs/readLogs.go` | `POST /api/v1/clusters/logs/read` | 已覆盖 |
| `clusters/nodeOptions.go` | `GET /api/v1/clusters/:clusterId/node-options` | 已覆盖 |
| `clusters/nodes.go` | `GET /api/v1/clusters/:clusterId/nodes` | 已覆盖 |
| `clusters/options.go` | `GET /api/v1/clusters/options` | 已覆盖 |
| `clusters/pin.go` | `PUT /api/v1/clusters/:clusterId/pinned` | 已覆盖 |
| `clusters/regions/createPopup.go` | `POST /api/v1/clusters/regions` | 已覆盖 |
| `clusters/regions/delete.go` | `DELETE /api/v1/clusters/regions/:regionId` | 已覆盖 |
| `clusters/regions/index.go` | `/clusters/regions` RegionsPage.tsx, `GET /api/v1/clusters/regions` | 已覆盖 |
| `clusters/regions/init.go` | 内部初始化/工具 | 内部支撑 |
| `clusters/regions/nodes.go` | `/clusters/regions/:regionId/nodes` RegionNodesPage, `GET /api/v1/clusters/regions/:regionId/nodes` | 已覆盖 |
| `clusters/regions/selectPopup.go` | `GET /api/v1/clusters/regions/options` | 已覆盖 |
| `clusters/regions/sort.go` | `POST /api/v1/clusters/regions/sort` | 已覆盖 |
| `clusters/regions/updateNodeRegionPopup.go` | `PUT /api/v1/clusters/regions/nodes/:nodeId` | 已覆盖 |
| `clusters/regions/updatePopup.go` | `PUT /api/v1/clusters/regions/:regionId` | 已覆盖 |
| `clusters/selectPopup.go` | `GET /api/v1/clusters/options` + Select 组件 | 已覆盖 |
| `clusters/tasks/check.go` | `POST /api/v1/clusters/tasks/check` | 已覆盖 |
| `clusters/tasks/deleteAll.go` | `POST /api/v1/clusters/tasks/delete-all` | 已覆盖 |
| `clusters/tasks/deleteBatch.go` | `POST /api/v1/clusters/tasks/delete-batch` | 已覆盖 |
| `clusters/tasks/delete.go` | `DELETE /api/v1/clusters/tasks/:taskId` | 已覆盖 |
| `clusters/tasks/init.go` | 内部初始化/工具 | 内部支撑 |
| `clusters/tasks/listPopup.go` | `GET /api/v1/clusters/tasks` + NodeTasksPage.tsx | 已覆盖 |
| `csrf/init.go` | 内部初始化/工具 | 内部支撑 |
| `csrf/token.go` | 内部初始化/工具 | 内部支撑 |
| `dashboard/dashboardutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `dashboard/index.go` | `/dashboard` DashboardPage.tsx, `GET /api/v1/dashboard` | 已覆盖 |
| `dashboard/init.go` | 内部初始化/工具 | 内部支撑 |
| `dashboard/restartLocalAPINode.go` | `POST /api/v1/dashboard/restart-local-api` | 已覆盖 |
| `db/clean.go` | `/db/:nodeId/clean` + `POST /db/:nodeId/tables/:table/clean` | 已覆盖 |
| `db/createPopup.go` | `POST /api/v1/db` | 已覆盖 |
| `db/dbnodeutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `db/delete.go` | `DELETE /api/v1/db/:nodeId` | 已覆盖 |
| `db/deleteTable.go` | `DELETE /api/v1/db/:nodeId/tables/:table` | 已覆盖 |
| `db/helper.go` | 内部工具 | 内部支撑 |
| `db/index.go` | `/db` DBNodesPage.tsx, `/api/v1/db` | 已覆盖 |
| `db/init.go` | 内部初始化/工具 | 内部支撑 |
| `db/logs.go` | `/db/:nodeId/logs` + `GET /api/v1/db/:nodeId/logs` | 已覆盖 |
| `db/node.go` | `/db/:nodeId/:section` DBNodeDetailPage.tsx | 已覆盖 |
| `db/status.go` | `GET /api/v1/db/:nodeId` 状态信息 | 已覆盖 |
| `db/truncateTable.go` | `POST /api/v1/db/:nodeId/tables/:table/clean` | 已覆盖 |
| `db/update.go` | `PUT /api/v1/db/:nodeId` | 已覆盖 |
| `dns/clusters/cluster.go` | `/dns/clusters/:clusterId` DNSClusterDetailPage | 已覆盖 |
| `dns/clusters/sync.go` | `POST /api/v1/dns/clusters/:clusterId/sync` | 已覆盖 |
| `dns/domainOptions.go` | `POST /api/v1/dns/domain-options` | 已覆盖 |
| `dns/domains/clustersPopup.go` | `GET /api/v1/dns/domains/:domainId` 返回 clusters | 已覆盖 |
| `dns/domains/createPopup.go` | `POST /api/v1/dns/providers/:providerId/domains` | 已覆盖 |
| `dns/domains/delete.go` | `DELETE /api/v1/dns/domains/:domainId` | 已覆盖 |
| `dns/domains/domainutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `dns/domains/nodesPopup.go` | `GET /api/v1/dns/domains/:domainId/nodes` | 已覆盖 |
| `dns/domains/recover.go` | `POST /api/v1/dns/domains/:domainId/recover` | 已覆盖 |
| `dns/domains/routesPopup.go` | `GET /api/v1/dns/domains/:domainId` 返回 routes | 已覆盖 |
| `dns/domains/selectPopup.go` | `POST /api/v1/dns/domain-options` + Select 组件 | 已覆盖 |
| `dns/domains/serversPopup.go` | `GET /api/v1/dns/domains/:domainId/servers` | 已覆盖 |
| `dns/domains/sync.go` | `POST /api/v1/dns/domains/:domainId/sync` | 已覆盖 |
| `dns/domains/updatePopup.go` | `PUT /api/v1/dns/domains/:domainId` | 已覆盖 |
| `dns/helper.go` | 内部工具 | 内部支撑 |
| `dns/index.go` | `/dns` DNSClustersPage.tsx, `/api/v1/dns/clusters` | 已覆盖 |
| `dns/init.go` | 内部初始化/工具 | 内部支撑 |
| `dns/issues/index.go` | `/dns/issues` DNSIssuesPage.tsx, `GET /api/v1/dns/issues` | 已覆盖 |
| `dns/issues/syncDomain.go` | `POST /api/v1/dns/issues/sync-domain` | 已覆盖 |
| `dns/issues/updateNodePopup.go` | `/dns/issues/node-dns` + `GET/PUT /api/v1/dns/issues/node-dns` | 已覆盖 |
| `dns/providerOptions.go` | `POST /api/v1/dns/provider-options` | 已覆盖 |
| `dns/providers/createPopup.go` | `POST /api/v1/dns/providers` | 已覆盖 |
| `dns/providers/delete.go` | `DELETE /api/v1/dns/providers/:providerId` | 已覆盖 |
| `dns/providers/index.go` | `/dns/providers` DNSProvidersPage.tsx, `/api/v1/dns/providers` | 已覆盖 |
| `dns/providers/provider_ext.go` | `/dns/providers/:providerId` DNSProviderDetailPage | 已覆盖 |
| `dns/providers/provider.go` | `/dns/providers/:providerId` DNSProviderDetailPage | 已覆盖 |
| `dns/providers/syncDomains.go` | `POST /api/v1/dns/providers/:providerId/sync-domains` | 已覆盖 |
| `dns/providers/updatePopup.go` | `PUT /api/v1/dns/providers/:providerId` | 已覆盖 |
| `dns/tasks/check.go` | `POST /api/v1/dns/tasks/check` | 已覆盖 |
| `dns/tasks/deleteAll.go` | `POST /api/v1/dns/tasks/delete-all` | 已覆盖 |
| `dns/tasks/delete.go` | `DELETE /api/v1/dns/tasks/:taskId` | 已覆盖 |
| `dns/tasks/init.go` | 内部初始化/工具 | 内部支撑 |
| `dns/tasks/listPopup.go` | `GET /api/v1/dns/tasks` + DNSTasksPage.tsx | 已覆盖 |
| `dns/updateClusterPopup.go` | `PUT /api/v1/dns/clusters/:clusterId` | 已覆盖 |
| `files/file.go` | `GET /api/v1/files/:fileId` | 已覆盖 |
| `files/init.go` | 内部初始化/工具 | 内部支撑 |
| `index/index.go` | `/login` LoginPage.tsx, `/setup`, `/recover` | 已覆盖 |
| `index/init.go` | 内部初始化/工具 | 内部支撑 |
| `index/initPassword.go` | `/setup` SetupPage.tsx 管理员账号步骤 | 已覆盖 |
| `index/loginutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `index/otp.go` | `/login` LoginPage.tsx, `/auth/otp` | 已覆盖 |
| `log/clean.go` | `/log/clean` LogExtrasPages.tsx + `POST /api/v1/logs/clean|clean-all` | 已覆盖 |
| `log/delete.go` | `DELETE /api/v1/logs/:logId` | 已覆盖 |
| `log/exportExcel.go` | `GET /api/v1/logs/export` | 已覆盖 |
| `log/helper.go` | 内部工具 | 内部支撑 |
| `log/index.go` | `/log` AuditLogsPage.tsx, `GET /api/v1/logs` | 已覆盖 |
| `login/init.go` | 内部初始化/工具 | 内部支撑 |
| `log/init.go` | 内部初始化/工具 | 内部支撑 |
| `login/ticket.go` | `POST /api/v1/auth/ticket` 登录票据 + Cookie 会话 | 已覆盖 |
| `login/validate.go` | 登录会话校验由 `/auth/me` 与 Cookie 会话覆盖 | 已覆盖 |
| `logout/index.go` | `POST /api/v1/auth/logout` | 已覆盖 |
| `logout/init.go` | 内部初始化/工具 | 内部支撑 |
| `log/settings.go` | `/log/settings` LogExtrasPages.tsx + `/api/v1/logs/settings` | 已覆盖 |
| `messages/badge.go` | `GET /api/v1/messages/badge` | 已覆盖 |
| `messages/helper.go` | 内部初始化/工具 | 内部支撑 |
| `messages/index.go` | `/messages` MessagesPage.tsx, `GET /api/v1/messages` | 已覆盖 |
| `messages/init.go` | 内部初始化/工具 | 内部支撑 |
| `messages/readAll.go` | `POST /api/v1/messages/read-all` | 已覆盖 |
| `messages/readPage.go` | `POST /api/v1/messages/read` | 已覆盖 |
| `nodes/delete.go` | `DELETE /api/v1/clusters/:clusterId/nodes/:nodeId` | 已覆盖 |
| `nodes/helper.go` | 内部工具 | 内部支撑 |
| `nodes/init.go` | 内部初始化/工具 | 内部支撑 |
| `nodes/ipAddresses/createPopup.go` | `POST /api/v1/clusters/:clusterId/nodes/:nodeId/ip-addresses` + NodeDetailPage 添加 IP 弹窗 | 已覆盖 |
| `nodes/ipAddresses/ipaddressutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `nodes/ipAddresses/updatePopup.go` | `PUT /api/v1/clusters/:clusterId/nodes/:nodeId/ip-addresses/:addressId` | 已覆盖 |
| `nodes/nodeutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `recover/helper.go` | 内部工具 | 内部支撑 |
| `recover/index.go` | `/recover` RecoverPage.tsx | 已覆盖 |
| `recover/init.go` | 内部初始化/工具 | 内部支撑 |
| `recover/updateHosts.go` | `POST /api/v1/recover/update-hosts` | 已覆盖 |
| `recover/validateApi.go` | `POST /api/v1/recover/validate-api` | 已覆盖 |
| `servers/addOriginPopup.go` | `/servers/:serverId/settings/reverseProxy` 源站弹窗 + `POST /servers/:serverId/origins` | 已覆盖 |
| `servers/addPortPopup.go` | ServerCreatePage / 协议设置端口编辑 | 已覆盖 |
| `servers/addServerNamePopup.go` | ServerCreatePage / 域名设置 | 已覆盖 |
| `servers/certs/acme/accounts/createPopup.go` | `POST /api/v1/servers/certs/acme/accounts` | 已覆盖 |
| `servers/certs/acme/accounts/delete.go` | `DELETE /api/v1/servers/certs/acme/accounts/:accountId` | 已覆盖 |
| `servers/certs/acme/accounts/index.go` | `/servers/certs/acme/accounts` AcmeAccountsPage, `/api/v1/servers/certs/acme/accounts` | 已覆盖 |
| `servers/certs/acme/accounts/updatePopup.go` | `PUT /api/v1/servers/certs/acme/accounts/:accountId` | 已覆盖 |
| `servers/certs/acme/create.go` | `POST /api/v1/servers/certs/acme/tasks` | 已覆盖 |
| `servers/certs/acme/deleteTask.go` | `DELETE /api/v1/servers/certs/acme/tasks/:taskId` | 已覆盖 |
| `servers/certs/acme/index.go` | `/servers/certs/acme` AcmeTasksPage.tsx, `/api/v1/servers/certs/acme/tasks` | 已覆盖 |
| `servers/certs/acme/run.go` | `POST /api/v1/servers/certs/acme/tasks/:taskId/run` | 已覆盖 |
| `servers/certs/acme/updateTaskPopup.go` | `PUT /api/v1/servers/certs/acme/tasks/:taskId` | 已覆盖 |
| `servers/certs/acme/userOptions.go` | `GET /api/v1/servers/certs/acme/users` | 已覆盖 |
| `servers/certs/acme/users/accountsWithCode.go` | `GET /api/v1/servers/certs/acme/accounts` | 已覆盖 |
| `servers/certs/acme/users/createPopup.go` | `POST /api/v1/servers/certs/acme/users` | 已覆盖 |
| `servers/certs/acme/users/delete.go` | `DELETE /api/v1/servers/certs/acme/users/:acmeUserId` | 已覆盖 |
| `servers/certs/acme/users/index.go` | `/servers/certs/acme/users` AcmeUsersPage, `/api/v1/servers/certs/acme/users` | 已覆盖 |
| `servers/certs/acme/users/selectPopup.go` | ACME 用户选择菜单 | 已覆盖 |
| `servers/certs/acme/users/updatePopup.go` | `PUT /api/v1/servers/certs/acme/users/:acmeUserId` | 已覆盖 |
| `servers/certs/certPopup.go` | HTTPS 设置证书选择列表 | 已覆盖 |
| `servers/certs/datajs.go` | 证书信息格式化内部工具 | 内部支撑 |
| `servers/certs/delete.go` | `DELETE /api/v1/servers/certs/:certId` | 已覆盖 |
| `servers/certs/downloadCert.go` | `GET /api/v1/servers/certs/:certId/download/cert` | 已覆盖 |
| `servers/certs/downloadKey.go` | `GET /api/v1/servers/certs/:certId/download/key` | 已覆盖 |
| `servers/certs/downloadZip.go` | `GET /api/v1/servers/certs/:certId/download/zip` + CertDetailPage 下载证书包 | 已覆盖 |
| `servers/certs/helper.go` | 内部工具 | 内部支撑 |
| `servers/certs/index.go` | `/servers/certs` CertsPage.tsx, `GET /api/v1/servers/certs` | 已覆盖 |
| `servers/certs/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/certs/ocsp/ignore.go` | `POST /api/v1/servers/certs/ocsp/ignore` | 已覆盖 |
| `servers/certs/ocsp/index.go` | `/servers/certs/ocsp` CertOcspPage, `GET /api/v1/servers/certs/ocsp` | 已覆盖 |
| `servers/certs/ocsp/resetAll.go` | `POST /api/v1/servers/certs/ocsp/reset-all` | 已覆盖 |
| `servers/certs/ocsp/reset.go` | `POST /api/v1/servers/certs/ocsp/reset` | 已覆盖 |
| `servers/certs/selectPopup.go` | HTTPS 设置证书选择列表 | 已覆盖 |
| `servers/certs/updatePopup.go` | `/servers/certs/:certId` CertDetailPage.tsx + `PUT /api/v1/servers/certs/:certId` | 已覆盖 |
| `servers/certs/uploadBatchPopup_ext.go` | CertsPage 批量上传 + `POST /api/v1/servers/certs/batch` | 已覆盖 |
| `servers/certs/uploadBatchPopup.go` | CertsPage 批量上传 + `POST /api/v1/servers/certs/batch` | 已覆盖 |
| `servers/certs/uploadPopup.go` | CertsPage 上传证书弹窗 + `POST /api/v1/servers/certs` | 已覆盖 |
| `servers/certs/viewCert.go` | `/servers/certs/:certId` CertDetailPage.tsx | 已覆盖 |
| `servers/certs/viewKey.go` | `/servers/certs/:certId` CertDetailPage.tsx | 已覆盖 |
| `servers/components/cache/batch/deleteTask.go` | `DELETE /api/v1/servers/cache-tasks/:taskId` | 已覆盖 |
| `servers/components/cache/batch/fetch.go` | `POST /api/v1/servers/cache-tasks` (type=fetch) | 已覆盖 |
| `servers/components/cache/batch/index.go` | `/servers/components/cache/batch` CacheBatchPage.tsx | 已覆盖 |
| `servers/components/cache/batch/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/components/cache/batch/resetTask.go` | `POST /api/v1/servers/cache-tasks/:taskId/reset` | 已覆盖 |
| `servers/components/cache/batch/task.go` | `/servers/components/cache/batch/tasks/:taskId` CacheTaskDetailPage.tsx | 已覆盖 |
| `servers/components/cache/batch/tasks.go` | `GET /api/v1/servers/cache-tasks` | 已覆盖 |
| `servers/components/cache/batch/utils.go` | 内部工具 | 内部支撑 |
| `servers/components/cache/cacheutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `servers/components/cache/clean.go` | `POST /api/v1/servers/cache-policies/:policyId/clean` | 已覆盖 |
| `servers/components/cache/count.go` | `GET /api/v1/servers/cache-policies` 分页统计 | 已覆盖 |
| `servers/components/cache/createPopup.go` | `POST /api/v1/servers/cache-policies` | 已覆盖 |
| `servers/components/cache/delete.go` | `DELETE /api/v1/servers/cache-policies/:policyId` | 已覆盖 |
| `servers/components/cache/fetch.go` | `POST /api/v1/servers/cache-policies/:policyId/fetch` | 已覆盖 |
| `servers/components/cache/helper.go` | 内部工具 | 内部支撑 |
| `servers/components/cache/index.go` | `/servers/components/cache` CachePoliciesPage.tsx, `/api/v1/servers/cache-policies` | 已覆盖 |
| `servers/components/cache/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/components/cache/policy.go` | `/servers/components/cache/:policyId/:section` CachePolicyDetailPage.tsx | 已覆盖 |
| `servers/components/cache/purge.go` | `POST /api/v1/servers/cache-policies/:policyId/purge` | 已覆盖 |
| `servers/components/cache/selectPopup.go` | `GET /api/v1/servers/cache-policies` 列表选项 + Select 组件 | 已覆盖 |
| `servers/components/cache/stat.go` | `POST /api/v1/servers/cache-policies/:policyId/stat` | 已覆盖 |
| `servers/components/cache/test.go` | `POST /api/v1/servers/cache-policies/:policyId/test-read|test-write` | 已覆盖 |
| `servers/components/cache/testRead.go` | `POST /api/v1/servers/cache-policies/:policyId/test-read` | 已覆盖 |
| `servers/components/cache/testWrite.go` | `POST /api/v1/servers/cache-policies/:policyId/test-write` | 已覆盖 |
| `servers/components/cache/update.go` | `PUT /api/v1/servers/cache-policies/:policyId` | 已覆盖 |
| `servers/components/cache/updateRefs.go` | `PUT /api/v1/servers/cache-policies/:policyId` | 已覆盖 |
| `servers/components/log/helper.go` | 内部初始化/工具 | 内部支撑 |
| `servers/components/log/index.go` | 旧版占位页 | 旧版占位 |
| `servers/components/log/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/components/waf/count.go` | `GET /api/v1/servers/waf-policies` 分页统计 | 已覆盖 |
| `servers/components/waf/createGroupPopup.go` | `POST /api/v1/servers/waf-policies/:policyId/groups` | 已覆盖 |
| `servers/components/waf/createPopup.go` | `POST /api/v1/servers/waf-policies` | 已覆盖 |
| `servers/components/waf/createRulePopup.go` | WAFGroupDetailPage 规则编辑弹窗 | 已覆盖 |
| `servers/components/waf/createSetPopup.go` | `POST /api/v1/servers/waf-policies/:policyId/groups/:groupId/sets` | 已覆盖 |
| `servers/components/waf/delete.go` | `DELETE /api/v1/servers/waf-policies/:policyId` | 已覆盖 |
| `servers/components/waf/deleteGroup.go` | `DELETE /api/v1/servers/waf-policies/:policyId/groups/:groupId` | 已覆盖 |
| `servers/components/waf/deleteSet.go` | `DELETE /api/v1/servers/waf-policies/:policyId/groups/:groupId/sets/:setId` | 已覆盖 |
| `servers/components/waf/exportDownload.go` | `GET /api/v1/servers/waf-policies/:policyId/export` | 已覆盖 |
| `servers/components/waf/export.go` | `GET /api/v1/servers/waf-policies/:policyId/export` | 已覆盖 |
| `servers/components/waf/group.go` | `/servers/components/waf/:policyId/groups/:groupId` WAFGroupDetailPage.tsx | 已覆盖 |
| `servers/components/waf/groups.go` | `/servers/components/waf/:policyId/groups` WAF 分组列表 | 已覆盖 |
| `servers/components/waf/helper.go` | 内部工具 | 内部支撑 |
| `servers/components/waf/import.go` | `POST /api/v1/servers/waf-policies/:policyId/import` | 已覆盖 |
| `servers/components/waf/index.go` | `/servers/components/waf` WAFPoliciesPage.tsx, `/api/v1/servers/waf-policies` | 已覆盖 |
| `servers/components/waf/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/components/waf/ipadmin/deleteIP.go` | `DELETE /api/v1/servers/ip-lists/:listId/items/:itemId` | 已覆盖 |
| `servers/components/waf/ipadmin/index.go` | `/servers/components/waf/:policyId/ipadmin/:ipSection` 国家/地区子页 | 已覆盖 |
| `servers/components/waf/ipadmin/lists.go` | `/servers/components/waf/:policyId/ipadmin/lists` 公用名单子页 | 已覆盖 |
| `servers/components/waf/ipadmin/providers.go` | `/servers/components/waf/:policyId/ipadmin/providers` 运营商子页 | 已覆盖 |
| `servers/components/waf/ipadmin/provinces.go` | `/servers/components/waf/:policyId/ipadmin/provinces` 省份子页 | 已覆盖 |
| `servers/components/waf/ipadmin/test.go` | `/servers/components/waf/:policyId/ipadmin/test` IP 检查子页 + `POST /ipadmin/test` | 已覆盖 |
| `servers/components/waf/ipadmin/updateIPPopup.go` | IP 名单条目编辑弹窗 + `PUT /api/v1/servers/ip-lists/:listId/items/:itemId` | 已覆盖 |
| `servers/components/waf/log.go` | `/servers/components/waf/:policyId/logs` + 访问日志筛选 | 已覆盖 |
| `servers/components/waf/policy.go` | `/servers/components/waf/:policyId/:section` WAFPolicyDetailPage.tsx | 已覆盖 |
| `servers/components/waf/selectPopup.go` | WAF 策略选择组件, 使用 `/servers/waf-policies` 列表 | 已覆盖 |
| `servers/components/waf/setCodePopup.go` | WAFGroupDetailPage 规则集编辑 | 已覆盖 |
| `servers/components/waf/sortGroups.go` | `POST /api/v1/servers/waf-policies/:policyId/groups/sort` | 已覆盖 |
| `servers/components/waf/sortSets.go` | `POST /api/v1/servers/waf-policies/:policyId/groups/:groupId/sets/sort` | 已覆盖 |
| `servers/components/waf/test.go` | `/servers/components/waf/:policyId/ipadmin/test` + IP 检查子页 | 已覆盖 |
| `servers/components/waf/testRegexp.go` | `POST /api/v1/servers/waf-policies/test-regexp` + WAFGroupDetailPage 正则测试 | 已覆盖 |
| `servers/components/waf/update.go` | `PUT /api/v1/servers/waf-policies/:policyId` | 已覆盖 |
| `servers/components/waf/updateGroupOn.go` | `PUT /api/v1/servers/waf-policies/:policyId/groups/:groupId/on` | 已覆盖 |
| `servers/components/waf/updateGroupPopup.go` | `PUT /api/v1/servers/waf-policies/:policyId/groups/:groupId` | 已覆盖 |
| `servers/components/waf/updateSetOn.go` | `PUT /api/v1/servers/waf-policies/:policyId/groups/:groupId/sets/:setId/on` | 已覆盖 |
| `servers/components/waf/updateSetPopup.go` | `POST /api/v1/servers/waf-policies/:policyId/groups/:groupId/sets` | 已覆盖 |
| `servers/components/waf/upgradeTemplate.go` | `POST /api/v1/servers/waf-policies/:policyId/upgrade-template` + 策略页升级模板按钮 | 已覆盖 |
| `servers/create.go` | `/servers/create` ServerCreatePage.tsx, `POST /api/v1/servers` | 已覆盖 |
| `servers/deleteServers.go` | `POST /api/v1/servers/delete-batch` + ServersPage 批量删除 | 已覆盖 |
| `servers/groups/createPopup.go` | `POST /api/v1/servers/groups` | 已覆盖 |
| `servers/groups/group/delete.go` | `DELETE /api/v1/servers/groups/:groupId` | 已覆盖 |
| `servers/groups/group/index.go` | `/servers/groups/:groupId` ServerGroupDetailPage.tsx | 已覆盖 |
| `servers/groups/group/servergrouputils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/accessLog/index.go` | `/servers/groups/:groupId/settings/index.go` ServerGroupDetailPage.tsx | 已覆盖 |
| `servers/groups/group/settings/accessLog/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/cache/fetch.go` | `/servers/groups/:groupId/settings/cacheFetch` + `POST /groups/:groupId/cache/fetch` | 已覆盖 |
| `servers/groups/group/settings/cache/index.go` | `/servers/groups/:groupId/settings/cache` | 已覆盖 |
| `servers/groups/group/settings/cache/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/cache/purge.go` | `/servers/groups/:groupId/settings/cachePurge` + `POST /groups/:groupId/cache/purge` | 已覆盖 |
| `servers/groups/group/settings/charset/index.go` | `/servers/groups/:groupId/settings/index.go` ServerGroupDetailPage.tsx | 已覆盖 |
| `servers/groups/group/settings/charset/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/compression/index.go` | `/servers/groups/:groupId/settings/index.go` ServerGroupDetailPage.tsx | 已覆盖 |
| `servers/groups/group/settings/compression/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/headers/index.go` | `/servers/groups/:groupId/settings/index.go` ServerGroupDetailPage.tsx | 已覆盖 |
| `servers/groups/group/settings/headers/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/httpReverseProxy/index.go` | `/servers/groups/:groupId/reverse-proxy/http` | 已覆盖 |
| `servers/groups/group/settings/httpReverseProxy/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/httpReverseProxy/scheduling.go` | `/servers/groups/:groupId/reverse-proxy/http` | 已覆盖 |
| `servers/groups/group/settings/httpReverseProxy/setting.go` | `/servers/groups/:groupId/reverse-proxy/http` | 已覆盖 |
| `servers/groups/group/settings/index/index.go` | `/servers/groups/:groupId/settings/:section` ServerGroupDetailPage | 已覆盖 |
| `servers/groups/group/settings/index/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/pages/index.go` | `/servers/groups/:groupId/settings/index.go` ServerGroupDetailPage.tsx | 已覆盖 |
| `servers/groups/group/settings/pages/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/remoteAddr/index.go` | `/servers/groups/:groupId/settings/index.go` ServerGroupDetailPage.tsx | 已覆盖 |
| `servers/groups/group/settings/remoteAddr/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/requestLimit/index.go` | `/servers/groups/:groupId/settings/index.go` ServerGroupDetailPage.tsx | 已覆盖 |
| `servers/groups/group/settings/requestLimit/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/stat/index.go` | `/servers/groups/:groupId/settings/index.go` ServerGroupDetailPage.tsx | 已覆盖 |
| `servers/groups/group/settings/stat/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/tcpReverseProxy/index.go` | `/servers/groups/:groupId/reverse-proxy/tcp` | 已覆盖 |
| `servers/groups/group/settings/tcpReverseProxy/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/tcpReverseProxy/scheduling.go` | `/servers/groups/:groupId/reverse-proxy/tcp` | 已覆盖 |
| `servers/groups/group/settings/tcpReverseProxy/setting.go` | `/servers/groups/:groupId/reverse-proxy/tcp` | 已覆盖 |
| `servers/groups/group/settings/udpReverseProxy/index.go` | `/servers/groups/:groupId/reverse-proxy/udp` | 已覆盖 |
| `servers/groups/group/settings/udpReverseProxy/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/udpReverseProxy/scheduling.go` | `/servers/groups/:groupId/reverse-proxy/udp` | 已覆盖 |
| `servers/groups/group/settings/udpReverseProxy/setting.go` | `/servers/groups/:groupId/reverse-proxy/udp` | 已覆盖 |
| `servers/groups/group/settings/waf/group.go` | `/servers/groups/:groupId/waf/groups/:wafGroupId` GroupWAFGroupDetailPage | 已覆盖 |
| `servers/groups/group/settings/waf/groups.go` | `/servers/groups/:groupId/waf/groups` GroupWAFPolicyPage | 已覆盖 |
| `servers/groups/group/settings/waf/index.go` | `/servers/groups/:groupId/settings/waf` GroupWAFSection | 已覆盖 |
| `servers/groups/group/settings/waf/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/waf/ipadmin/allowList.go` | `/servers/groups/:groupId/waf/ipadmin/lists` | 已覆盖 |
| `servers/groups/group/settings/waf/ipadmin/countries.go` | `/servers/groups/:groupId/waf/ipadmin/regions` | 已覆盖 |
| `servers/groups/group/settings/waf/ipadmin/deleteIP.go` | `/servers/groups/:groupId/waf/ipadmin/lists` 复用 IP 名单删除接口 | 已覆盖 |
| `servers/groups/group/settings/waf/ipadmin/denyList.go` | `/servers/groups/:groupId/waf/ipadmin/lists` | 已覆盖 |
| `servers/groups/group/settings/waf/ipadmin/provinces.go` | `/servers/groups/:groupId/waf/ipadmin/provinces` | 已覆盖 |
| `servers/groups/group/settings/waf/ipadmin/test.go` | `/servers/groups/:groupId/waf/ipadmin/test` | 已覆盖 |
| `servers/groups/group/settings/waf/ipadmin/updateIPPopup.go` | `/servers/groups/:groupId/waf/ipadmin/lists` 复用 IP 名单编辑接口 | 已覆盖 |
| `servers/groups/group/settings/web/index.go` | `/servers/groups/:groupId/settings/index.go` ServerGroupDetailPage.tsx | 已覆盖 |
| `servers/groups/group/settings/web/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/webp/index.go` | `/servers/groups/:groupId/settings/index.go` ServerGroupDetailPage.tsx | 已覆盖 |
| `servers/groups/group/settings/webp/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/settings/websocket/index.go` | `/servers/groups/:groupId/settings/index.go` ServerGroupDetailPage.tsx | 已覆盖 |
| `servers/groups/group/settings/websocket/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/group/update.go` | `PUT /api/v1/servers/groups/:groupId` | 已覆盖 |
| `servers/groups/helper.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/index.go` | `/servers/groups` ServerGroupsPage.tsx, `/api/v1/servers/groups` | 已覆盖 |
| `servers/groups/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/groups/selectPopup.go` | `GET/POST /api/v1/servers/groups/options` + Select 组件 | 已覆盖 |
| `servers/groups/sort.go` | `POST /api/v1/servers/groups/sort` | 已覆盖 |
| `servers/headers/options.go` | `GET /api/v1/servers/header-options` | 已覆盖 |
| `servers/helper.go` | 内部工具 | 内部支撑 |
| `servers/index.go` | `/servers` ServersPage.tsx, `GET /api/v1/servers` | 已覆盖 |
| `servers/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/ipbox/addIP.go` | `POST /api/v1/servers/ipbox/add` + IPBoxDialog.tsx | 已覆盖 |
| `servers/ipbox/deleteFromList.go` | `POST /api/v1/servers/ipbox/delete` + IPBoxDialog.tsx | 已覆盖 |
| `servers/ipbox/index.go` | `GET /api/v1/servers/ipbox` + IPBoxDialog.tsx (区域, ISP, 所在名单, 最近访问日志) | 已覆盖 |
| `servers/ipbox/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/iplists/accessLogsPopup.go` | `/servers/iplists/:listId/items/:itemId/logs` IPItemAccessLogsPage | 已覆盖 |
| `servers/iplists/bindHTTPFirewallPopup.go` | WAF IP 管理公用名单子页绑定 + `POST/DELETE /waf-policies/:policyId/ipadmin/public-lists` | 已覆盖 |
| `servers/iplists/createIPPopup.go` | `POST /api/v1/servers/ip-lists/:listId/items` | 已覆盖 |
| `servers/iplists/createPopup.go` | `POST /api/v1/servers/ip-lists` | 已覆盖 |
| `servers/iplists/deleteCount.go` | `POST /api/v1/servers/ip-lists/:listId/items/delete-count` 按筛选批量清理 | 已覆盖 |
| `servers/iplists/delete.go` | `DELETE /api/v1/servers/ip-lists/:listId` | 已覆盖 |
| `servers/iplists/deleteIP.go` | `DELETE /api/v1/servers/ip-lists/:listId/items/:itemId` | 已覆盖 |
| `servers/iplists/deleteItems.go` | `DELETE /api/v1/servers/ip-lists/:listId/items` 批量删除 | 已覆盖 |
| `servers/iplists/exportData.go` | `GET /api/v1/servers/ip-lists/:listId/items/export` | 已覆盖 |
| `servers/iplists/export.go` | `GET /api/v1/servers/ip-lists/:listId/items/export` | 已覆盖 |
| `servers/iplists/httpFirewall.go` | WAF 公用名单绑定 `POST/DELETE /waf-policies/:policyId/ipadmin/public-lists` | 已覆盖 |
| `servers/iplists/import.go` | `POST /api/v1/servers/ip-lists/:listId/items/import` | 已覆盖 |
| `servers/iplists/index.go` | `/servers/iplists` IPListsPage.tsx, `/api/v1/servers/ip-lists` | 已覆盖 |
| `servers/iplists/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/iplists/iplistutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `servers/iplists/items.go` | `GET /api/v1/servers/ip-lists/:listId/items` | 已覆盖 |
| `servers/iplists/levelOptions.go` | `GET /api/v1/ui/options/event-levels` | 已覆盖 |
| `servers/iplists/list.go` | `/servers/iplists/:listId/:section` IPListDetailPage.tsx | 已覆盖 |
| `servers/iplists/lists.go` | `/servers/iplists/:listId/items` | 已覆盖 |
| `servers/iplists/readAll.go` | `POST /api/v1/servers/ip-lists/read-all` | 已覆盖 |
| `servers/iplists/selectPopup.go` | `GET/POST /api/v1/servers/ip-lists/options` + Select 组件 | 已覆盖 |
| `servers/iplists/test.go` | `POST /api/v1/servers/ip-lists/:listId/test` + IPListDetailPage 测试 | 已覆盖 |
| `servers/iplists/unbindHTTPFirewall.go` | `DELETE /api/v1/servers/waf-policies/:policyId/ipadmin/public-lists/:listId` | 已覆盖 |
| `servers/iplists/update.go` | `PUT /api/v1/servers/ip-lists/:listId` | 已覆盖 |
| `servers/iplists/updateIPPopup.go` | `PUT /api/v1/servers/ip-lists/:listId/items/:itemId` | 已覆盖 |
| `servers/iplists/utils.go` | 内部工具 | 内部支撑 |
| `servers/logs/checkLog.go` | `GET/POST /api/v1/servers/logs/has-logs` | 已覆盖 |
| `servers/logs/hasLogs.go` | `GET/POST /api/v1/servers/logs/has-logs` | 已覆盖 |
| `servers/logs/index.go` | `/servers/logs` AccessLogsPage.tsx, `GET /api/v1/servers/logs` | 已覆盖 |
| `servers/logs/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/logs/partitionData.go` | `GET /api/v1/servers/logs/partitions` | 已覆盖 |
| `servers/logs/settings.go` | `/servers/logs/settings` AccessLogSettingsPage.tsx, `/api/v1/servers/logs/settings` | 已覆盖 |
| `servers/metrics/charts/chart.go` | `/servers/metrics/:itemId/charts/:chartId` MetricChartDetailPage.tsx | 已覆盖 |
| `servers/metrics/charts/chartutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `servers/metrics/charts/createPopup.go` | `POST /api/v1/servers/metrics/:itemId/charts` | 已覆盖 |
| `servers/metrics/charts/delete.go` | `DELETE /api/v1/servers/metrics/:itemId/charts/:chartId` | 已覆盖 |
| `servers/metrics/charts/index.go` | `/servers/metrics/:itemId/charts` + `/api/v1/servers/metrics/:itemId/charts` | 已覆盖 |
| `servers/metrics/charts/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/metrics/charts/update.go` | `PUT /api/v1/servers/metrics/:itemId/charts/:chartId` | 已覆盖 |
| `servers/metrics/createPopup.go` | `POST /api/v1/servers/metrics` | 已覆盖 |
| `servers/metrics/delete.go` | `DELETE /api/v1/servers/metrics/:itemId` | 已覆盖 |
| `servers/metrics/index.go` | `/servers/metrics` MetricsPage.tsx, `/api/v1/servers/metrics` | 已覆盖 |
| `servers/metrics/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/metrics/item.go` | `/servers/metrics/:itemId/:section` MetricDetailPage.tsx | 已覆盖 |
| `servers/metrics/metricutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `servers/metrics/stats.go` | `GET /api/v1/servers/metrics/:itemId/stats` | 已覆盖 |
| `servers/metrics/update.go` | `PUT /api/v1/servers/metrics/:itemId` | 已覆盖 |
| `servers/nearby.go` | `POST /api/v1/servers/nearby` | 已覆盖 |
| `servers/server/delete/index.go` | `/servers/:serverId/settings/delete` + `DELETE /api/v1/servers/:serverId` | 已覆盖 |
| `servers/server/delete/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/index.go` | `/servers/:serverId` ServerOverviewPage.tsx, `GET /api/v1/servers/:serverId` | 已覆盖 |
| `servers/server/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/log/base.go` | `/servers/:serverId/logs` AccessLogsPage.tsx + `/api/v1/servers/logs/*` | 已覆盖 |
| `servers/server/log/history.go` | `/servers/logs?day=&hour=` AccessLogsPage.tsx | 已覆盖 |
| `servers/server/log/index.go` | `/servers/:serverId/logs` AccessLogsPage.tsx | 已覆盖 |
| `servers/server/log/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/log/today.go` | `/servers/logs?day=` AccessLogsPage.tsx | 已覆盖 |
| `servers/server/log/viewPopup.go` | `GET /api/v1/servers/logs/detail` + AccessLogsPage 详情弹窗 | 已覆盖 |
| `servers/serverNamesPopup.go` | ServerCreatePage / 域名设置 | 已覆盖 |
| `servers/server/settings/access/createPopup.go` | `POST /servers/:serverId/settings/access/policies` + WebAccessSection 创建鉴权方式弹窗 | 已覆盖 |
| `servers/server/settings/access/index.go` | `/servers/:serverId/settings/access` WebAccessSection + `PUT /settings/access` | 已覆盖 |
| `servers/server/settings/access/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/accessLog/index.go` | `/servers/:serverId/settings/accessLog` | 已覆盖 |
| `servers/server/settings/accessLog/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/access/random.go` | `POST /api/v1/servers/:serverId/settings/access/random` | 已覆盖 |
| `servers/server/settings/access/updatePopup.go` | `PUT /servers/:serverId/settings/access/policies/:policyId` + WebAccessSection 编辑鉴权方式弹窗 | 已覆盖 |
| `servers/server/settings/cache/createPopup.go` | 缓存策略创建页面 + `POST /api/v1/servers/cache-policies` | 已覆盖 |
| `servers/server/settings/cache/fetch.go` | `/servers/:serverId/settings/cacheFetch` + `POST /servers/:serverId/cache/fetch` | 已覆盖 |
| `servers/server/settings/cache/index.go` | `/servers/:serverId/settings/cache` | 已覆盖 |
| `servers/server/settings/cache/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/cache/purge.go` | `/servers/:serverId/settings/cachePurge` + `POST /servers/:serverId/cache/purge` | 已覆盖 |
| `servers/server/settings/cache/updateRefs.go` | `/servers/:serverId/settings/cache` ServerSettingsPage.tsx | 已覆盖 |
| `servers/server/settings/charset/index.go` | `/servers/:serverId/settings/charset` | 已覆盖 |
| `servers/server/settings/charset/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/common/index.go` | `/servers/:serverId/settings/common` | 已覆盖 |
| `servers/server/settings/common/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/compression/index.go` | `/servers/:serverId/settings/compression` | 已覆盖 |
| `servers/server/settings/compression/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/conds/addCondPopup.go` | CondsEditor.tsx + `POST /api/v1/servers/conds/validate` | 已覆盖 |
| `servers/server/settings/conds/addGroupPopup.go` | CondsEditor.tsx + `POST /api/v1/servers/conds/validate` | 已覆盖 |
| `servers/server/settings/conds/condutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/conds/init.go` | `/servers/:serverId/settings/conds` + CondsEditor.tsx | 已覆盖 |
| `servers/server/settings/dns/index.go` | `/servers/:serverId/settings/dns` ServerDNSSection | 已覆盖 |
| `servers/server/settings/dns/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/dns/regenerateCNAME.go` | `POST /api/v1/servers/:serverId/dns/regenerate-cname` | 已覆盖 |
| `servers/server/settings/dns/updateCNAMEPopup.go` | `PUT /servers/:serverId/settings/dns` | 已覆盖 |
| `servers/server/settings/fastcgi/createPopup.go` | FastCGISection.tsx 添加 FastCGI 服务弹窗 + `POST /api/v1/servers/fastcgi-configs` | 已覆盖 |
| `servers/server/settings/fastcgi/index.go` | `/servers/:serverId/settings/fastcgi` | 已覆盖 |
| `servers/server/settings/fastcgi/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/fastcgi/updatePopup.go` | FastCGISection.tsx 修改 FastCGI 服务弹窗 + `PUT /api/v1/servers/fastcgi-configs/:fastcgiId` | 已覆盖 |
| `servers/server/settings/headers/createDeletePopup.go` | `POST/DELETE /servers/:serverId/headers/:kind/delete` | 已覆盖 |
| `servers/server/settings/headers/createNonStandardHeaderPopup.go` | `POST /servers/:serverId/headers/:kind/set` | 已覆盖 |
| `servers/server/settings/headers/createSetPopup.go` | `POST /servers/:serverId/headers/:kind/set` | 已覆盖 |
| `servers/server/settings/headers/deleteDeletingHeader.go` | `DELETE /servers/:serverId/headers/:kind/set/:headerId` | 已覆盖 |
| `servers/server/settings/headers/delete.go` | `POST/DELETE /servers/:serverId/headers/:kind/delete` | 已覆盖 |
| `servers/server/settings/headers/deleteNonStandardHeader.go` | `POST/DELETE /servers/:serverId/headers/:kind/delete` | 已覆盖 |
| `servers/server/settings/headers/index.go` | `/servers/:serverId/settings/headers` HeadersSection | 已覆盖 |
| `servers/server/settings/headers/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/headers/updateCORSPopup.go` | `PUT /servers/:serverId/headers/:kind/cors` | 已覆盖 |
| `servers/server/settings/headers/updateSetPopup.go` | `POST /servers/:serverId/headers/:kind/set` | 已覆盖 |
| `servers/server/settings/http/index.go` | `/servers/:serverId/settings/http` ProtocolSection + `PUT /servers/:serverId/http` | 已覆盖 |
| `servers/server/settings/http/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/https/index.go` | `/servers/:serverId/settings/https` ProtocolSection + `PUT /servers/:serverId/https` | 已覆盖 |
| `servers/server/settings/https/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/https/requestCertPopup.go` | HTTPS 设置免费证书申请弹窗 + `POST /servers/:serverId/https/cert-request` | 已覆盖 |
| `servers/server/settings/index_ext.go` | `/servers/:serverId/settings/:section` ServerSettingsPage.tsx | 已覆盖 |
| `servers/server/settings/index.go` | `/servers/:serverId/settings/:section` ServerSettingsPage.tsx, `GET/PUT /servers/:serverId/settings/:section` | 已覆盖 |
| `servers/server/settings/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/access/index.go` | `/servers/:serverId/locations/:locationId/settings/access` | 已覆盖 |
| `servers/server/settings/locations/access/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/accessLog/index.go` | `/servers/:serverId/locations/:locationId/settings/accessLog` | 已覆盖 |
| `servers/server/settings/locations/accessLog/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/cache/index.go` | `/servers/:serverId/locations/:locationId/settings/cache` | 已覆盖 |
| `servers/server/settings/locations/cache/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/charset/index.go` | `/servers/:serverId/locations/:locationId/settings/charset` | 已覆盖 |
| `servers/server/settings/locations/charset/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/compression/index.go` | `/servers/:serverId/locations/:locationId/settings/compression` | 已覆盖 |
| `servers/server/settings/locations/compression/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/create.go` | `POST /api/v1/servers/:serverId/locations` | 已覆盖 |
| `servers/server/settings/locations/delete.go` | `DELETE /api/v1/servers/:serverId/locations/:locationId` | 已覆盖 |
| `servers/server/settings/locations/fastcgi/index.go` | `/servers/:serverId/locations/:locationId/settings/fastcgi` | 已覆盖 |
| `servers/server/settings/locations/fastcgi/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/headers/index.go` | `/servers/:serverId/locations/:locationId/settings/headers` | 已覆盖 |
| `servers/server/settings/locations/headers/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/http/index.go` | `/servers/:serverId/locations/:locationId/settings/http` | 已覆盖 |
| `servers/server/settings/locations/http/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/index.go` | `/servers/:serverId/settings/locations` LocationsSection | 已覆盖 |
| `servers/server/settings/locations/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/location/index.go` | `/servers/:serverId/locations/:locationId/settings/:section` LocationSettingsPage.tsx | 已覆盖 |
| `servers/server/settings/locations/location/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/locationutils/location_helper.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/locationutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/pages/index.go` | `/servers/:serverId/locations/:locationId/settings/pages` | 已覆盖 |
| `servers/server/settings/locations/pages/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/referers/index.go` | `/servers/:serverId/locations/:locationId/settings/referers` | 已覆盖 |
| `servers/server/settings/locations/referers/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/remoteAddr/index.go` | `/servers/:serverId/locations/:locationId/settings/remoteAddr` | 已覆盖 |
| `servers/server/settings/locations/remoteAddr/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/requestLimit/index.go` | `/servers/:serverId/locations/:locationId/settings/requestLimit` | 已覆盖 |
| `servers/server/settings/locations/requestLimit/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/reverseProxy/index.go` | `/servers/:serverId/locations/:locationId/settings/index.go` LocationSettingsPage.tsx | 已覆盖 |
| `servers/server/settings/locations/reverseProxy/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/reverseProxy/scheduling.go` | `/servers/:serverId/locations/:locationId/settings/reverseProxy` + `GET/PUT /servers/:serverId/locations/:locationId/settings/reverseProxy` | 已覆盖 |
| `servers/server/settings/locations/reverseProxy/setting.go` | `/servers/:serverId/locations/:locationId/settings/reverseProxy` | 已覆盖 |
| `servers/server/settings/locations/rewrite/index.go` | `/servers/:serverId/locations/:locationId/settings/rewrite` | 已覆盖 |
| `servers/server/settings/locations/rewrite/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/sort.go` | `POST /api/v1/servers/:serverId/locations/sort` | 已覆盖 |
| `servers/server/settings/locations/stat/index.go` | `/servers/:serverId/locations/:locationId/settings/stat` | 已覆盖 |
| `servers/server/settings/locations/stat/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/userAgent/index.go` | `/servers/:serverId/locations/:locationId/settings/userAgent` | 已覆盖 |
| `servers/server/settings/locations/userAgent/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/waf/index.go` | `/servers/:serverId/locations/:locationId/settings/waf` | 已覆盖 |
| `servers/server/settings/locations/waf/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/web/index.go` | `/servers/:serverId/locations/:locationId/settings/web` | 已覆盖 |
| `servers/server/settings/locations/web/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/webp/index.go` | `/servers/:serverId/locations/:locationId/settings/webp` | 已覆盖 |
| `servers/server/settings/locations/webp/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/locations/websocket/index.go` | `/servers/:serverId/locations/:locationId/settings/websocket` | 已覆盖 |
| `servers/server/settings/locations/websocket/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/origins/addPopup.go` | ReverseProxySection 源站弹窗 + `POST /servers/:serverId/origins` | 已覆盖 |
| `servers/server/settings/origins/delete.go` | `DELETE /servers/:serverId/origins/:originId` | 已覆盖 |
| `servers/server/settings/origins/detectHTTPS.go` | `POST /servers/:serverId/origins/detect-https` + 源站地址失焦检测 | 已覆盖 |
| `servers/server/settings/origins/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/origins/updateIsOn.go` | `PUT /servers/:serverId/origins/:originId/on` + 源站开关 | 已覆盖 |
| `servers/server/settings/origins/updatePopup.go` | ReverseProxySection 源站弹窗 + `PUT /servers/:serverId/origins/:originId` | 已覆盖 |
| `servers/server/settings/pages/createPopup.go` | `POST /servers/:serverId/settings/pages/items` + WebPagesSection 创建页面弹窗 | 已覆盖 |
| `servers/server/settings/pages/index.go` | `/servers/:serverId/settings/pages` WebPagesSection + `PUT /settings/pages` | 已覆盖 |
| `servers/server/settings/pages/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/pages/updatePopup.go` | `PUT /servers/:serverId/settings/pages/items/:pageId` + WebPagesSection 编辑页面弹窗 | 已覆盖 |
| `servers/server/settings/redirects/createPopup.go` | RedirectsSection.tsx 重定向弹窗 (URL/域名/端口跳转) | 已覆盖 |
| `servers/server/settings/redirects/index.go` | `/servers/:serverId/settings/redirects` | 已覆盖 |
| `servers/server/settings/redirects/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/referers/index.go` | `/servers/:serverId/settings/referers` | 已覆盖 |
| `servers/server/settings/referers/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/remoteAddr/index.go` | `/servers/:serverId/settings/remoteAddr` | 已覆盖 |
| `servers/server/settings/remoteAddr/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/requestLimit/index.go` | `/servers/:serverId/settings/requestLimit` | 已覆盖 |
| `servers/server/settings/requestLimit/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/reverseProxy/index.go` | `/servers/:serverId/settings/reverseProxy` ReverseProxySection | 已覆盖 |
| `servers/server/settings/reverseProxy/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/reverseProxy/scheduling.go` | ReverseProxySection 调度设置 | 已覆盖 |
| `servers/server/settings/reverseProxy/setting.go` | ReverseProxySection 反向代理设置 | 已覆盖 |
| `servers/server/settings/reverseProxy/updateSchedulingPopup.go` | ReverseProxySection 调度算法下拉与 ConfigForm | 已覆盖 |
| `servers/server/settings/rewrite/createPopup.go` | RewriteSection.tsx 重写规则弹窗 + `PUT /servers/:serverId/settings/rewrite` | 已覆盖 |
| `servers/server/settings/rewrite/delete.go` | `PUT /servers/:serverId/settings/rewrite` | 已覆盖 |
| `servers/server/settings/rewrite/index.go` | `/servers/:serverId/settings/rewrite` + `GET/PUT /settings/rewrite` | 已覆盖 |
| `servers/server/settings/rewrite/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/rewrite/sort.go` | `POST /api/v1/servers/:serverId/settings/rewrite/sort` | 已覆盖 |
| `servers/server/settings/rewrite/updatePopup.go` | RewriteSection.tsx 重写规则编辑弹窗 + `PUT /servers/:serverId/settings/rewrite` | 已覆盖 |
| `servers/server/settings/serverNames/audit.go` | `POST /api/v1/servers/:serverId/domains/audit` + 域名审核弹窗 | 已覆盖 |
| `servers/server/settings/serverNames/index.go` | `/servers/:serverId/settings/domains` DomainsSection | 已覆盖 |
| `servers/server/settings/serverNames/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/stat/index.go` | `/servers/:serverId/settings/stat` | 已覆盖 |
| `servers/server/settings/stat/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/tcp/index.go` | `/servers/:serverId/settings/tcp` | 已覆盖 |
| `servers/server/settings/tcp/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/tls/index.go` | `/servers/:serverId/settings/tls` | 已覆盖 |
| `servers/server/settings/tls/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/udp/index.go` | `/servers/:serverId/settings/udp` | 已覆盖 |
| `servers/server/settings/udp/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/userAgent/index.go` | `/servers/:serverId/settings/userAgent` | 已覆盖 |
| `servers/server/settings/userAgent/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/waf/group.go` | `/servers/:serverId/waf/groups/:wafGroupId` ServerWAFGroupDetailPage | 已覆盖 |
| `servers/server/settings/waf/groups.go` | `/servers/:serverId/waf/groups` ServerWAFPolicyPage | 已覆盖 |
| `servers/server/settings/waf/index.go` | `/servers/:serverId/settings/waf` ServerWAFSection + 规则分组/IP 管理入口 | 已覆盖 |
| `servers/server/settings/waf/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/waf/ipadmin/allowList.go` | `/servers/:serverId/waf/ip-lists/white` -> `/servers/iplists/:listId` + `GET /servers/:serverId/waf-ip-lists/white` | 已覆盖 |
| `servers/server/settings/waf/ipadmin/countries.go` | `/servers/:serverId/waf/ipadmin/regions` | 已覆盖 |
| `servers/server/settings/waf/ipadmin/deleteIP.go` | `/servers/iplists/:listId/items/:itemId` 删除条目 | 已覆盖 |
| `servers/server/settings/waf/ipadmin/denyList.go` | `/servers/:serverId/waf/ip-lists/black` -> `/servers/iplists/:listId` + `GET /servers/:serverId/waf-ip-lists/black` | 已覆盖 |
| `servers/server/settings/waf/ipadmin/greyList.go` | `/servers/:serverId/waf/ip-lists/grey` -> `/servers/iplists/:listId` + `GET /servers/:serverId/waf-ip-lists/grey` | 已覆盖 |
| `servers/server/settings/waf/ipadmin/providers.go` | `/servers/:serverId/waf/ipadmin/providers` | 已覆盖 |
| `servers/server/settings/waf/ipadmin/provinces.go` | `/servers/:serverId/waf/ipadmin/provinces` | 已覆盖 |
| `servers/server/settings/waf/ipadmin/selectCountriesPopup.go` | `/servers/:serverId/waf/ipadmin/regions` | 已覆盖 |
| `servers/server/settings/waf/ipadmin/selectProvidersPopup.go` | `/servers/:serverId/waf/ipadmin/providers` | 已覆盖 |
| `servers/server/settings/waf/ipadmin/selectProvincesPopup.go` | `/servers/:serverId/waf/ipadmin/provinces` | 已覆盖 |
| `servers/server/settings/waf/ipadmin/test.go` | `/servers/:serverId/waf/ipadmin/test` | 已覆盖 |
| `servers/server/settings/waf/ipadmin/updateIPPopup.go` | `/servers/iplists/:listId/items/:itemId` 编辑条目 | 已覆盖 |
| `servers/server/settings/web/createIndex.go` | 静态资源默认首页配置 `indexes` | 已覆盖 |
| `servers/server/settings/web/index.go` | `/servers/:serverId/settings/web` | 已覆盖 |
| `servers/server/settings/web/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/webp/index.go` | `/servers/:serverId/settings/webp` | 已覆盖 |
| `servers/server/settings/webp/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/settings/websocket/createOrigin.go` | WebSocketSection.tsx 添加来源域弹窗 + `PUT /servers/:serverId/settings/websocket` | 已覆盖 |
| `servers/server/settings/websocket/index.go` | `/servers/:serverId/settings/websocket` | 已覆盖 |
| `servers/server/settings/websocket/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/stat/clients.go` | `/servers/:serverId/stats/clients` | 已覆盖 |
| `servers/server/stat/dailyRequests.go` | `/servers/:serverId/stats/traffic` | 已覆盖 |
| `servers/server/stat/hourlyRequests.go` | `/servers/:serverId/stats/traffic` | 已覆盖 |
| `servers/server/stat/index.go` | `/servers/:serverId/stats` ServerStatsPage.tsx, `GET /api/v1/servers/:serverId/stats` | 已覆盖 |
| `servers/server/stat/init.go` | 内部初始化/工具 | 内部支撑 |
| `servers/server/stat/providers.go` | `/servers/:serverId/stats/providers` | 已覆盖 |
| `servers/server/stat/regions.go` | `/servers/:serverId/stats/regions` | 已覆盖 |
| `servers/server/stat/waf.go` | `/servers/:serverId/stats/waf` | 已覆盖 |
| `servers/serverutils/server_helper.go` | 内部初始化/工具 | 内部支撑 |
| `servers/serverutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `servers/status.go` | 网站状态合并到 `GET /api/v1/servers/:serverId` 的 isOn/isAuditing/cname | 已覆盖 |
| `servers/update.go` | `/servers/:serverId/settings/basic` + `PUT /servers/:serverId/basic` | 已覆盖 |
| `servers/users/options.go` | `GET/POST /api/v1/servers/users/options` 列表选项 | 已覆盖 |
| `settings/advanced.go` | `/settings` 各 Tab (旧版重定向到数据库设置) | 已覆盖 |
| `settings/api/delete.go` | `DELETE /api/v1/settings/api-nodes/:nodeId` | 已覆盖 |
| `settings/api/helper.go` | 内部工具 | 内部支撑 |
| `settings/api/index.go` | `/settings/api` APINodesPage.tsx + `/api/v1/settings/api-nodes` | 已覆盖 |
| `settings/api/init.go` | 内部初始化/工具 | 内部支撑 |
| `settings/api/methodStats.go` | `/settings/api/method-stats` + `GET /api/v1/settings/api/method-stats` | 已覆盖 |
| `settings/api/node/createAddrPopup.go` | APINodeDetailPage 地址配置编辑 + `PUT /api/v1/settings/api-nodes/:nodeId` | 已覆盖 |
| `settings/api/node/createPopup.go` | `POST /api/v1/settings/api-nodes` | 已覆盖 |
| `settings/api/node/helper.go` | 内部工具 | 内部支撑 |
| `settings/api/node/index.go` | `/settings/api/nodes/:nodeId/:section` APINodeDetailPage.tsx | 已覆盖 |
| `settings/api/node/init.go` | 内部初始化/工具 | 内部支撑 |
| `settings/api/node/install.go` | `GET /api/v1/settings/api-nodes/:nodeId/install` | 已覆盖 |
| `settings/api/node/logs.go` | `GET /api/v1/settings/api-nodes/:nodeId/logs` | 已覆盖 |
| `settings/api/node/updateAddrPopup.go` | APINodeDetailPage 地址配置编辑 + `PUT /api/v1/settings/api-nodes/:nodeId` | 已覆盖 |
| `settings/api/node/update.go` | `PUT /api/v1/settings/api-nodes/:nodeId` | 已覆盖 |
| `settings/api/node/upgradeCheck.go` | `POST /api/v1/settings/api-nodes/:nodeId/upgrade-check` | 已覆盖 |
| `settings/api/node/upgradePopup.go` | `POST /api/v1/settings/api-nodes/:nodeId/upgrade` | 已覆盖 |
| `settings/backup/index.go` | 旧版未启用 | 旧版占位 |
| `settings/backup/init.go` | 内部初始化/工具 | 内部支撑 |
| `settings/database/clean.go` | `/settings/database/clean` + `/api/v1/settings/database/tables` | 已覆盖 |
| `settings/database/cleanSetting.go` | `/settings/database/clean-setting` + `/api/v1/settings/database/clean-setting` | 已覆盖 |
| `settings/database/deleteTable.go` | `DELETE /api/v1/settings/database/tables/:table` | 已覆盖 |
| `settings/database/index.go` | `/settings/database` SettingsResourcesPages.tsx + `/api/v1/settings/database` | 已覆盖 |
| `settings/database/init.go` | 内部初始化/工具 | 内部支撑 |
| `settings/database/truncateTable.go` | `POST /api/v1/settings/database/tables/:table/clean` | 已覆盖 |
| `settings/database/update.go` | `PUT /api/v1/settings/database` | 已覆盖 |
| `settings/helper.go` | 内部工具 | 内部支撑 |
| `settings/index.go` | `/settings` SettingsPage.tsx, `/api/v1/settings/ui|security|updates` | 已覆盖 |
| `settings/init.go` | 内部初始化/工具 | 内部支撑 |
| `settings/lang/init.go` | 内部初始化/工具 | 内部支撑 |
| `settings/lang/switch.go` | `POST /api/v1/settings/lang/switch` | 已覆盖 |
| `settings/login/index.go` | `/settings/login` SettingsResourcesPages.tsx + `/api/v1/settings/login` | 已覆盖 |
| `settings/login/init.go` | 内部初始化/工具 | 内部支撑 |
| `settings/profile/index.go` | `/profile` ProfilePage 个人资料 + `/api/v1/settings/profile` | 已覆盖 |
| `settings/profile/init.go` | 内部初始化/工具 | 内部支撑 |
| `settings/security/dismissXFFPrompt.go` | `POST /api/v1/settings/security/dismiss-xff-prompt` + 仪表盘提示 | 已覆盖 |
| `settings/security/index.go` | `/settings?tab=security` SettingsPage 安全设置 + `/api/v1/settings/security` | 已覆盖 |
| `settings/security/init.go` | 内部初始化/工具 | 内部支撑 |
| `settings/server/admin-server-utils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `settings/server/index.go` | `/settings/server` SettingsResourcesPages.tsx + `/api/v1/settings/server` | 已覆盖 |
| `settings/server/init.go` | 内部初始化/工具 | 内部支撑 |
| `settings/server/updateHTTPPopup.go` | `PUT /api/v1/settings/server/http` | 已覆盖 |
| `settings/server/updateHTTPSPopup.go` | `PUT /api/v1/settings/server/https` | 已覆盖 |
| `settings/settingutils/advanced_helper.go` | 内部初始化/工具 | 内部支撑 |
| `settings/settingutils/helper.go` | 内部初始化/工具 | 内部支撑 |
| `settings/transfer/index.go` | `/settings/transfer` SettingsTransferPage.tsx | 已覆盖 |
| `settings/transfer/init.go` | 内部初始化/工具 | 内部支撑 |
| `settings/transfer/statNodes.go` | `POST /api/v1/settings/transfer/stat-nodes` | 已覆盖 |
| `settings/transfer/updateHosts.go` | `POST /api/v1/settings/transfer/update-hosts` | 已覆盖 |
| `settings/transfer/upgradeNodes.go` | `POST /api/v1/settings/transfer/upgrade-nodes` | 已覆盖 |
| `settings/transfer/validateAPI.go` | `POST /api/v1/settings/transfer/validate-api` | 已覆盖 |
| `settings/ui/index.go` | `/settings` 界面设置 + `/api/v1/settings/ui` | 已覆盖 |
| `settings/ui/init.go` | 内部初始化/工具 | 内部支撑 |
| `settings/updates/ignoreVersion.go` | `POST /api/v1/settings/updates/ignore` | 已覆盖 |
| `settings/updates/index.go` | `/settings/updates` SettingsPage 版本更新 + `/api/v1/settings/updates` | 已覆盖 |
| `settings/updates/init.go` | 内部初始化/工具 | 内部支撑 |
| `settings/updates/resetIgnoredVersion.go` | `POST /api/v1/settings/updates/reset-ignored` | 已覆盖 |
| `settings/updates/update.go` | `PUT /api/v1/settings/updates` | 已覆盖 |
| `settings/updates/updateutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `settings/updates/upgrade.go` | `POST /api/v1/settings/updates/upgrade` + 升级进度 | 已覆盖 |
| `settings/upgrade/index.go` | 旧版占位页 | 旧版占位 |
| `settings/upgrade/init.go` | 内部初始化/工具 | 内部支撑 |
| `setup/checkLocalIP.go` | `POST /api/v1/setup/check-local-ip` | 已覆盖 |
| `setup/confirm/helper.go` | 内部初始化/工具 | 内部支撑 |
| `setup/confirm/index.go` | `/setup/confirm` SetupConfirmPage.tsx + `GET/POST /api/v1/setup/confirm` | 已覆盖 |
| `setup/confirm/init.go` | 内部初始化/工具 | 内部支撑 |
| `setup/detectDB.go` | `POST /api/v1/setup/detect-db` | 已覆盖 |
| `setup/helper.go` | 内部工具 | 内部支撑 |
| `setup/index.go` | `/setup` SetupPage.tsx | 已覆盖 |
| `setup/init.go` | 内部初始化/工具 | 内部支撑 |
| `setup/install.go` | `POST /api/v1/setup/install` + SetupPage 5 步向导 | 已覆盖 |
| `setup/mysql/installLogs.go` | `GET /api/v1/setup/mysql/install-logs` + `install-status` 日志进度 UI | 已覆盖 |
| `setup/mysql/installPopup.go` | `/setup` SetupPage 自动安装 MySQL + `POST /api/v1/setup/mysql/install` | 已覆盖 |
| `setup/mysql/mysqlinstallers/mysql_installer.go` | 内部初始化/工具 | 内部支撑 |
| `setup/mysql/mysqlinstallers/utils/cmd.go` | 内部初始化/工具 | 内部支撑 |
| `setup/mysql/mysqlinstallers/utils/logger.go` | 内部初始化/工具 | 内部支撑 |
| `setup/mysql/mysqlinstallers/utils/proc.go` | 内部初始化/工具 | 内部支撑 |
| `setup/mysql/mysqlinstallers/utils/writer_progress.go` | 内部初始化/工具 | 内部支撑 |
| `setup/status.go` | `GET/POST /api/v1/setup/install-status` | 已覆盖 |
| `setup/validateAdmin.go` | `POST /api/v1/setup/validate-admin` | 已覆盖 |
| `setup/validateApi.go` | `POST /api/v1/setup/validate-api` | 已覆盖 |
| `setup/validateDb.go` | `POST /api/v1/setup/validate-db-config` | 已覆盖 |
| `ui/cityOptions.go` | `GET /api/v1/ui/options/cities` | 已覆盖 |
| `ui/components.go` | 旧 Vue 组件库, 重构为 Kumo/shadcn 组件库 | 内部支撑 |
| `ui/countryOptions.go` | `GET /api/v1/ui/options/countries` | 已覆盖 |
| `ui/download.go` | 前端 `downloadText` + `GET/POST /api/v1/ui/download` | 已覆盖 |
| `ui/eventLevelOptions.go` | `GET /api/v1/ui/options/event-levels` | 已覆盖 |
| `ui/hideTip.go` | TipMessageBox.tsx + `POST /api/v1/ui/tips/:code/hide` (兼容 `/ui/hideTip`) | 已覆盖 |
| `ui/image.go` | `GET /api/v1/ui/image/:fileId` | 已覆盖 |
| `ui/init.go` | 内部路由注册 | 内部支撑 |
| `ui/providerOptions.go` | `GET /api/v1/ui/options/providers` | 已覆盖 |
| `ui/provinceOptions.go` | `GET /api/v1/ui/options/provinces` | 已覆盖 |
| `ui/selectCountriesPopup.go` | `GET /api/v1/ui/options/countries` | 已覆盖 |
| `ui/selectProvincesPopup.go` | `GET /api/v1/ui/options/provinces` | 已覆盖 |
| `ui/showTip.go` | TipMessageBox.tsx + `GET /api/v1/ui/tips/:code` (兼容 `/ui/showTip`) | 已覆盖 |
| `ui/theme.go` | `GET /api/v1/ui/theme`, `POST /api/v1/ui/theme/switch` + 顶栏主题色调色盘 | 已覆盖 |
| `ui/validateIPs.go` | `POST /api/v1/servers/conds/validate` | 已覆盖 |
| `users/accesskeys/createPopup.go` | `POST /api/v1/users/:userId/access-keys` | 已覆盖 |
| `users/accesskeys/delete.go` | `DELETE /api/v1/users/:userId/access-keys/:keyId` | 已覆盖 |
| `users/accesskeys/index.go` | `/users/:userId/accesskeys` + `/api/v1/users/:userId/access-keys` | 已覆盖 |
| `users/accesskeys/updateIsOn.go` | `PUT /api/v1/users/:userId/access-keys/:keyId` | 已覆盖 |
| `users/createPopup.go` | `POST /api/v1/users` + 创建用户弹窗 | 已覆盖 |
| `users/delete.go` | `DELETE /api/v1/users/:userId` | 已覆盖 |
| `users/features.go` | `/users/:userId/features` + `/api/v1/users/:userId/features` | 已覆盖 |
| `users/index.go` | `/users` UsersPage.tsx, `/api/v1/users` | 已覆盖 |
| `users/init.go` | 内部初始化/工具 | 内部支撑 |
| `users/otpQrcode_ext.go` | `GET /api/v1/users/:userId/otp-qrcode` | 已覆盖 |
| `users/otpQrcode.go` | `GET /api/v1/users/:userId/otp-qrcode` | 已覆盖 |
| `users/update.go` | `PUT /api/v1/users/:userId` | 已覆盖 |
| `users/user.go` | `/users/:userId` UserDetailPage.tsx, `GET /api/v1/users/:userId` | 已覆盖 |
| `users/userutils/utils.go` | 内部初始化/工具 | 内部支撑 |
| `users/verifyPopup.go` | `POST /api/v1/users/:userId/verify` + UserDetailPage 审核弹窗 | 已覆盖 |
