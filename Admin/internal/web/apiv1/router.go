// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"net/http"
	"runtime/debug"

	"github.com/TeaOSLab/EdgeAdmin/internal/configloaders"
	"github.com/gin-gonic/gin"
	"github.com/iwind/TeaGo"
	"github.com/iwind/TeaGo/logs"
)

// Prefix API前缀
const Prefix = "/api/v1"

var engine = newEngine()

func init() {
	TeaGo.BeforeStart(func(server *TeaGo.Server) {
		server.All(Prefix, serve)
		server.All(Prefix+"/:rest(.*)", serve)
	})
}

func serve(writer http.ResponseWriter, request *http.Request) {
	// TeaGo会将路径参数附加到Query中, 这里移除
	if query := request.URL.Query(); query.Has("rest") {
		query.Del("rest")
		request.URL.RawQuery = query.Encode()
	}
	engine.ServeHTTP(writer, request)
}

func newEngine() *gin.Engine {
	gin.SetMode(gin.ReleaseMode)

	var e = gin.New()
	e.HandleMethodNotAllowed = true
	e.RedirectTrailingSlash = false
	e.Use(gin.CustomRecovery(func(c *gin.Context, recovered any) {
		logs.Errorf("[api/v1]panic: %v\n%s", recovered, string(debug.Stack()))
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器内部错误")
	}))

	e.NoRoute(func(c *gin.Context) {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "接口不存在")
	})
	e.NoMethod(func(c *gin.Context) {
		respondError(c, http.StatusMethodNotAllowed, errorCodeMethodNotAllowed, "请求方法不支持")
	})

	var v1 = e.Group(Prefix)
	v1.Use(apiSecurityMiddleware())

	v1.GET("/health", handleHealth)
	v1.GET("/system/status", handleSystemStatus)
	v1.GET("/setup/status", handleSetupStatus)
	v1.POST("/setup/detect-db", handleSetupDetectDB)
	v1.POST("/setup/validate-db", handleSetupValidateDB)
	v1.GET("/recover/status", handleRecoverStatus)
	v1.POST("/auth/login", handleLogin)
	v1.POST("/auth/otp", handleLoginOTP)
	v1.POST("/auth/logout", handleLogout)

	var authed = v1.Group("")
	authed.Use(requireAuth())
	authed.GET("/auth/me", handleMe)
	authed.GET("/dashboard", handleDashboard)

	// Messages & badges
	authed.GET("/messages", handleMessagesList)
	authed.GET("/messages/badge", handleMessagesBadge)
	authed.POST("/messages/read", handleMessagesRead)
	authed.POST("/messages/read-all", handleMessagesReadAll)

	// Clusters & Nodes
	var clusters = authed.Group("/clusters")
	clusters.Use(requireModule(configloaders.AdminModuleCodeNode))
	clusters.GET("", handleClustersList)
	clusters.POST("", handleClusterCreate)
	clusters.GET("/logs", handleNodeLogsList)
	clusters.POST("/logs/fix", handleNodeLogsFix)
	clusters.GET("/regions", handleRegionsList)
	clusters.POST("/regions", handleRegionCreate)
	clusters.PUT("/regions/:regionId", handleRegionUpdate)
	clusters.DELETE("/regions/:regionId", handleRegionDelete)
	clusters.GET("/grants", handleGrantsList)
	clusters.POST("/grants", handleGrantCreate)
	clusters.PUT("/grants/:grantId", handleGrantUpdate)
	clusters.DELETE("/grants/:grantId", handleGrantDelete)
	clusters.GET("/tasks", handleNodeTasksList)
	clusters.DELETE("/tasks/:taskId", handleNodeTaskDelete)

	clusters.GET("/:clusterId", handleClusterDetail)
	clusters.PUT("/:clusterId", handleClusterUpdate)
	clusters.DELETE("/:clusterId", handleClusterDelete)
	clusters.GET("/:clusterId/groups", handleClusterGroupsList)
	clusters.POST("/:clusterId/groups", handleClusterGroupCreate)
	clusters.DELETE("/:clusterId/groups/:groupId", handleClusterGroupDelete)
	clusters.GET("/:clusterId/nodes", handleClusterNodesList)
	clusters.POST("/:clusterId/nodes", handleClusterNodeCreate)
	clusters.POST("/:clusterId/nodes/inspect", handleClusterNodeInspect)
	clusters.GET("/:clusterId/nodes/:nodeId", handleClusterNodeDetail)
	clusters.PUT("/:clusterId/nodes/:nodeId", handleClusterNodeUpdate)
	clusters.PUT("/:clusterId/nodes/:nodeId/ssh", handleClusterNodeUpdateSSH)
	clusters.POST("/:clusterId/nodes/:nodeId/install", handleClusterNodeInstall)
	clusters.GET("/:clusterId/nodes/:nodeId/install-status", handleClusterNodeInstallStatus)
	clusters.POST("/:clusterId/nodes/:nodeId/start", handleClusterNodeAction("start"))
	clusters.POST("/:clusterId/nodes/:nodeId/stop", handleClusterNodeAction("stop"))
	clusters.POST("/:clusterId/nodes/:nodeId/upgrade", handleClusterNodeAction("upgrade"))
	clusters.DELETE("/:clusterId/nodes/:nodeId", handleClusterNodeAction("delete"))
	clusters.POST("/:clusterId/nodes/:nodeId/ip-addresses", handleClusterNodeAddIP)
	clusters.DELETE("/:clusterId/nodes/:nodeId/ip-addresses/:addressId", handleClusterNodeDeleteIP)

	// Servers & Server Groups
	var servers = authed.Group("/servers")
	servers.Use(requireModule(configloaders.AdminModuleCodeServer))
	servers.GET("", handleServersList)
	servers.POST("", handleServerCreate)
	servers.GET("/groups", handleServerGroupsList)
	servers.POST("/groups", handleServerGroupCreate)
	servers.PUT("/groups/:groupId", handleServerGroupUpdate)
	servers.DELETE("/groups/:groupId", handleServerGroupDelete)
	servers.GET("/logs", handleAccessLogsList)
	servers.GET("/certs", handleCertsList)
	servers.POST("/certs", handleCertCreate)
	servers.DELETE("/certs/:certId", handleCertDelete)
	servers.GET("/cache-policies", handleCachePoliciesList)
	servers.POST("/cache-policies", handleCachePolicyCreate)
	servers.DELETE("/cache-policies/:policyId", handleCachePolicyDelete)
	servers.GET("/cache-tasks", handleCacheTasksList)
	servers.POST("/cache-tasks", handleCacheTaskCreate)
	servers.DELETE("/cache-tasks/:taskId", handleCacheTaskDelete)
	servers.GET("/waf-policies", handleWAFPoliciesList)
	servers.POST("/waf-policies", handleWAFPolicyCreate)
	servers.DELETE("/waf-policies/:policyId", handleWAFPolicyDelete)
	servers.GET("/ip-lists", handleIPListsList)
	servers.POST("/ip-lists", handleIPListCreate)
	servers.DELETE("/ip-lists/:listId", handleIPListDelete)
	servers.GET("/ip-lists/:listId/items", handleIPListItemsList)
	servers.POST("/ip-lists/:listId/items", handleIPListItemCreate)
	servers.DELETE("/ip-lists/:listId/items/:itemId", handleIPListItemDelete)
	servers.GET("/metrics", handleMetricsList)
	servers.DELETE("/metrics/:itemId", handleMetricDelete)

	// DNS
	var dnsGroup = authed.Group("/dns")
	dnsGroup.Use(requireModule(configloaders.AdminModuleCodeDNS))
	dnsGroup.GET("/clusters", handleDNSClustersList)
	dnsGroup.POST("/clusters/:clusterId/sync", handleDNSClusterSync)
	dnsGroup.GET("/provider-types", handleDNSProviderTypes)
	dnsGroup.GET("/providers", handleDNSProvidersList)
	dnsGroup.POST("/providers", handleDNSProviderCreate)
	dnsGroup.DELETE("/providers/:providerId", handleDNSProviderDelete)
	dnsGroup.GET("/providers/:providerId/domains", handleDNSProviderDomains)
	dnsGroup.POST("/providers/:providerId/sync-domains", handleDNSProviderSyncDomains)
	dnsGroup.GET("/issues", handleDNSIssuesList)
	dnsGroup.GET("/tasks", handleDNSTasksList)
	dnsGroup.DELETE("/tasks/:taskId", handleDNSTaskDelete)

	// Users
	var usersGroup = authed.Group("/users")
	usersGroup.Use(requireModule(configloaders.AdminModuleCodeUser))
	usersGroup.GET("", handleUsersList)
	usersGroup.POST("", handleUserCreate)
	usersGroup.GET("/:userId", handleUserDetail)
	usersGroup.PUT("/:userId", handleUserUpdate)
	usersGroup.DELETE("/:userId", handleUserDelete)
	usersGroup.POST("/:userId/access-keys", handleUserAccessKeyCreate)
	usersGroup.DELETE("/:userId/access-keys/:keyId", handleAccessKeyDelete)

	// Admins
	var adminsGroup = authed.Group("/admins")
	adminsGroup.Use(requireModule(configloaders.AdminModuleCodeAdmin))
	adminsGroup.GET("", handleAdminsList)
	adminsGroup.POST("", handleAdminCreate)
	adminsGroup.PUT("/:adminId", handleAdminUpdate)
	adminsGroup.DELETE("/:adminId", handleAdminDelete)
	adminsGroup.GET("/:adminId/access-keys", handleAdminAccessKeysList)
	adminsGroup.POST("/:adminId/access-keys", handleAdminAccessKeyCreate)
	adminsGroup.DELETE("/:adminId/access-keys/:keyId", handleAccessKeyDelete)

	// Audit Logs
	var logsGroup = authed.Group("/logs")
	logsGroup.Use(requireModule(configloaders.AdminModuleCodeLog))
	logsGroup.GET("", handleAuditLogsList)
	logsGroup.POST("/clean", handleAuditLogsClean)
	logsGroup.DELETE("/:logId", handleAuditLogDelete)

	// DB Nodes
	var dbGroup = authed.Group("/db")
	dbGroup.Use(requireModule(configloaders.AdminModuleCodeSetting))
	dbGroup.GET("", handleDBNodesList)
	dbGroup.POST("", handleDBNodeCreate)
	dbGroup.DELETE("/:nodeId", handleDBNodeDelete)

	// Profile (any authenticated admin)
	authed.GET("/settings/profile", handleProfileGet)
	authed.PUT("/settings/profile", handleProfileUpdate)

	// Settings
	var settingsGroup = authed.Group("/settings")
	settingsGroup.Use(requireModule(configloaders.AdminModuleCodeSetting))
	settingsGroup.GET("/ui", handleSettingsUIGet)
	settingsGroup.PUT("/ui", handleSettingsUIUpdate)
	settingsGroup.GET("/security", handleSettingsSecurityGet)
	settingsGroup.PUT("/security", handleSettingsSecurityUpdate)
	settingsGroup.GET("/updates", handleSettingsUpdatesGet)
	settingsGroup.PUT("/updates", handleSettingsUpdatesUpdate)
	settingsGroup.GET("/api-nodes", handleAPINodesList)
	settingsGroup.DELETE("/api-nodes/:nodeId", handleAPINodeDelete)
	settingsGroup.GET("/sys", handleSettingsSysRead)
	settingsGroup.PUT("/sys", handleSettingsSysUpdate)
	servers.GET("/:serverId", handleServerDetail)
	servers.PUT("/:serverId/basic", handleServerUpdateBasic)
	servers.PUT("/:serverId/domains", handleServerUpdateDomains)
	servers.PUT("/:serverId/http", handleServerUpdateHTTP)
	servers.PUT("/:serverId/https", handleServerUpdateHTTPS)
	servers.POST("/:serverId/origins", handleServerAddOrigin)
	servers.DELETE("/:serverId", handleServerDelete)

	return e
}
