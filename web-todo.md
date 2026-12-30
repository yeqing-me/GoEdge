# GoEdge 新前端功能迁移 TODO

本文件记录对旧前端与新前端的只读全量扫描结果, 作为后续修复清单使用.

- 旧前端: `Admin/web/views/@default` 共 979 个文件, 其中 `html/js` 759 个.
- 旧 actions: `Admin/internal/web/actions/default` 共 752 个 `.go` 文件, 其中 747 个非测试文件.
- 新前端: `Admin/web/src` 110 个源文件, 79 个页面组件, `Admin/web/src/App.tsx` 110 条路由.
- 新 API: `Admin/internal/web/apiv1/router.go` 429 个 `method + path`.
- 结论: 新前端存在大量未迁移, 部分迁移和实现错误, 不能按 `Admin/web/LEGACY_PARITY_CHECKLIST.md` 的"已覆盖"状态结项.

状态说明:

- `P0`: 数据丢失/覆盖, 安全回归, 死链, 明确接口契约错误.
- `P1`: 整块旧功能缺失或严重简化.
- `P2`: 字段级缺失, 交互简化, 次要差异.
- `[ ]`: 待修复.

---

## 一, P0 严重缺陷

### 1.1 数据覆盖与安全

- [x] 修复消息单条"已读"实际写入未读
  - 旧: `Admin/internal/web/actions/default/messages/readPage.go:15-18` 传 `IsRead: true`.
  - 新: `Admin/internal/web/apiv1/messages.go:126-149` 漏传 `IsRead: true`, `Common/pkg/rpc/pb/service_message.pb.go:227-229` 默认 `false`.
- [x] 为 `/setup/confirm` 增加 `IsNewInstalled` 保护
  - 旧: `Admin/internal/web/actions/default/setup/confirm/helper.go:11-15` 非迁移阶段重定向 `/`.
  - 新: `Admin/internal/web/apiv1/setup_extra.go:536-651` 未认证可 `GET` 读取 `nodeId/secret`, `POST` 直接改写 `api.yaml` 并重载 RPC; `router.go:69-70` 放在未认证组.
- [x] 补齐独立实例首次初始化管理员密码流程 `/initPassword`
  - 旧: `Admin/internal/web/actions/default/index/index.go:127-137`, `index/initPassword.go:22-104`, `Admin/web/views/@default/index/initPassword.html`.
  - 新: `App.tsx`, `Admin/web/src`, `Admin/internal/web/apiv1` 均无该流程; `/setup` 不能替代已有实例初始化密码.
- [x] 恢复根路径自动路由守卫
  - 旧: `index/index.go:79-87` 未配置跳 `/setup`, `IsNewInstalled()` 跳 `/setup/confirm`, 恢复模式跳 `/recover`.
  - 新: `App.tsx:253-255` 未登录统一 `/login`; `LoginPage.tsx:29-46` 忽略 `/system/status` 的 `configured/newInstalled/recoverMode`.
- [x] 恢复审计日志删除/清理服务端权限校验
  - 旧: `log/delete.go:20-28` 检查 `CanDelete`, `log/clean.go:24-32,64-71` 检查 `CanClean`.
  - 新: `logs_db_settings.go:80-122` 与 `misc_extra.go:266-280` 不检查; 前端 `AuditLogsPage.tsx:89-96,251-253` 始终展示删除按钮.
- [x] 修复 FastCGI 引用保存字段名错配
  - 新前端 `ServerFeatureSections.tsx:105-118` 发送 `{ fastcgi: ref }`.
  - 后端字段为 `fastcgiRef` (`server_settings.go:25-42`), `valueFromBody` 只取 `fastcgiRef` 或 `value` (`server_settings.go:693-701`), 最终传 `null` 给 `UpdateHTTPWebFastcgi` (`:749-784`).
- [x] 修复位置规则重写接口读写数据错配
  - 旧: `actions/default/servers/server/settings/locations/rewrite/index.go:15-31`.
  - 新: `server_settings.go:286-291` 只对 server 返回 `rewriteRules`, location 落入默认分支返回 `rewriteRefs`; PUT location 落入 `server_settings.go:749-776` 通用分支, 把完整规则数组当 refs 写入 `RewriteRulesJSON`.
- [x] 修复 WAF 策略配置保存
  - `WAFPolicyDetailPage.tsx:472-477` 原始配置编辑的是 `config`, `savePolicy` (`:244-251`) 只提交 `policy`, 修改丢失.
  - `:413-452` 缺少模式, 预置规则组, 四类动作配置, 日志配置, 区域封禁 HTML, SYN Flood, 最大请求体.
  - `handleWAFPolicyUpdate` (`components_extra.go:496-512`) 不处理旧版 `FirewallGroupCodes`.
  - `handleWAFPolicyCreate` (`servers_components.go:495-523`) 忽略 `groupCodes/isOn` 并固定启用.
- [x] 修复 WAF JS Cookie 动作代码
  - `WAFGroupDetailPage.tsx:53` 写成 `javascript_cookie`, 后端实际为 `js_cookie` (`Common/pkg/serverconfigs/firewallconfigs/http_firewall_action_types.go:9`).
- [x] 修复集群基础设置保存清零字段
  - `ClusterSettingsPage.tsx:671-685` 与 `ClusterDetailPage.tsx:165-179` 不提交 `nodeMaxThreads/maxConcurrentReads/maxConcurrentWrites`.
  - 新 API `clusters.go:233-293` 把零值传给 RPC, 覆盖旧值.
- [x] 修复节点缓存子目录解析
  - `cluster_settings.go:561` 对数组 `CacheDiskSubDirsJSON` 调用 `parseJSONMap`, 解析失败变为空对象, 保存可能写回 `{}`.
- [x] 修复 DNS 问题节点 GET 接口
  - `router.go:365` 注册 `GET /dns/issues/node-dns/:nodeId`, 但 `dns_extra.go:482-490` 入口直接 `bindJSONMap` 并从 body 读 `nodeId`, GET 请求返回 400.
- [x] 修复节点删除调用错误 RPC
  - 旧 `nodes/delete.go:20-23` 调 `DeleteNodeFromNodeCluster`.
  - 新 `clusters.go:960-961` 调全局 `DeleteNode`, 忽略 `clusterId`.
- [x] 修复 IP 名单条目编辑清空字段
  - `IPListDetailPage.tsx:143-156` 编辑提交 `expiredAt: 0`, `eventLevel: ''`, `type: 'ip'`.
  - `components_extra.go:1128-1137` 直接传给 `UpdateIPItem`.
- [x] 修复保存用户清空固话和带宽算法
  - 旧 `users/update.go:100-180` 提交 `Tel/BandwidthAlgo`; 旧 `API/internal/db/models/user_dao.go:250-269` 直接写入.
  - 新 `users_admins.go:191-234` 请求结构和 RPC 调用均省略这两个字段.
- [x] 修复保存网站域名丢失 `subNames`
  - 旧 `serverNames/index.go:96-140` 保存完整 `ServerNameConfig` 并检查同集群重复.
  - 新 `servers.go:521-559` 只接收 `[]string`, 构造仅含 `Name` 的配置, 不保留 `SubNames`, 不做重复检查.
- [x] 修复健康检查字段映射
  - 旧配置 `interval` 为时间对象, 并有 `countUp/countDown/countTries` 等 (`Common/pkg/serverconfigs/health_check_config.go:12-26`).
  - 新 `ClusterSettingsPage.tsx:123-128` 将 `interval` 定义为数字, 使用不存在的 `count` 字段.
