# TODO

以下记录社区版中仍有源码但被禁用或不完整的功能, 以及可以优先补完的改动. 主要空占位实现已从仓库移除, 部分强耦合模块的残留见文末说明.

## 一, 有源码但被禁用或不完整

### 用户与账号

- 用户登录: `API/internal/rpc/services/users/service_user.go` 的 `LoginUser` 已实现用户名/邮箱/手机号登录, 但开头被 `if !teaconst.IsPlus` 拦截并返回非商业版提示.
- 用户注册配置: `Common/pkg/userconfigs/user_register_config.go` 已有注册开关, 审核, 实名要求, 邮箱激活, 手机验证, 默认功能等配置结构, 但 Admin 没有用户设置页面.
- 用户功能权限: `Admin` 已有 `users/features` 页面与 `VerifyUser`, `FindUserFeatures`, `UpdateUserFeatures` 接口, 但菜单与创建用户表单被 `teaIsPlus` 隐藏, `users/createPopup.go` 的功能分配被 `teaconst.IsPlus` 包裹.
- 用户审核: `users/index.go` 已支持待审核筛选, 手机号绑定筛选,  `verifyPopup` 审核流程已存在, 但待审核标签和手机筛选被 `teaIsPlus` 隐藏.
- 用户实名认证: `API/internal/rpc/services/service_user_identity.go` 与 DAO 完整, Admin 缺少 `/users/identity` 页面, 当前用户列表的实名未审核链接会 404.
- 用户端 `edge-user`: `API/internal/instances/instance.go` 的 `SetupUserNode` 只在 Plus 模式执行, 社区版没有用户端程序与用户端页面.
- 用户计费: `FindUserPriceInfo`, `UpdateUserPriceType`, `UpdateUserPricePeriod` 接口保留在接口定义中, 社区版无实现.
- 商业授权: `authority` 模块缺少授权 Key 校验实现, 社区版 `IsPlus` 固定为 false.
- `Admin/internal/web/actions/default/users/otpQrcode_ext.go` 仍使用默认产品名, 可改为读取 UI 配置中的 `productName`.

### 套餐与配额

- 套餐: `PlanDAO` 与 `PlanConfig` 有大部分实现, `PlanService` 与 `UserPlanService` 已移除; `UserPlanDAO` 的计数, 列表, 按网站查询仍返回空.
- 网站套餐: `UpdateServerUserPlan` 与 `CheckServerPlanQuota` 已实现, Admin 缺少套餐页面和选择套餐入口.
- 套餐执行: 节点侧消费套餐的逻辑已移除, 需要重新实现站点配额, 流量限制, 带宽限制, 域名数/网站数限制和过期拦截.
- 套餐统计: `UserPlanStat` 与 `UserPlanBandwidthStat` 部分存在, 但 `IncreaseUserPlanStat` 的社区实现已移除.
- 节点数量配额: `API/internal/const/vars.go` 的 `MaxNodes` 与 Admin 授权限额展示需要配合授权系统实现.

### 节点与集群

- 节点级别与 Ln 地址保存: `API/internal/db/models/node_dao.go` 中 `level`, `lnAddrs` 保存仍被 `if teaconst.IsPlus` 包裹; `Admin` 的 `CanUpdateLevel` 只允许 1 级, 页面级别字段被 `teaIsPlus` 隐藏.
- DNS 包含 Ln 节点: `IncludingLnNodes` 配置与 DNS 同步逻辑完整, 但集群 DNS 与更新集群弹窗的复选框被 `teaIsPlus` 隐藏.
- 域名审核: 后端创建/修改域名审核, 审核接口和 Admin 域名审核页面完整, 但集群全局配置中的"域名审核"区块仍被 `teaIsPlus` 隐藏.
- 健康检查按 IP 上下线: `health_check_executor.go` 已有 IP 健康计数, 上下线和消息逻辑, 但入口仍被 `if teaconst.IsPlus` 限制.
- IP 阈值: Admin 阈值组件 `node-ip-address-thresholds-box.js` 与后端 CRUD 完整, 但页面行和提交字段被 `teaIsPlus` /`teaconst.IsPlus` 限制; 自动触发 `FireThresholds` 已移除, 需要重新实现.
- 节点阈值: `NodeThresholdService` 与 DAO CRUD 完整, 缺少 Admin 页面和 `FireNodeThreshold` 触发逻辑.
- 智能调度/节点动作: `NodeService` 中相关 RPC 已不在社区实现, `NodeConfig` 仍保留部分字段, 需要完整实现调度, 动作条件与复制功能.
- 网络与安全策略: `NetworkSecurityPolicy` 配置结构保留, 集群/节点 RPC 与执行逻辑未实现.
- 节点 IP 自动检测: `CheckNodeIPAddresses` 已移除, DNS 同步中目前按空值处理, 需要实现从节点 IP 列表选择地址的逻辑.
- 自定义 IP 库: `Common/pkg/iplibrary` 与 `service_ip_library*` 存在, Admin 缺少页面, Node 已无 `reloadIPLibrary` 调用.
- 商业版节点/用户端安装包: `Instance` 中 `-plus` 包选择与 `edge-user` 安装逻辑需要按后续方案处理.
- 集群自定义页面策略: 配置和部分 API 存在, 节点任务执行已移除, 需要重新实现 Node 侧同步与页面替换.
- HTTP/3: 集群 HTTP/3 策略与 HTTPS 面板入口已在清理中移除, 如需恢复需要完整实现 QUIC 监听, 请求处理与策略同步.
- TOA: TOA 配置, 管理器和 `origin_utils.go` 中的 TOA 连接逻辑已移除, 如恢复需基于 `toa/` 辅助程序重新接入.

