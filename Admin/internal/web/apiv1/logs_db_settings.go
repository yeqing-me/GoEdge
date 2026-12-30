// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/configloaders"
	teaconst "github.com/TeaOSLab/EdgeAdmin/internal/const"
	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/iplibrary"
	"github.com/TeaOSLab/EdgeCommon/pkg/nodeconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/systemconfigs"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
)

// ==================== Audit Logs ====================

func handleAuditLogsList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var dayFrom = strings.TrimSpace(c.Query("dayFrom"))
	var dayTo = strings.TrimSpace(c.Query("dayTo"))
	var keyword = strings.TrimSpace(c.Query("keyword"))
	var level = strings.TrimSpace(c.Query("level"))
	var userType = strings.TrimSpace(c.Query("userType"))
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.LogRPC().CountLogs(ctx, &pb.CountLogRequest{
		DayFrom:  dayFrom,
		DayTo:    dayTo,
		Keyword:  keyword,
		Level:    level,
		UserType: userType,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.LogRPC().ListLogs(ctx, &pb.ListLogsRequest{
			DayFrom:  dayFrom,
			DayTo:    dayTo,
			Keyword:  keyword,
			Level:    level,
			UserType: userType,
			Offset:   offset,
			Size:     size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, l := range listResp.Logs {
			regionName := ""
			if ipRegion := iplibrary.LookupIP(l.Ip); ipRegion != nil && ipRegion.IsOk() {
				regionName = ipRegion.Summary()
			}
			items = append(items, gin.H{
				"id":          l.Id,
				"level":       l.Level,
				"description": l.Description,
				"userName":    l.UserName,
				"adminId":     l.AdminId,
				"userId":      l.UserId,
				"ip":          l.Ip,
				"region":      regionName,
				"action":      l.Action,
				"createdTime": timeutil.FormatTime("Y-m-d H:i:s", l.CreatedAt),
			})
		}
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func ensureLogCanClean(c *gin.Context) bool {
	config, err := configloaders.LoadLogConfig()
	if err != nil {
		respondRPCError(c, err)
		return false
	}
	if !config.CanClean {
		respondError(c, http.StatusForbidden, errorCodeForbidden, "已设置不能清理日志")
		return false
	}
	return true
}

func ensureLogCanDelete(c *gin.Context) bool {
	config, err := configloaders.LoadLogConfig()
	if err != nil {
		respondRPCError(c, err)
		return false
	}
	if !config.CanDelete {
		respondError(c, http.StatusForbidden, errorCodeForbidden, "已设置不能删除日志")
		return false
	}
	return true
}

func handleAuditLogsClean(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	if !ensureLogCanClean(c) {
		return
	}
	var req struct {
		Days int32 `json:"days"`
	}
	_ = c.ShouldBindJSON(&req)
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.LogRPC().CleanLogsPermanently(adminRPCContext(c, rpcClient), &pb.CleanLogsPermanentlyRequest{
		Days: req.Days,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleAuditLogDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	if !ensureLogCanDelete(c) {
		return
	}
	logId, ok := parseInt64Param(c, "logId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.LogRPC().DeleteLogPermanently(adminRPCContext(c, rpcClient), &pb.DeleteLogPermanentlyRequest{
		LogId: logId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== DB Nodes ====================

func handleDBNodesList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.DBNodeRPC().CountAllEnabledDBNodes(ctx, &pb.CountAllEnabledDBNodesRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.DBNodeRPC().ListEnabledDBNodes(ctx, &pb.ListEnabledDBNodesRequest{
			Offset: offset,
			Size:   size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, n := range listResp.DbNodes {
			var statusOk = false
			var statusError = ""
			var version = ""
			var size int64
			if st, err := rpcClient.DBNodeRPC().CheckDBNodeStatus(ctx, &pb.CheckDBNodeStatusRequest{DbNodeId: n.Id}); err == nil && st != nil && st.DbNodeStatus != nil {
				statusOk = st.DbNodeStatus.IsOk
				statusError = st.DbNodeStatus.Error
				version = st.DbNodeStatus.Version
				size = st.DbNodeStatus.Size
			}
			items = append(items, gin.H{
				"id":          n.Id,
				"name":        n.Name,
				"host":        n.Host,
				"port":        n.Port,
				"database":    n.Database,
				"username":    n.Username,
				"isOn":        n.IsOn,
				"description": n.Description,
				"statusOk":    statusOk,
				"statusError": statusError,
				"version":     version,
				"size":        size,
				"sizeText":    formatBytesShort(uint64(size)),
			})
		}
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleDBNodeCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Name        string `json:"name"`
		Host        string `json:"host"`
		Port        int32  `json:"port"`
		Database    string `json:"database"`
		Username    string `json:"username"`
		Password    string `json:"password"`
		Description string `json:"description"`
		IsOn        *bool  `json:"isOn"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	req.Host = strings.TrimSpace(req.Host)
	if len(req.Name) == 0 || len(req.Host) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入节点名称和主机地址")
		return
	}
	if req.Port <= 0 {
		req.Port = 3306
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var isOn = true
	if req.IsOn != nil {
		isOn = *req.IsOn
	}
	resp, err := rpcClient.DBNodeRPC().CreateDBNode(adminRPCContext(c, rpcClient), &pb.CreateDBNodeRequest{
		IsOn:        isOn,
		Name:        req.Name,
		Host:        req.Host,
		Port:        req.Port,
		Database:    strings.TrimSpace(req.Database),
		Username:    strings.TrimSpace(req.Username),
		Password:    req.Password,
		Charset:     "utf8mb4",
		Description: strings.TrimSpace(req.Description),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建数据库节点 "+req.Name)
	respondOK(c, gin.H{"id": resp.DbNodeId})
}

func handleDBNodeDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.DBNodeRPC().DeleteDBNode(adminRPCContext(c, rpcClient), &pb.DeleteDBNodeRequest{
		DbNodeId: nodeId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== Settings ====================

func handleProfileGet(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var adminId = currentAdminID(c)
	resp, err := rpcClient.AdminRPC().FindEnabledAdmin(rpcClient.Context(adminId), &pb.FindEnabledAdminRequest{AdminId: adminId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.Admin == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到管理员")
		return
	}
	respondOK(c, gin.H{
		"id":       resp.Admin.Id,
		"username": resp.Admin.Username,
		"fullname": resp.Admin.Fullname,
	})
}

func handleProfileUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Fullname string `json:"fullname"`
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var adminId = currentAdminID(c)
	var ctx = rpcClient.Context(adminId)
	if len(strings.TrimSpace(req.Fullname)) > 0 {
		_, err := rpcClient.AdminRPC().UpdateAdminInfo(ctx, &pb.UpdateAdminInfoRequest{
			AdminId:  adminId,
			Fullname: strings.TrimSpace(req.Fullname),
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
	}
	if len(strings.TrimSpace(req.Username)) > 0 || len(strings.TrimSpace(req.Password)) > 0 {
		_, err := rpcClient.AdminRPC().UpdateAdminLogin(ctx, &pb.UpdateAdminLoginRequest{
			AdminId:  adminId,
			Username: strings.TrimSpace(req.Username),
			Password: strings.TrimSpace(req.Password),
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
	}
	_ = configloaders.NotifyAdminModuleMappingChange()
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改个人资料")
	respondOK(c, gin.H{"ok": true})
}

func handleSettingsUIGet(c *gin.Context) {
	uiConfig, err := configloaders.LoadAdminUIConfig()
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if uiConfig.DefaultPageSize <= 0 {
		uiConfig.DefaultPageSize = 10
	}
	if uiConfig.TimeZone == "" {
		uiConfig.TimeZone = nodeconfigs.DefaultTimeZoneLocation
	}
	var result = parseJSONMap(jsonBytes(uiConfig, map[string]any{}))
	result["timeZoneGroups"] = nodeconfigs.FindAllTimeZoneGroups()
	result["timeZoneLocations"] = nodeconfigs.FindAllTimeZoneLocations()
	respondOK(c, result)
}

func handleSettingsUIUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	existing, err := configloaders.LoadAdminUIConfig()
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if existing == nil {
		existing = &systemconfigs.AdminUIConfig{}
	}
	if v, ok := body["productName"]; ok {
		existing.ProductName = strings.TrimSpace(stringValue(v))
	}
	if v, ok := body["adminSystemName"]; ok {
		existing.AdminSystemName = strings.TrimSpace(stringValue(v))
	}
	if v, ok := body["showVersion"]; ok {
		existing.ShowVersion = boolValue(v)
	}
	if v, ok := body["version"]; ok {
		existing.Version = strings.TrimSpace(stringValue(v))
	}
	if v, ok := body["showFinance"]; ok {
		existing.ShowFinance = boolValue(v)
	}
	if v, ok := body["faviconFileId"]; ok {
		existing.FaviconFileId = int64Number(v)
	}
	if v, ok := body["logoFileId"]; ok {
		existing.LogoFileId = int64Number(v)
	}
	if v, ok := body["defaultPageSize"]; ok {
		existing.DefaultPageSize = int(int64Number(v))
	}
	if v, ok := body["timeZone"]; ok {
		existing.TimeZone = strings.TrimSpace(stringValue(v))
	}
	if v, ok := body["dnsResolver"].(map[string]any); ok {
		existing.DNSResolver.Type = strings.TrimSpace(stringValue(v["type"]))
	}
	if v, ok := body["modules"]; ok {
		existing.Modules = stringSlice(v)
	}
	if strings.TrimSpace(existing.ProductName) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入产品名称")
		return
	}
	if strings.TrimSpace(existing.AdminSystemName) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入管理员系统名称")
		return
	}
	if existing.DefaultPageSize <= 0 {
		existing.DefaultPageSize = 10
	}
	if existing.DefaultPageSize > 100 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "默认每页显示数不能大于100")
		return
	}
	if err := configloaders.UpdateAdminUIConfig(existing); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleSettingsSecurityGet(c *gin.Context) {
	secConfig, err := configloaders.LoadSecurityConfig()
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, secConfig)
}

func handleSettingsSecurityUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req systemconfigs.SecurityConfig
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	if err := req.Init(); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "允许访问的 IP 格式错误: "+err.Error())
		return
	}
	if err := configloaders.UpdateSecurityConfig(&req); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleSettingsUpdatesGet(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var config = systemconfigs.NewCheckUpdatesConfig()
	if resp, err := rpcClient.SysSettingRPC().ReadSysSetting(adminRPCContext(c, rpcClient), &pb.ReadSysSettingRequest{
		Code: systemconfigs.SettingCodeCheckUpdates,
	}); err == nil && resp != nil && len(resp.ValueJSON) > 0 {
		_ = json.Unmarshal(resp.ValueJSON, config)
	}
	respondOK(c, gin.H{
		"autoCheck":             config.AutoCheck,
		"ignoredVersion":        config.IgnoredVersion,
		"currentVersion":        teaconst.Version,
		"newVersion":            teaconst.NewVersionCode,
		"newVersionDownloadURL": teaconst.NewVersionDownloadURL,
	})
}

func handleSettingsUpdatesUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		AutoCheck      bool   `json:"autoCheck"`
		IgnoredVersion string `json:"ignoredVersion"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var cfg = systemconfigs.NewCheckUpdatesConfig()
	cfg.AutoCheck = req.AutoCheck
	cfg.IgnoredVersion = strings.TrimSpace(req.IgnoredVersion)
	valJSON, _ := json.Marshal(cfg)
	_, err := rpcClient.SysSettingRPC().UpdateSysSetting(adminRPCContext(c, rpcClient), &pb.UpdateSysSettingRequest{
		Code:      systemconfigs.SettingCodeCheckUpdates,
		ValueJSON: valJSON,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleAPINodesList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.APINodeRPC().CountAllEnabledAPINodes(ctx, &pb.CountAllEnabledAPINodesRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.APINodeRPC().ListEnabledAPINodes(ctx, &pb.ListEnabledAPINodesRequest{
			Offset: offset,
			Size:   size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, n := range listResp.ApiNodes {
			items = append(items, apiNodeItem(n))
		}
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleAPINodeDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	if listResp, err := rpcClient.APINodeRPC().ListEnabledAPINodes(ctx, &pb.ListEnabledAPINodesRequest{Offset: 0, Size: 1000}); err == nil && listResp != nil {
		var remainingEnabled = 0
		for _, n := range listResp.ApiNodes {
			if n.IsOn && n.Id != nodeId {
				remainingEnabled++
			}
		}
		if remainingEnabled == 0 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "不能删除最后一个可用的 API 节点")
			return
		}
	}
	_, err := rpcClient.APINodeRPC().DeleteAPINode(ctx, &pb.DeleteAPINodeRequest{
		ApiNodeId: nodeId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "删除API节点 #"+strconv.FormatInt(nodeId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleSettingsSysRead(c *gin.Context) {
	var code = strings.TrimSpace(c.Query("code"))
	if len(code) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "缺少配置项 code")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.SysSettingRPC().ReadSysSetting(adminRPCContext(c, rpcClient), &pb.ReadSysSettingRequest{
		Code: code,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var parsed any = map[string]any{}
	if len(resp.ValueJSON) > 0 {
		_ = json.Unmarshal(resp.ValueJSON, &parsed)
	}
	respondOK(c, gin.H{"code": code, "value": parsed})
}

func handleSettingsSysUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Code  string `json:"code"`
		Value any    `json:"value"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.Code)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	valJSON, err := json.Marshal(req.Value)
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "JSON 序列化失败")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err = rpcClient.SysSettingRPC().UpdateSysSetting(adminRPCContext(c, rpcClient), &pb.UpdateSysSettingRequest{
		Code:      strings.TrimSpace(req.Code),
		ValueJSON: valJSON,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}