- [x] 修复源站编辑覆盖 `description/host`
  - `ServerSettingsPage.tsx:1123-1132` 更新源站时提交空 `protocol/description/host`, 可能覆盖旧值.

### 1.2 死链

- [x] 修复 IP 名单访问日志死链
  - `IPListDetailPage.tsx:396` 跳 `/servers/ip-lists/:listId/items/:itemId/logs`, 返回按钮 `:601` 跳 `/servers/ip-lists/:listId`.
  - 实际路由为 `/servers/iplists/...` (`App.tsx:323-326`), 未匹配会跳 `/dashboard`.
- [x] 修复网站上下文 WAF 侧边栏死链
  - `WAFPolicyDetailPage.tsx:48-58` 生成 `/servers/:serverId/waf`, `/waf/logs`, `/waf/transfer`.
  - `App.tsx:332-336` 只注册 `waf/groups`, `waf/ipadmin`, `waf/ip-lists`.

### 1.3 创建与协议配置错误

- [x] 修复 TCP/UDP/HTTP Web 网站创建
  - `ServerCreatePage.tsx:64-74` 固定提交 `enableHttp: true, httpPort: 80`.
  - `servers.go:199-254` 只生成 HTTP/HTTPS 监听; `servers.go:315-337` 对任意类型无条件 `CreateHTTPWebRequest{}`.
  - TCP/UDP 没有监听配置, HTTP Web 没有 `webRoot`.
- [x] 修复 HTTP/HTTPS 监听保存清空 Host
  - `ServerSettingsPage.tsx:689-701,787-799` 重建监听为 `{ protocol, host: '', portRange }`.
- [x] 补齐 TCP/TLS/UDP 监听与 TLS SSL 策略编辑
  - 旧 `servers/server/settings/tcp/index.html:9-16`, `tls/index.html:15-26`, `udp/index.html:9-16`.
  - 新 `ServerSettingsPage.tsx:269-286` 只有 `isOn` 开关.

---

## 二, P1 全局, 登录, 系统设置, 仪表盘

- [x] 迁移语言切换入口与多语言资源
  - 旧 `@layout.html:65`, `@layout.js:217-222`; 新 API `router.go:443` 存在, 新前端无调用/UI.
- [x] 补齐系统界面设置与上传
  - 旧 `settings/ui/index.html:38-104` 有 `showFinance`, Favicon/Logo 上传, `defaultPageSize`, `timeZone`, `dnsResolver.type`.
  - 新 `SettingsPage.tsx:271-301` 只有 4 个字段, 新 API 无文件上传.
  - `logs_db_settings.go:324-337` 直接绑定完整 `AdminUIConfig`, 未提交字段会被零值覆盖.
- [x] 恢复登录票据入口
  - 旧 `login/ticket.go:21-68`, `views/@default/login/ticket.js`; 新只有 `POST /auth/ticket` (`router.go:80`), 无页面/调用.
- [x] 恢复客户端区域变化校验
  - 旧 `user_must_auth.go:195-222`, `login/validate.go`; 新 `session.go:54-63` 只检查指纹, 无 `/login/validate`; `SettingsPage.tsx:414-415` 仍暴露 `checkClientRegion` 开关.
- [x] 恢复登录后 `from` 回跳与演示模式预填
  - 旧 `index.js:16-19,43-56`, `otp.js:29-36`; 新 `LoginPage.tsx:67-70,88-89` 固定跳 `/dashboard`.
- [x] 恢复用户/管理员 OTP 管理
  - 旧 `users/user.html:94-116`, `admins/admin.html:52-74`, `users/update.go:172-215`, `admins/update.go:162-215`.
  - 新 `UserDetailPage.tsx`, `AdminDetailPage.tsx` 无 OTP 开关/二维码/密钥/下载; `users_admins.go` 创建/更新无 `otpOn`; 二维码 API 保留但未调用.
- [x] 补齐消息页交互
  - 缺"当前页已读", 缺按 `message.type` 的健康检查, DNS 问题, 证书, 域名审核, 节点调度/离线链接, 缺未读时 `document.title` 的 `••• ` 前缀, 轮询固定 30 秒 (`@layout.js:58-85` vs `ConsoleLayout.tsx:150-164`).
- [x] 补齐仪表盘旧功能
  - API `dashboard.go:194-227` 仍返回 `metricCharts`, 新 `types.ts:66-99` 与 `DashboardPage.tsx:186-425` 不渲染.
  - 缺无节点引导, `attackBytes` 展示, 提醒关闭, 无仪表盘权限跳转首个模块 (`dashboard/index.go:33-44`).
  - 指标图表缺点击 IP 对象打开 IPBox (`components.src.js:6264-6278`).
- [x] 迁移文件上传, 拖拽读取和批量导入
  - 旧证书上传/批量上传, SSH 私钥拖拽, 界面设置 Favicon/Logo, WAF/IP 文件导入.
  - 新 `src` 无 `type="file"`, `FileReader`, `onDrop`; `CertsPage.tsx:245-267` 只有文本域; WAF/IP 导入只有粘贴文本.
- [x] 迁移 YAML 配置下载入口
  - 新 API `/ui/download` 存在 (`router.go:92-93`), 但 `NodeDetailPage.tsx`, `APINodeDetailPage.tsx` 无下载按钮; 旧安装页有 `api.yaml/db.yaml/api_node.yaml/api_cluster.yaml` 下载.
- [x] 迁移 CodeMirror 代码编辑器与访问日志结构化详情
  - 新无 CodeMirror 依赖; 安装 YAML/SSH 私钥/访问日志请求体退化为 Textarea/ClipboardText; 访问日志详情仅 `JSON.stringify` 文本域 (`AccessLogsPage.tsx:233-247`).
- [x] 迁移国家/省份/运营商/城市选择器
  - 旧 `countries-selector`, `provinces-selector`, `http-firewall-region-selector` 等.
  - 新 `/ui/options/*` API 存在 (`router.go:96-100`), 但前端无调用; 安全设置和 WAF IP 管理退化为手填数字 ID.
- [x] 迁移日期时间选择器与 IP 过期/级别设置
  - 旧 `datetime-input` 支持快捷时间; IP 名单/WAF IP 弹窗可设过期时间与事件级别.
  - 新 `IPListDetailPage.tsx:517-527` 只有 IP/结束 IP/备注, `IPBoxDialog.tsx:73-88` 固定 24 小时.
- [x] 迁移二级侧边栏启用/关闭状态标记
  - 旧 `@left_menu.html` 显示 `isOn/isOff/isImportant` 的 `开/关`; 新 `DetailSidebar.tsx` 只有 active 样式.
- [x] 迁移旧 `tip-icon` 富文本帮助弹窗
  - 持久提示 `TipMessageBox` 已覆盖, 但 `tip-icon`/`popupTip` 未迁移.
- [x] 补齐 IPBox 复制按钮
  - 旧 `servers/ipbox/index.html:10`; 新 `IPBoxDialog.tsx` 标题只有 IP 文本.
- [x] 补齐安装向导/设置页旧差异
  - 旧 `setup/index.html` 免责声明/用户协议文案未保留.
  - 旧 `setup/install.go:358-425` 展示具体安装日志, 新 `setup_extra.go:384-480` 只更新粗粒度状态.
  - 旧 `settings/server/updateHTTPSPopup.go:104-106` 启用 HTTPS 必须选证书; 新 `misc_extra.go:312-368` 未校验.
  - 旧 `settings/login/index.go:65-69` 输入密码后强制校验确认密码; 新 `misc_extra.go:389-405` 仅在两个密码都非空时比较.
  - 旧 `settings/database/index.go:60-116` 兼容旧式 `api_db.yaml` DSN; 新 `misc_extra.go:430-439` 只按 `SimpleDBConfig` 反序列化.