### 缓存与网站功能

- 过时缓存 `Stale`: Node 与 Admin 组件实现完整, 仅被 `http-cache-config-box.js` 的 `isPlus()` 隐藏.
- Sendfile: `HTTPCacheStorageFile` 配置与 Node 缓存路径存在, `HTTPWriter.canSendfile` 已移除, 需要重新实现从缓存 Reader 取文件句柄并走 sendfile.
- MMAP 缓存读取: `EnableMMAP` 配置存在, `tryMMAPReader` 与 `MMAPFileReader.CopyBodyTo` 已移除, 可基于文件 mmap 重新实现.
- 页面优化: `HTTPPageOptimizationConfig` 配置保留, `MinifyResponse` 已移除, 需要引入 HTML/CSS/JS minify 实现和 Admin 页面.
- 边缘脚本: 请求脚本配置结构与 `HTTPWeb.RequestScripts` 字段保留, JS 运行时不在仓库中, 需要引入脚本引擎并实现脚本库, 用户脚本审核与执行事件.
- 网站配置复制: `CopyServerConfig` RPC 与 DAO 复制函数已移除, 可重新实现向其他网站/分组/集群/用户复制配置.
- 访问日志策略: 模型, DAO 与 RPC 定义已删除, 如需要可基于 `Common/pkg/serverconfigs/access_log_storage_*` 重新实现日志策略与多存储分发.
- 缓存策略 UI: `servers/components/cache` 中的 Sendfile 与过时缓存配置 UI 仍可复用.
- 节点日志标签: `nodelogutils/utils.go` 仍只有监听, WAF, 访问日志三个标签, 可按需补脚本等标签.

### 用户端与商业模块残留 (耦合代码, 待清理或重做)

- 智能 DNS: `API/internal/db/models/ns_*` 与 `nameservers/ns_*` 仍有模型/基础 DAO 残留, `Admin` 与 API 无完整 NS 服务和页面.
- 消息通知: `message_task`, `message_receiver`, `message_recipient`, `message_media` 等模型仍持有结构, RPC 与页面缺失; `MessageReceiverDAO` 仍被集群配置概要引用.
- 区域监控: `report_*` 模型与 reporter 工具仍在, Admin 页面与 RPC 服务缺失.
- 用户节点: `UserNode` 模型仍被 API 鉴权和统计引用, 用户端节点程序缺失.
- 高防, 财务, 工单, 文章等模型/接口/语言残留已删除, 如需恢复需作为独立模块重新引入.
- IP 库核心 `Common/pkg/iplibrary` 仍被社区版使用, 不属于占位实现, 应保留.

## 二, 可以顺手实现

### 第一梯队: 只差开关或少量改动

- 过时缓存: 去掉 `http-cache-config-box.js` 中 `isPlus()` 条件.
- 域名审核: 去掉 `global-server-config/index.html` 中域名审核区块的 `teaIsPlus` 条件.
- 用户审核与功能权限: 放开 `users/index.html` 待审核标签与手机筛选, 放开 `users/@user_menu.html` 的功能菜单, 放开 `users/createPopup.html` 与 `users/createPopup.go` 的功能分配.
- 节点级别与 Ln 地址: 去掉 `node_dao.go` 中 `level`/`lnAddrs` 保存的 `IsPlus` 判断, 放开 `CanUpdateLevel`, 放开 Admin 节点更新页的级别字段.
- DNS 包含 Ln 节点: 放开集群 DNS 设置与更新集群弹窗的复选框.
- IP 阈值管理界面: 放开 `nodes/ipAddresses/createPopup.html` 与 `updatePopup.html` 的阈值行, 去掉两个 action 中 `ThresholdsJSON` 的 `IsPlus` 判断.
- 健康检查按 IP 上下线: 去掉 `health_check_executor.go` 中的 `if teaconst.IsPlus`.
- 用户登录 API: 去掉 `LoginUser` 开头的 `if !teaconst.IsPlus`, 仅恢复后端登录接口, 用户端页面仍需实现.
- 小修补: `nodelogutils` 增加脚本标签, `otpQrcode_ext` 读取 UI 产品名, DNS 提供商更新补齐 `dnsla` 分支.

### 第二梯队: 补一个函数或一个服务

- IP 阈值触发: 重新实现 `FireThresholds` 的阈值匹配和上线/下线/通知/切换备用 IP/WebHook 动作.
- 节点阈值触发: 重新实现 `FireNodeThreshold` 和通知发送.
- 套餐基础接口: 恢复 `PlanService`/`UserPlanService` 包装现有 DAO, 补齐 `UserPlanDAO` 的计数/列表/按网站查询.
- 自定义 IP 库后台页面: 包装已有 `IPLibrary*` RPC, 补 Admin 页面并恢复节点 `reloadIPLibrary`.
- 网站/集群/节点看板页面: 后端 `ServerStatBoard` 数据组合能力可复用, 补页面与入口.
- 访问日志策略: 基于已有存储配置实现策略 CRUD 与写入分发.
- nftables 集合恢复: 参考 `firewall-server/internal/firewalls/nftables` 的历史实现思路恢复过期元素加载.
- MMAP 缓存读取与 Sendfile: 补 `tryMMAPReader`, `MMAPFileReader.CopyBodyTo`, `HTTPWriter.canSendfile`.
- 用户实名认证后台页面: 基于已有 RPC/DAO 补 `/users/identity` 管理与审核.

### 第三梯队: 需要完整设计或较大改造

- 页面优化 minify, OSS 源站, HLS, HTTP/3, CC 防护, 5 秒盾, Ln 转发, TOA, 边缘脚本运行时, 智能 DNS, 用户端, 消息通知, 高防与财务计费模块.