---

## 三, P1 网站服务

### 3.1 创建, 列表, 基础设置

- [x] 补齐网站创建表单
  - 旧 `servers/create.html:9-125`: 所属用户/套餐, 证书, 多源站, `webRoot`, 端口绑定, 访问日志/WebSocket/缓存/WAF/客户端 IP/统计默认开关, 分组.
  - 新 `ServerCreatePage.tsx:17-169` 只有单源站, 固定 HTTP 80, 缺上述字段.
  - 旧 `servers/create.go:262-293` 有域名重复校验; 新无.
- [x] 补齐网站列表筛选与状态
  - 缺所属用户筛选, 未分组筛选, 审核中筛选/入口, 检查域名解析模式与 `/servers/status`.
  - 缺带宽/QPS/攻击 QPS 列及排序, 常用网站, 网站相关错误修复提醒, 端口/用户/集群列.
  - API `servers.go:18-138` 接收 `userId/auditingFlag` 但前端未传, 不处理排序, 不返回 `ports/bandwidth/qps/attackQPS/auditingResult`.
- [x] 补齐网站基础设置
  - 缺所属用户, 套餐, `keepOldConfigs`, 分组选择, 流量限制状态提醒 (`ServerSettingsPage.tsx:326-372`, `servers.go:482-519`).
  - 非 HTTP 网站侧边栏缺"基础设置"入口 (`ServerSiteLayout.tsx:51-88`).
- [x] 补齐网站设置侧边栏入口
  - `ServerSiteLayout.tsx` 缺 `accessLog` 与 `stat` 设置入口, 但 `ServerSettingsPage.tsx` 已实现对应配置段.
- [x] 补齐域名/CNAME/端口校验
  - 旧 `serverNames/index.go:111-126` 检查同集群重复; 新 `servers.go:521-559` 无校验且丢失 `subNames`.
  - 旧 `dns/updateCNAMEPopup.go:40-88` 校验 CNAME 长度/字符/重复; 新 `server_settings.go:527-538` 直接保存.
  - 旧 `https/index.go:57-73,165-191` 校验端口范围和 80 端口冲突; 新无.
- [x] 补齐网站创建/基础设置中的 Plus 相关字段 (按社区版范围确认)
  - 用户套餐, 用户功能类型, 域名审核, 实名认证等旧版受 `teaIsPlus` 控制, 按需恢复.

### 3.2 网站通用设置字段

- [x] 补齐内容压缩设置
  - 缺扩展名/例外扩展名/MimeType/算法排序/最小最大长度/Partial Content/URL 模式/conds (`http-compression-config-box.js:11-258`).
  - 缺 `compression/gzip` 子页路由 (`router.go:501-502` 单段 `:section` 无法匹配 `compression/gzip`) 及 Gzip 级别/长度/条件.
- [x] 补齐缓存设置
  - 缺缓存主域名/协议/默认缓存条件开关/缓存条件增删改排序/搜索/PURGE key 随机生成 (`http-cache-config-box.js:87-219`, `http-cache-refs-config-box.js`).
- [x] 补齐防盗链 URL 模式
  - 缺 `exceptURLPatterns/onlyURLPatterns` (`http-referers-config-box.js:47-115`).
- [x] 补齐 User-Agent 设置
  - 缺 UA 关键词规则, 允许/不允许动作, 批量编辑, 例外/限制 URL (`user-agent-config-box.js:86-172`).
- [x] 补齐请求限制字段
  - 缺单连接带宽限制 `outBandwidthPerConn`, 单请求最大尺寸 `maxBodySize` (`http-request-limit-config-box.js:59-99`).
- [x] 补齐访问日志设置字段
  - 缺日志字段多选 `fields`, `enableClientClosed` (`http-access-log-config-box.js:55-143`).
- [x] 补齐静态资源 URL 模式
  - 缺 `exceptURLPatterns/onlyURLPatterns` (`http-web-root-box.js:55-144`).
- [x] 补齐 WebP 设置
  - 缺扩展名/MimeType/最小最大长度/conds (`http-webp-config-box.js:51-98`).
- [x] 补齐 HTTP 自动跳 HTTPS 设置
  - 缺 `onlyDomains/exceptDomains`, 保存强制状态码 `|| 307` 无法保留旧默认 0 (`http-redirect-to-https-box.js:118-156`).
- [x] 补齐 HTTP/HTTPS 监听与 SSL 策略
  - 旧 `network-addresses-box` 支持 host + portRange + 协议; 新 `ServerSettingsPage.tsx:686-702,785-800` 清空 host.
  - 旧完整 `ssl-config-box` 字段多数退化为折叠 JSON (`ServerSettingsPage.tsx:801-843`).
- [x] 补齐 TCP/TLS/UDP 设置
  - 只有 `isOn` 开关, 无监听地址/TLS SSL 策略.
- [x] 补齐服务器 WAF 设置
  - 缺 `defaultCaptchaType` 选择和全局 WAF 策略选择器/展示 (`http-firewall-config-box.js:50-100`).
  - 新 `ServerWAFPages.tsx:129-139` 只有 4 个字段且无原始 JSON 抽屉.

### 3.3 HTTP Headers

- [x] 补齐 Header 编辑与高级字段
  - 旧支持修改 Header, 状态码/方法/域名/只附加/跳转禁用/内容替换 `replaceValues`, 非标 Header 管理, CORS 的 `requestMethod/optionsMethodOnly`.
  - 新 `ServerSettingsPage.tsx:1545-1776` 只有新增名称/值, 删除, 删除规则和部分 CORS; `router.go:507-511` 无 update/non-standard 接口.
- [x] 补齐分组/位置 HTTP Headers
  - `ServerGroupDetailPage.tsx:274-289` 与 `LocationSettingsPage.tsx:285-299` 只有 request/response ref JSON, 无 Header 条目编辑.

### 3.4 访问日志

- [x] 补齐访问日志筛选, 分区, 分页与展示
  - 旧支持日期/小时/集群/节点/网站/域名/IP/关键词/错误/WAF/分区, 上一页/下一页/每页条数, 慢查询提示, WAF 规则信息, 站点链接, 结构化详情分栏.
  - 新 `AccessLogsPage.tsx:54-79` 只有 day/domain/ip/keyword/hasError/hasWAF, 固定 size 30, 只有下一页; API `servers_components.go:22-86` 不支持 `hour/clusterId/nodeId/partition`.
  - `/servers/logs/partitions` 与 `/servers/logs/has-logs` 前端未调用; 详情仅 JSON textarea (`AccessLogsPage.tsx:233-247`).
- [x] 补齐网站日志实时/今日/历史模式或等价筛选
  - 旧 `servers/server/log`, `log/today`, `log/history` 及自动刷新; 新合并为单一 AccessLogsPage, 缺少部分模式和刷新.

### 3.5 IP 名单与 IPBox

- [x] 补齐 IP 条目字段与操作
  - 旧支持 `type=ip/all`, 单个/批量添加, IP/CIDR/IP 范围, 过期时间, 事件级别, 来源策略/规则组/规则集/网站, 未读状态.
  - 新 `IPListDetailPage.tsx:143-159,280-407` 只有 ipFrom/ipTo/reason, 编辑清空 `expiredAt/eventLevel/type`.
  - 新 API `servers_components.go:712-745` 创建只接收 ipFrom/ipTo/reason 并固定 `Type: "ipv4"`.
- [x] 补齐全局 IP 条目视图与筛选
  - 旧 `servers/iplists/index.go:24-210` 跨名单全局条目页, 支持 `keyword/type/eventLevel/globalOnly/unread`.
  - 新 `IPListsPage.tsx` 只列名单容器; API `servers_components.go:549-598` 只查 `IsPublic: true`.
- [x] 补齐 IP 名单文件导入/导出
  - 旧支持 xlsx/csv/json/txt 上传/下载 (`import.html`, `export.html`).
  - 新 `IPListDetailPage.tsx:469-503` 只有 textarea 文本, API `components_extra.go:1145-1238` 只处理纯文本.
- [x] 补齐 IP 名单绑定 HTTP 防火墙入口
  - 旧 `iplists/bindHTTPFirewallPopup`, `httpFirewall.go`, `unbindHTTPFirewall.go`.
  - 新只有 WAF 策略侧公用名单绑定; IP 名单页无绑定/解绑入口.
- [x] 补齐 IPBox 自定义过期时间
  - 旧 `servers/ipbox/index.html:43-64`; 新 `IPBoxDialog.tsx:73-88` 固定 24 小时.

### 3.6 SSL 证书, ACME, OCSP

- [x] 补齐证书批量上传入口
  - 旧 `uploadBatchPopup.html:11`; 新 API `POST /servers/certs/batch` 存在 (`router.go:231`), 前端未调用.
- [x] 补齐证书上传选项
  - 旧 `uploadPopup.html:15-66` 支持所属用户, 证书类型 `isCA`, 文件/文本模式, 启用开关; 新 `CertsPage.tsx:245-267` 只有文本域.
- [x] 补齐证书列表筛选与展示
  - 旧支持管理员/用户证书切换, 用户筛选, 顶级发行组织, 引用网站, 所属用户; 新 `servers_components.go:90-159` 无 `userId/userType` 且不返回用户/引用数.
  - 旧 `viewCert/viewKey` 新窗口查看; 新只有下载/编辑.
- [x] 补齐 ACME 任务信息与筛选
  - 旧有用户筛选/用户证书切换, 最近执行日志/错误, 自动续期列, 关联证书链接; 新 `AcmePages.tsx` 缺这些, `acmeTaskItem` 不返回日志.
- [x] 补齐 ACME 任务校验与认证方式
  - 旧 `acme/create.go:55-130`, `updateTaskPopup.go:93-165` 校验认证方式, DNS 服务商, 顶级域名格式, 同顶级域, HTTP 禁止通配符.
  - 新 `certs_extra.go:494-560` 只检查 `acmeUserId/domains`; 编辑发送 `authType` 但 API 不接收.
- [x] 补齐 ACME 平台用户归属
  - 旧创建任务/用户支持 `PlatformUserId`; 新前端不提交 `userId`, `AcmeUsersPage` 无用户选择.
- [x] 补齐 OCSP 批量操作
  - 旧支持勾选批量重试/忽略; 新 `AcmePages.tsx:770-909` 只有逐行操作和重置全部.

### 3.7 缓存策略与统计指标

- [x] 补齐缓存策略列表筛选
  - 旧支持集群/关键词/存储类型过滤和集群数; 新 `CachePoliciesPage.tsx:34-196` 无筛选, API `servers_components.go:248-294` 只支持 keyword.
- [x] 补齐缓存策略详情与结构化更新
  - 缺默认缓存条件展示/编辑, 最大内容长度, 内存缓存, 最小空余空间, 文件句柄缓存, 预热超时等; 新 `CachePolicyDetailPage.tsx:236-327,491-549` 仅基础字段 + JSON.
- [x] 补齐缓存清理旧版原因选择
  - 旧 `cache/clean.html` 要求选择操作原因; 新只有确认弹窗.
- [x] 补齐缓存任务详情删除
  - 旧 `cache/batch/task.html:75-78` 有删除和重置; 新 `CacheTaskDetailPage.tsx:80-86` 只有重置.
- [x] 补齐全局缓存任务 key 校验和失败反馈
  - 旧 `cache/batch/index.go:41-72` 调 `ValidateHTTPCacheTaskKeys` 并展示 failKeys; 新 `servers_components.go:394-428` 直接创建, `CacheBatchPage.tsx` 不处理 failKeys.
- [x] 补齐统计指标字段与校验
  - 旧支持对象选择, 周期单位 minute/hour/day/week/month, 数值定义 `${countRequest}/${countConnection}/${countTrafficOut}/${countTrafficIn}`, `expiresPeriod`.
  - 新 `MetricsPage.tsx:207-229`, `MetricDetailPage.tsx:261-286` 只有少量选项; 保存不提交 `expiresPeriod`, API `components_extra.go:1399` 每次写回 0.
- [x] 补齐指标图表旧版示例/交互
  - 旧 `metrics/charts/chart.html` 有图表示例/测试数据; 新只展示实际统计.

### 3.8 WAF

- [x] 补齐 WAF 策略列表搜索与统计
  - 缺关键词/集群搜索, 入站/出站分组数, 集群数; API `servers_components.go:455-493` 只支持 keyword.
- [x] 补齐 WAF 策略创建
  - 缺预置规则组选择和启用开关 (`WAFPoliciesPage.tsx:162-165`, `servers_components.go:495-523`).
- [x] 补齐 WAF 策略编辑
  - 缺模式, 预置分组, 四类动作配置, 日志配置, 区域/省份封禁 HTML, SYN Flood, 最大请求体; 原始 JSON 修改不保存.
- [x] 补齐 WAF 规则编辑器
  - 旧支持 checkpoint 下拉/子参数/组合配置/options/paramFilters/国家省份城市 ISP 选择器/按数据类型切换控件/正则测试.
  - 新 `WAFGroupDetailPage.tsx:31-38,301-360,540-595` 只有纯文本参数/操作符/对比值/描述/大小写/启用.
- [x] 补齐 WAF 动作编辑器
  - 旧按动作类型展示专属参数表单并支持动作排序 (`http-firewall-actions-box.js:683-998`).
  - 新只有动作类型下拉 + 原始 JSON 参数 (`WAFGroupDetailPage.tsx:640-666`), 且 JS Cookie 动作码写错.
- [x] 补齐规则集代码查看/切换
  - 旧 `setCodePopup` 和创建规则集"常规表单/使用代码"切换; 新无入口.
- [x] 补齐 WAF IP 管理
  - 缺策略私有白/黑/灰名单条目 CRUD (旧 `waf/ipadmin/lists.go:22-120`).
  - 缺国家/省份/运营商选择器和例外/限制 URL 模式 (`WAFPolicyDetailPage.tsx:687-777` 使用数字 ID 文本域).
  - IP 检查缺名单/条目详情和编辑入口 (`components_extra.go:974-984` 只返回 `regionCountry`).
- [x] 补齐 WAF 日志
  - 旧按 `FirewallPolicyId/FirewallRuleGroupId/day/partition` 查询并展示 WAF 规则信息; 新 `WAFPolicyDetailPage.tsx:796-809` 只跳转 `/servers/logs?hasWAF=1`.
- [x] 补齐 WAF 导入/导出
  - 旧导出可选入站/出站规则组并下载 JSON, 导入支持 `.json` 文件上传; 新只有只读/粘贴 JSON textarea (`WAFPolicyDetailPage.tsx:812-849`).
- [x] 补齐 WAF 模板升级预览
  - 旧策略详情展示 `upgradeItems` 及默认启用状态; 新 API 不返回, 页面无条件显示"升级模板".
- [x] 补齐 WAF 旧测试占位说明
  - 旧 `waf/test.html` 本身是"暂未开放"占位, 新未保留不构成缺失; 但 WAF IP 管理 `test` 页仍应保留真实能力.

### 3.9 网站分组

- [x] 补齐分组拖动排序
  - 旧 `servers/groups/index.js:2-17`; 新 API `/servers/groups/sort` 存在 (`remaining_gaps.go:1062-1088`), `ServerGroupsPage.tsx` 未调用.
- [x] 补齐分组详情网站列表
  - 旧 `servers/groups/group/index.html:13-84` 有关联网站表, 搜索, 分页, 审核状态; 新 `ServerGroupDetailPage.tsx:26-107` 只有数量.
- [x] 补齐分组反向代理源站与调度
  - 旧有主/备用源站, 调度参数; 新 `ServerGroupDetailPage.tsx:109-201` 只有开关和 7 个字段, API `server_groups_extra.go:119-165` 不处理源站.
- [x] 补齐分组 Pages 自定义页面 CRUD
  - 旧 `http-pages-and-shutdown-box`; 新 `ServerGroupDetailPage.tsx:253-300` 只有 `enableGlobalPages/shutdown`.
- [x] 补齐分组 Headers 完整编辑
  - 新 `ServerGroupDetailPage.tsx:274-289` 只有 ref JSON.
- [x] 补齐分组 WAF 空策略初始化
  - 旧 `groups/group/settings/waf/index.go:43-52` 自动 `InitEmptyHTTPFirewallPolicy`; 新 `ServerGroupExtraSections.tsx` 显示"未配置 WAF 策略".
- [x] 补齐分组缓存/压缩/访问日志/WebP 等字段
  - 新复用 `SERVER_SECTION_META`, 字段少于旧版专用组件.

### 3.10 位置规则, 源站, 调度, 条件

- [x] 补齐位置规则排序
  - 旧 `locations/index.js:19-46` 拖动排序; 新 `ServerSettingsPage.tsx:1312-1493` 无排序控件, API `/locations/sort` 未调用.
- [x] 补齐位置创建条件编辑器
  - 旧 `locations/create.html:44-49` 有 `http-request-conds-box`; 新创建弹窗无 `CondsEditor`.
- [x] 修复位置重写读写数据错配
  - 见 P0 条目.
- [x] 补齐位置反向代理源站/调度
  - 新 `LocationSettingsPage.tsx:154-235` 只有少量 ConfigForm 字段, 无源站列表, 无调度配置.
- [x] 补齐位置 Headers
  - 新只有 ref JSON.
- [x] 补齐服务器/分组/位置源站管理
  - 旧主/备用源站, 协议, 回源 Host, 证书, 专属域名, 端口跟随, HTTP/2, 权重, 超时, 并发/空闲连接, 备注, 启停.
  - 新只管理主源站, 添加/编辑字段极少, 分组/位置无源站 API.
- [x] 补齐调度配置
  - 旧支持 hashKey/stickyType/stickyParam 和完整算法; 新只有 4 个 code 下拉, 位置无调度配置.
- [x] 补齐条件编辑器类型专用控件
  - 旧 `CondsEditor` 对应 15 种条件类型的专用参数/运算符/值组件, 扩展名/MimeType 数组, 国家/省份等选择器, `cond.Init()` 校验.
  - 新 `CondsEditor.tsx:35-109` 硬编码类型/运算符和通用文本框.
- [x] 修复重定向/重写默认值
  - 新重定向默认 `status: 301` 且保存强制 `|| 301`, 旧默认 0; 新重写默认 `withQuery: false`, 旧默认 true (`ServerRuleSections.tsx:62-98,425`).

---

## 四, P1 边缘节点, 集群与 DNS

### 4.1 集群

- [x] 补齐全局节点列表 `/clusters/nodes` 与全局创建节点 `/clusters/createNode`
  - 旧 `clusters/nodes.html:6-50`, `clusters/nodes.go:28-124`; 新路由无 `/clusters/nodes`, 会落入 `/clusters/:clusterId` 被当作集群 ID.
  - 新 API 无跨集群全局节点列表及筛选/排序接口.
- [x] 补齐集群创建字段
  - 旧支持默认缓存/WAF 策略, 禁止未绑定域名, 默认 SSH 认证, 安装目录, 自动 nftables/BBR/系统调优/TRIM, DNS 主域名/子域名/TTL, 严格匹配域名.
  - 新 `ClustersPage.tsx:251-271` 只提交名称/安装目录, API `clusters.go:93-135` 字段不全.
- [x] 补齐集群基础设置字段与保存
  - 缺 `nodeMaxThreads`, `maxConcurrentReads`, `maxConcurrentWrites`, 自动开放端口/远程启动/nftables/BBR/系统调优/TRIM 开关, 授权, SSH 等.
  - `ClusterSettingsPage.tsx:637-720` 未提交并发/线程, 保存会清零.
- [x] 补齐集群安装/升级套件
  - 旧手动安装列表, 远程安装列表(批量安装), 远程升级列表(批量升级), 节点自动注册 `api_cluster.yaml`.
  - 新只有节点详情单节点安装/升级, 无集群级列表/批量接口/注册配置.
- [x] 补齐集群 DNS 解析记录页
  - 旧有节点解析, 网站 CNAME, 同步入口, 问题, 任务, 修改弹窗 (`clusters/cluster/settings/dns/records.html`).
  - 新 `ClusterSettingsPage.tsx:428-516` 只有节点记录只读表.
- [x] 补齐健康检查
  - 旧立即检查展示每节点结果/错误/耗时, 支持 `checkDomain` 校验.
  - 新 API `cluster_settings.go:505-523` 只返回 `count`; 页面只显示检查节点数; 无 `/health/checkDomain` 路由; `interval/count` 映射错误.
- [x] 补齐集群高级设置
  - 全局服务配置只有 9 个字段 (`ClusterSettingsPage.tsx:959-975`), 缺域名绑定/审核/请求头/性能/Ln 等.
  - DDoS 配置只有 JSON (`:1021-1022`), 缺结构化 TCP 表单和校验.
  - 防火墙动作只有事件级别/动作类型/参数 JSON 文本 (`:398-401`), 缺按类型参数校验.
  - WebP 无质量边界/校验; 统计指标弹窗丢弃统计对象/周期/数值/状态列.
- [x] 补齐集群列表字段
  - 旧显示时区, 网站数, DNS 域名链接, 常用集群, 需升级节点; 新 `ClustersPage.tsx:182-190` 缺网站数/时区/常用入口.
- [x] 补齐集群设置 DNS 校验
  - 旧 `cluster/settings/dns/index.go:89-120` 校验主/子域名格式, 占用, `ConfirmResetDomain`; 新 `cluster_settings.go:283-295` 直接更新.
- [x] 补齐集群/授权/分组/区域删除前置校验
  - 见删除校验章节.

### 4.2 节点

- [x] 补齐节点创建字段
  - 旧 `createNode.html:37-44,59-80` 支持 DNS 线路, 副集群; 新 `NodeCreateWizardPage.tsx:167-235` 缺这些字段, API `clusters.go:422-430` 不接收.
- [x] 补齐节点更新字段
  - 旧支持主/从集群, IP 集合, 分组, 区域, 级别, L2/Ln 地址, 同步 IP 名单, 启用状态.
  - 新 `NodeDetailPage.tsx:667-697`, `clusters.go:796-822` 只有名称/分组/区域/启用.
- [x] 补齐节点 IP 地址管理
  - 旧支持添加/修改 IP, CIDR/范围解析, 公开访问, 在线状态, 备注, 阈值, 专属集群.
  - 新 `NodeDetailPage.tsx:324-352,699-709` 只有简单添加/删除; API `clusters.go:972-1010` 无解析/阈值/集群, `cluster_settings.go:738-754` 更新缺字段, 前端未调用 PUT.
- [x] 补齐节点详情信息
  - 旧展示 DNS 线路/记录, 备用/租期, IP 名单同步, 缓存容量, CPU 线程, API 地址, 运行状态, exePath, 升级提示, API 连接质量, 时间偏差.
  - 新 `NodeDetailPage.tsx:430-509`, `clusters.go:757-781` 缺这些字段; 新 API 未做旧版 60 秒活跃度过滤.
- [x] 补齐节点列表筛选与行内操作
  - 旧支持分组/区域/在线状态/安装状态/级别/关键词筛选, 行内 DNS 线路/上线/启停/安装.
  - 新 `ClusterDetailPage.tsx:300-390` 只有分页和详情/删除.
- [x] 补齐节点设置 cache/dns/ddos/system
  - Cache 缺附加缓存目录编辑, API 解析数组错误 (P0).
  - System 缺 DNS 解析器/API 节点地址控件, 只有 `maxCPU/bypassMobile`.
  - DDoS 只有 JSON 且无节点级状态检查路由 (`node/settings/ddos-protection/status` 缺失).
- [x] 补齐节点日志页筛选与列
  - 旧支持标签/集群/节点/关键词/级别/日期筛选, 显示集群/节点/网站列, 按节点全部已读.
  - 新 `NodeLogsPage.tsx:175-227,266-274` 只有日期/级别/关键词, 缺标签/集群/节点筛选和列; API 支持部分参数但前端未用, 响应未返回集群/节点/网站名称.
- [x] 补齐同步任务列表
  - 缺任务类型本地化, 节点/网站目标展示; 新 `NodeTasksPage.tsx:162` 直接显示 `t.type` 原始代码.

### 4.3 DNS

- [x] 补齐 DNS 域名节点/网站解析详情
  - 旧 `dns/providers/provider.js:114-134` 打开线路/集群/节点/网站弹窗; 新 `DNSDetailsPages.tsx:764-831` 只展示域名设置和关联集群.
  - 新 API `/dns/domains/:domainId/servers` 与 `/nodes` 已实现 (`remaining_gaps.go:639-747`) 但前端未调用; `dns_extra.go:370-383` clusters 无 `isOk`; 节点接口只检查第一条线路.
- [x] 补齐 DNS 集群详情操作
  - 缺自动 CNAME 记录编辑 UI, 节点解析记录修改, 网站解析记录修改/删除, 问题修复/任务删除按钮.
  - `DNSDetailsPages.tsx:246-310` 问题与任务 tab 只读.
- [x] 补齐 DNS 服务商筛选与字段
  - 旧支持关键词/域名/类型筛选; 新 `DNSProvidersPage.tsx:149-228` 无筛选, API `dns.go:124-171` 只接受 keyword/type.
  - 旧创建/编辑按厂商展示专用字段并校验, 支持最小 TTL; 新只有 JSON 参数, API `dns.go:174-209` 不接收 `minTTL`.
  - 旧删除检查集群/ACME 引用; 新 `dns.go:212-231` 直接删除.
- [x] 补齐 DNS 域名删除保护与格式校验
  - 旧 `dns/domains/delete.go:19-30` 检查集群引用; 新 `dns_extra.go:416-434` 直接删除.
  - 旧 `dns/domains/createPopup.go:42-47`, `updatePopup.go:62-67` 校验域名格式; 新 `dns_extra.go:316-341,387-413` 仅 trim/lower.
- [x] 补齐 DNS 问题修复交互
  - 旧 `dns/issues/updateNodePopup.go:23-79`, `syncDomain.go`; 新 `DNSIssuesPage.tsx:76-96` 只跳转设置页, 未调用 `/dns/issues/sync-domain` 与 `/dns/issues/node-dns`.
  - GET `/dns/issues/node-dns/:nodeId` 当前不可用 (P0).
- [x] 补齐 DNS 任务对象展示与自动刷新
  - 旧任务列表显示集群/节点/网站/域名对象; 新 `dns.go:332-350` 只返回 `clusterName/domainName`, 缺 node/server 目标; 新页面缺自动刷新.

### 4.4 区域, 授权与节点分组

- [x] 补齐区域排序与计数
  - 旧区域列表显示节点数并支持拖动排序; 新 `RegionsPage.tsx:122-159` 无节点数/排序; API 不返回 `countNodes`; `/clusters/regions/sort` 未调用.
- [x] 补齐全区域节点视图
  - 旧 `/clusters/regions/nodes` 支持全部区域筛选; 新只有 `/clusters/regions/:regionId/nodes`.
- [x] 补齐节点分组排序与计数
  - 旧分组列表显示节点数并支持拖动排序; 新 `ClusterDetailPage.tsx:528-556` 无节点数/排序; `/clusters/:clusterId/groups/sort` 未调用.
- [x] 补齐 SSH 认证列表/详情/校验
  - 缺关键词搜索, 集群数/节点数, 详情密码/私钥/私钥密码展示; 新创建/更新不校验认证方式, 用户名和私钥格式.

---

## 五, P1 用户, 管理员, 日志, 数据库, API 节点

### 5.1 平台用户

- [x] 补齐用户列表筛选
  - 旧支持"全部/待审核", `mobileIsVerified`, 实名提交状态; 新 `UsersPage.tsx:187-205` 只有 keyword.
  - 新 API `users_admins.go:20-46` 不支持 `verifying/mobileIsVerified`.
- [x] 补齐用户创建字段
  - 旧支持所属集群, 功能类型, 手机号, 联系电话, 邮箱, OTP, 备注; 新 `UsersPage.tsx:343-356` 缺所属集群/功能/联系电话/OTP.
- [x] 补齐用户修改字段
  - 旧支持 `tel`, `bandwidthAlgo`, `otpOn`, 实名信息; 新 `UserDetailPage.tsx:317-330` 缺这些字段, API 不接收/保存.
- [x] 补齐用户详情展示
  - 旧展示拒绝状态/原因, 认证邮箱, 注册 IP/地区, 带宽算法, OTP 状态/二维码/密钥; 新 `UserDetailPage.tsx:229-307` 缺这些.
- [x] 修复被拒绝用户无法重新审核
  - `UserDetailPage.tsx:236-239` 仅在 `!user.isVerified` 显示审核按钮; 旧支持 `isRejected` 后重新审核.
- [x] 补齐用户 OTP 开关/二维码
  - 见全局 OTP 条目.

### 5.2 系统管理员

- [x] 补齐管理员列表搜索与弱密码筛选
  - 旧支持 `keyword/hasWeakPassword`, 返回 `otpLoginIsOn/hasWeakPassword`; 新 `AdminsPage.tsx` 无搜索/弱密码筛选, API 只支持 keyword.
  - 仪表盘弱密码提示跳转 `/admins` 后无法筛选弱密码账号.
- [x] 补齐管理员 OTP 开关/二维码/密钥/下载
  - 见全局 OTP 条目.
- [x] 补齐 AccessKey 最后访问时间
  - 旧列表显示 `accessedTime`; 新 API `users_admins.go:510-518` 与 `AdminDetailPage.tsx:287-318` 未返回/展示.
- [x] 补齐管理员模块权限选项
  - 新硬编码 8 项; 旧 `configloaders/admin_module.go:207-281` 还有 finance 及 Plus 模式模块.

### 5.3 审计日志

- [x] 补齐审计日志权限保护 (P0).
- [x] 补齐审计日志来源区域展示与清除条件按钮.
- [x] 确认清理/删除/设置/导出流程与旧版一致.

### 5.4 数据库节点

- [x] 补齐数据库节点版本与用量展示
  - 旧 `db/index.html:19-27`, `db/node.html:16-22`; 新 `DBNodesPage.tsx:142-185`, `DBNodeDetailPage.tsx` 不展示.
  - 新 API `logs_db_settings.go:150-168`, `misc_extra.go:49-58` 丢弃 `Version/Size`.
- [x] 补齐数据库节点日志筛选与分页
  - 旧支持 `dayFrom/dayTo/level/keyword` 和分页; 新 `DBNodeDetailPage.tsx:95-96` 固定 page=1,size=50; API `misc_extra.go:188` 已支持参数.
- [x] 补齐数据库节点创建启用开关
  - 旧 `db/createPopup.html:60-65`; 新 `logs_db_settings.go:205-215` 固定 `IsOn: true`, 前端弹窗无开关.
- [x] 补齐数据表清理排序
  - 旧 `settings/database/clean.html`, `db/clean.html` 支持按表名/大小排序; 新无排序/筛选.
- [x] 补齐旧 `api_db.yaml` 兼容解析 (P1).

### 5.5 API 节点

- [x] 补齐 API 节点删除保护
  - 旧 `settings/api/delete.go:20-38` 禁止删除最后一个可用节点; 新 `logs_db_settings.go:464-485` 直接删除.
- [x] 补齐 API 节点监控字段
  - 旧展示 gRPC/HTTP 地址, 版本, CPU/内存, 离线/升级状态, 证书, 监听端口, 主程序位置; 新列表/详情只展示名称/访问地址/版本/状态/主节点/启用.
  - 新 API `logs_db_settings.go:420-461` 不返回 REST 地址/CPU/内存/升级字段.
- [x] 补齐 API 节点日志筛选与分页
  - 旧支持 `dayFrom/dayTo/level/keyword` 和分页; 新 `APINodeDetailPage.tsx:84-86` 固定 page=1,size=50; API `misc_extra.go:753-788` 已支持.
- [x] 补齐 API 方法耗时统计筛选/排序
  - 旧支持 `method/tag/order` (平均耗时/峰值/调用次数); 新 `APINodeDetailPage.tsx:347-391` 只有前端 keyword 过滤.
- [x] 补齐 API 节点安装页下载与步骤
  - 旧 `settings/api/node/install.html:18-33` 下载 `api.yaml/db.yaml`; 新 `APINodeDetailPage.tsx:296-330` 只有只读文本/复制, 无下载/步骤.
- [x] 补齐 API 节点升级校验流程
  - 旧 `upgradePopup.js:19-37` 轮询 `/upgradeCheck`; 新 `APINodeDetailPage.tsx:114-126` 只发一次 POST 即提示完成, `/upgrade-check` 未调用.
- [x] 补齐 API 节点创建/修改结构化配置
  - 旧支持 GRPC 监听端口, HTTPS 证书, REST 监听端口, GRPC/REST 访问地址; 新创建只有名称/描述/访问地址/主节点, 修改页只有 5 个字段 + 折叠 JSON.

---

## 六, P1 删除前引用校验与校验回归

- [x] 集群删除前检查网站引用 (`clusters/cluster/delete.go:25-33` vs `clusters.go:302-323`).
- [x] 节点分组删除前检查节点引用 (`groups/delete.go:16-25` vs `clusters.go:1091-1111`).
- [x] 区域删除前检查节点引用 (`regions/delete.go:18-26` vs `clusters_extra.go:215-235`).
- [x] SSH 认证删除前检查集群/节点引用 (`grants/delete.go:18-37` vs `clusters_extra.go:373-392`).
- [x] DNS 服务商删除前检查集群/ACME 引用 (`dns/providers/delete.go:21-42` vs `dns.go:212-231`).
- [x] DNS 域名删除前检查集群引用 (`dns/domains/delete.go:19-30` vs `dns_extra.go:416-434`).
- [x] 证书删除前检查网站/API 节点引用 (`servers/certs/delete.go:19-37` vs `servers_components.go:224-244`).
- [x] ACME 用户删除前检查任务引用 (`acme/users/delete.go:18-25` vs `certs_extra.go:288-306`).
- [x] 缓存策略删除前检查集群引用 (`cache/delete.go:16-24` vs `servers_components.go:334-354`).
- [x] WAF 策略删除前检查集群引用 (`waf/delete.go:18-25` vs `servers_components.go:525-545`).
- [x] API 节点删除前检查最后可用节点 (`settings/api/delete.go:20-38` vs `logs_db_settings.go:464-485`).
- [x] 恢复网站域名重复校验, CNAME 格式/长度/唯一性校验, HTTPS 端口范围/80 端口冲突校验.
- [x] 恢复 ACME 认证方式/DNS 服务商/顶级域名格式/通配符校验.
- [x] 恢复全局缓存任务 key 校验.
- [x] 恢复旧 `settings/database/clean` 表名/大小排序.
- [x] 恢复旧 `settings/server` HTTPS 启用必须选证书校验.
- [x] 恢复旧 `settings/login` 确认密码校验.
- [x] 恢复旧 `settings/ui` 未提交字段零值覆盖保护.
- [x] 恢复旧 `settings/security` 国家/省份选择器 (当前数字 ID 文本域).
- [x] 恢复旧 `clusters/regions` / `clusters/groups` / `servers/groups` / `servers/locations` 排序 UI.
- [x] 恢复旧 `servers/redirects` 默认状态码 0 与 `servers/rewrite` 默认 `withQuery: true`.

---

## 七, P2 字段级/交互级简化 (JSON 兜底与次要项)

- [x] 集群 DDoS 防护改为结构化表单 (`ClusterSettingsPage.tsx:1021-1022` 当前 `fields={[]}`).
- [x] 节点 DDoS 防护改为结构化表单 (`NodeSettingsPage.tsx:428-435` 当前 `fields={[]}`).
- [x] 节点 System 设置补齐 DNS 解析器和 API 节点地址控件.
- [x] 节点 Cache 设置补齐附加缓存目录编辑.
- [x] 集群全局服务配置补齐域名绑定/审核/访问日志/性能/Ln 等字段.
- [x] 分组 HTTP Headers 改为完整 Header 策略编辑.
- [x] 位置 HTTP Headers 改为完整 Header 策略编辑.
- [x] 分组 Pages 改为自定义页面 CRUD.
- [x] 位置反向代理补齐调度/重试/超时/回源 Host 等字段.
- [x] 缓存策略修改页补齐默认缓存条件/容量/内存/超时等结构化字段.
- [x] WAF IP 管理入站配置改为结构化表单.
- [x] WAF 规则集配置/动作参数改为结构化编辑.
- [x] API 节点修改页补齐监听/证书/REST 配置结构化字段.
- [x] DNS 服务商 API 参数改为厂商专用表单.
- [x] 服务器/分组/位置压缩/缓存/WebP/UA/Referers/RequestLimit/AccessLog/Web 等通用设置补齐旧字段.
- [x] 恢复流量限制提示页模板按钮.
- [x] 恢复统计指标图表示例/测试数据交互.
- [x] 恢复 IP 名单条目列表的来源策略/规则组/规则集/网站/过期时间/事件级别列.
- [x] 恢复访问日志列表的节点/网站/区域/WAF/缓存/耗时信息展示.
- [x] 恢复网站统计的 `statIsOn` 提示.
- [x] 恢复服务器日志实时/今日/历史模式及自动刷新.
- [x] 恢复节点同步任务类型本地化与节点/网站目标展示.
- [x] 恢复旧 `about/qq` 不计入 (旧版无视图无模板调用, 属于死入口).

---

## 八, 新 API 已存在但前端未接入清单

- [x] `/auth/ticket` (仅 POST API, 无页面/调用).
- [x] `/settings/lang/switch`.
- [x] `/settings/api-nodes/:nodeId/upgrade-check`.
- [x] `/dns/domains/:domainId/servers`, `/dns/domains/:domainId/nodes`.
- [x] `/dns/issues/sync-domain`, `/dns/issues/node-dns`.
- [x] `/servers/certs/batch`.
- [x] `/servers/groups/sort`.
- [x] `/servers/:serverId/settings/rewrite/sort`.
- [x] `/servers/:serverId/locations/sort`.
- [x] `/servers/logs/partitions`, `/servers/logs/has-logs`.
- [x] `/servers/conds/options`, `/servers/conds/validate` (validate 已用, options 未用).
- [x] `/servers/users/options`.
- [x] `/ui/options/countries|provinces|providers|cities|event-levels`.
- [x] `/settings/sys`.
- [x] `/servers/:serverId/settings/access/random` (旧版 Plus 认证随机密钥, 按社区范围确认).
- [x] `/ui/theme`, `/ui/theme/switch` (按 `AGENTS.md` 主题改为本地色相, 属设计替换, 需确认是否保留 API).

---

## 九, `LEGACY_PARITY_CHECKLIST.md` 误报说明

- 747 个非测试 action 文件均在清单第 8 节列出, 5 个未列文件均为 `_test.go`; 文件映射数量本身完整, 但清单有 2 个重复行: `ui/theme.go`, `servers/server/settings/index.go`.
- 清单状态统计约为已覆盖 564, 内部支撑 180, 旧版占位 3; 大量"已覆盖"只表示 API 存在或页面有近似替代, 不能作为功能等价依据.
- 重点误报条目:
  - `:12` 仪表盘: 缺指标图表/无节点引导/攻击流量/权限跳转.
  - `:13` 消息: 单条已读写反, 缺当前页已读/类型链接.
  - `:21` 网站列表/创建: 创建字段, 列表筛选/排序/状态检查缺失.
  - `:28` TCP/TLS/UDP: 只有 `isOn` 开关.
  - `:30` reverseProxy/origins: 缺备用源站和大多数字段.
  - `:31,35,41,45` WAF/分组/位置/通用设置: 大量字段和交互缺失.
  - `:32` locations: 缺排序, 路由级源站/调度, 路由级 rewrite 错配.
  - `:38` 日志: 缺集群/节点/小时/分区/分页/结构化详情.
  - `:40` 分组: 缺排序, 成员网站列表, 分组源站, Headers/Pages 完整交互.
  - `:43` 证书: 缺批量上传, 用户归属/筛选, ACME 日志/用户归属.
  - `:44` 缓存组件: 缺列表过滤和默认缓存条件结构化编辑.
  - `:48` IP 名单: 访问日志死链, 字段/筛选/文件导入导出缺失.
  - `:49` IPBox: 基本覆盖但过期时间固定 24 小时.
  - `:55,56,58,62,86` 集群/节点/IP/日志: 全局节点页, 批量安装升级, 字段清零, 日志筛选等缺失.
  - `:71,72,73,74,287,300` DNS: 节点/网站详情, 服务商筛选/TTL/校验, 问题 GET 不可用, 任务目标缺失.
  - `:81,83` 用户/管理员 OTP: 仅 API 存在, 新前端无入口.
  - `:84` 审计日志: 删除/清理权限未在 API 强制.
  - `:85` 数据库节点: 版本/用量, 日志筛选分页, 创建启用开关等缺失.
  - `:92` 界面设置/语言切换: 只剩 4 字段且无上传; 语言切换仅 API.
  - `:98` API 节点: 删除保护, 监控字段, 日志筛选, 方法排序, 安装下载, 升级校验缺失.
  - `:306` `index/initPassword.go`: 映射到 `/setup` 不等于旧流程.
  - `:316` `login/ticket.go`: 只有 POST API, 无 SPA 页面.
  - `:373-374` 批量上传证书: 前端无调用.
  - `:438` WAF 更新: 多数策略字段不可编辑.
  - `:523-526` IP 名单导入导出: 只有纯文本子集.
  - `:561` 指标更新: 保存重置 `expiresPeriod`.
  - `:572` 访问日志详情: 退化为 JSON textarea.
  - `:602` FastCGI: 保存字段名错配.
  - `:606,614` 非标 Header / updateSetPopup: 无接口/UI.
  - `:637,655-659` 位置 Headers/源站/调度/rewrite: 缺失或数据错配.
  - `:839` `ui/download.go`: 前端无通用调用/安装页下载入口.
  - `:849` `ui/theme.go`: API 存在但前端未调用, 属设计替换.

---

## 十, 已确认覆盖或不应计入缺失的部分

- 主题色: 按 `AGENTS.md` 改为本地 `localStorage` 色相, 属设计替换; API `/ui/theme*` 仍保留.
- 持久提示 `tip-message-box`, 复制 `ClipboardText`, 登录 OTP, 恢复模式, 安装向导主体, 迁移向导主体, 个人资料/退出, 主菜单结构与收起: 已有对应实现.
- 旧版占位页不计入缺失: `servers/server/settings/unix`, `settings/upgrade`, `settings/backup`, `servers/components/log`, `servers/components/waf/test`.
- 旧版死入口不计入缺失: `about/qq`, `clusters/cluster/settings/message`, `clusters/cluster/node/settings/schedule`, `clusters/cluster/installNode`.
- 旧版未使用公共脚本不计入缺失: `world.js`, `world-countries-map.js`, `quill`.
- 基础 CRUD 已覆盖但字段/交互不完整: 集群/节点/区域/授权基础 CRUD, 节点创建向导和单节点启停/安装, DNS 集群同步/服务商 CRUD/域名 CRUD/任务删除清空, 用户/管理员基础 CRUD, 网站分组/位置/缓存/WAF/证书/指标/IP 名单基础页面, 访问认证社区版 `basicAuth/subRequest`, 服务器级重写规则, 网站删除, WebSocket, 访问日志队列设置, 缓存刷新/预热任务执行, 证书详情/下载/ACME 基础 CRUD, 指标图表, 服务器统计表格.

---

## 十一, 建议修复顺序

1. 先修 P0: 消息已读, `/setup/confirm` 保护, `/initPassword`, 自动路由守卫, 审计日志权限, FastCGI/位置 rewrite/WAF 策略保存, 集群字段清零, 节点缓存解析, DNS 问题 GET, 节点删除 RPC, 两个死链, TCP/UDP 创建, 监听 Host 清空, IP 条目/用户/域名数据覆盖.
2. 再补 P1 核心功能块: 全局登录/设置/消息/仪表盘, 网站创建/列表/基础设置/通用字段/Headers/日志/IP 名单/证书/缓存/指标/WAF/分组/位置/源站, 集群节点批量安装升级/节点字段/DNS 详情与服务商, 用户/管理员 OTP 与字段, API/DB 节点监控与筛选.
3. 最后处理 P2 字段级/JSON 兜底项和删除前引用校验/校验回归.
4. 修复后重新核对 `Admin/web/LEGACY_PARITY_CHECKLIST.md`, 将其状态拆分为"接口存在", "前端结构化页面存在", "仅 JSON 兜底", "未实现/死入口".
