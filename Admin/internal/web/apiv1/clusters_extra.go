// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/configutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/nodeconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
)

func handleNodeLogsList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var clusterId = parseInt64Query(c, "clusterId")
	var nodeId = parseInt64Query(c, "nodeId")
	var level = strings.TrimSpace(c.Query("level"))
	var keyword = strings.TrimSpace(c.Query("keyword"))
	var logType = strings.TrimSpace(c.Query("type"))
	var tag = strings.TrimSpace(c.Query("tag"))
	var dayFrom = strings.TrimSpace(c.Query("dayFrom"))
	var dayTo = strings.TrimSpace(c.Query("dayTo"))
	page, size, offset := parsePagination(c, 20)

	var isUnread = logType == "unread"
	var fixedState int32
	var allServers = false
	if logType == "needFix" {
		fixedState = int32(configutils.BoolStateNo)
		allServers = true
	}
	countResp, err := rpcClient.NodeLogRPC().CountNodeLogs(ctx, &pb.CountNodeLogsRequest{
		Role:          nodeconfigs.NodeRoleNode,
		NodeClusterId: clusterId,
		NodeId:        nodeId,
		Level:         level,
		Keyword:       keyword,
		DayFrom:       dayFrom,
		DayTo:         dayTo,
		IsUnread:      isUnread,
		Tag:           tag,
		FixedState:    fixedState,
		AllServers:    allServers,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.NodeLogRPC().ListNodeLogs(ctx, &pb.ListNodeLogsRequest{
			Role:          nodeconfigs.NodeRoleNode,
			NodeClusterId: clusterId,
			NodeId:        nodeId,
			Level:         level,
			Keyword:       keyword,
			DayFrom:       dayFrom,
			DayTo:         dayTo,
			IsUnread:      isUnread,
			Tag:           tag,
			FixedState:    fixedState,
			AllServers:    allServers,
			Offset:        offset,
			Size:          size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, logItem := range listResp.NodeLogs {
			items = append(items, gin.H{
				"id":          logItem.Id,
				"tag":         logItem.Tag,
				"description": logItem.Description,
				"level":       logItem.Level,
				"isFixed":     logItem.IsFixed,
				"isRead":      logItem.IsRead,
				"nodeId":      logItem.NodeId,
				"serverId":    logItem.ServerId,
				"count":       logItem.Count,
				"createdTime": timeutil.FormatTime("Y-m-d H:i:s", logItem.CreatedAt),
			})
		}
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleNodeLogsFix(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Ids []int64 `json:"ids"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	if len(req.Ids) == 0 {
		_, err := rpcClient.NodeLogRPC().FixAllNodeLogs(ctx, &pb.FixAllNodeLogsRequest{})
		if err != nil {
			respondRPCError(c, err)
			return
		}
	} else {
		_, err := rpcClient.NodeLogRPC().FixNodeLogs(ctx, &pb.FixNodeLogsRequest{NodeLogIds: req.Ids})
		if err != nil {
			respondRPCError(c, err)
			return
		}
	}
	respondOK(c, gin.H{"ok": true})
}

func handleRegionsList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeRegionRPC().FindAllEnabledNodeRegions(adminRPCContext(c, rpcClient), &pb.FindAllEnabledNodeRegionsRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	for _, r := range resp.NodeRegions {
		items = append(items, gin.H{
			"id":          r.Id,
			"name":        r.Name,
			"description": r.Description,
			"isOn":        r.IsOn,
		})
	}
	respondOK(c, gin.H{"items": items})
}

func handleRegionCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Name        string `json:"name"`
		Description string `json:"description"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.Name)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入区域名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeRegionRPC().CreateNodeRegion(adminRPCContext(c, rpcClient), &pb.CreateNodeRegionRequest{
		Name:        strings.TrimSpace(req.Name),
		Description: strings.TrimSpace(req.Description),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建节点区域 "+req.Name)
	respondOK(c, gin.H{"id": resp.NodeRegionId})
}

func handleRegionUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	regionId, ok := parseInt64Param(c, "regionId")
	if !ok {
		return
	}
	var req struct {
		Name        string `json:"name"`
		Description string `json:"description"`
		IsOn        bool   `json:"isOn"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.Name)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入区域名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.NodeRegionRPC().UpdateNodeRegion(adminRPCContext(c, rpcClient), &pb.UpdateNodeRegionRequest{
		NodeRegionId: regionId,
		Name:         strings.TrimSpace(req.Name),
		Description:  strings.TrimSpace(req.Description),
		IsOn:         req.IsOn,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleRegionDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	regionId, ok := parseInt64Param(c, "regionId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.NodeRegionRPC().DeleteNodeRegion(adminRPCContext(c, rpcClient), &pb.DeleteNodeRegionRequest{
		NodeRegionId: regionId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleGrantsList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var keyword = strings.TrimSpace(c.Query("keyword"))
	page, size, offset := parsePagination(c, 50)

	countResp, err := rpcClient.NodeGrantRPC().CountAllEnabledNodeGrants(ctx, &pb.CountAllEnabledNodeGrantsRequest{
		Keyword: keyword,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.NodeGrantRPC().ListEnabledNodeGrants(ctx, &pb.ListEnabledNodeGrantsRequest{
			Keyword: keyword,
			Offset:  offset,
			Size:    size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, g := range listResp.NodeGrants {
			items = append(items, gin.H{
				"id":          g.Id,
				"name":        g.Name,
				"method":      g.Method,
				"username":    g.Username,
				"su":          g.Su,
				"description": g.Description,
			})
		}
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleGrantCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Name        string `json:"name"`
		Method      string `json:"method"`
		Username    string `json:"username"`
		Password    string `json:"password"`
		PrivateKey  string `json:"privateKey"`
		Passphrase  string `json:"passphrase"`
		Description string `json:"description"`
		Su          bool   `json:"su"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	if len(req.Name) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入认证名称")
		return
	}
	if len(req.Method) == 0 {
		req.Method = "user"
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeGrantRPC().CreateNodeGrant(adminRPCContext(c, rpcClient), &pb.CreateNodeGrantRequest{
		Name:        req.Name,
		Method:      req.Method,
		Username:    strings.TrimSpace(req.Username),
		Password:    req.Password,
		PrivateKey:  req.PrivateKey,
		Passphrase:  req.Passphrase,
		Description: strings.TrimSpace(req.Description),
		Su:          req.Su,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建SSH认证 "+req.Name)
	respondOK(c, gin.H{"id": resp.NodeGrantId})
}

func handleGrantUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	grantId, ok := parseInt64Param(c, "grantId")
	if !ok {
		return
	}
	var req struct {
		Name        string `json:"name"`
		Method      string `json:"method"`
		Username    string `json:"username"`
		Password    string `json:"password"`
		PrivateKey  string `json:"privateKey"`
		Passphrase  string `json:"passphrase"`
		Description string `json:"description"`
		Su          bool   `json:"su"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.Name)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入认证名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.NodeGrantRPC().UpdateNodeGrant(adminRPCContext(c, rpcClient), &pb.UpdateNodeGrantRequest{
		NodeGrantId: grantId,
		Name:        strings.TrimSpace(req.Name),
		Method:      req.Method,
		Username:    strings.TrimSpace(req.Username),
		Password:    req.Password,
		PrivateKey:  req.PrivateKey,
		Passphrase:  req.Passphrase,
		Description: strings.TrimSpace(req.Description),
		Su:          req.Su,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改SSH认证 #"+strconv.FormatInt(grantId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleGrantDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	grantId, ok := parseInt64Param(c, "grantId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.NodeGrantRPC().DisableNodeGrant(adminRPCContext(c, rpcClient), &pb.DisableNodeGrantRequest{
		NodeGrantId: grantId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleNodeTasksList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeTaskRPC().FindNodeClusterTasks(adminRPCContext(c, rpcClient), &pb.FindNodeClusterTasksRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	for _, ct := range resp.ClusterTasks {
		var clusterName = ct.ClusterName
		for _, t := range ct.NodeTasks {
			var nodeName = ""
			if t.Node != nil {
				nodeName = t.Node.Name
			}
			items = append(items, gin.H{
				"id":          t.Id,
				"type":        t.Type,
				"isDone":      t.IsDone,
				"isOk":        t.IsOk,
				"error":       t.Error,
				"updatedTime": timeutil.FormatTime("Y-m-d H:i:s", t.UpdatedAt),
				"clusterName": clusterName,
				"nodeName":    nodeName,
			})
		}
	}
	respondOK(c, gin.H{"items": items})
}

func handleNodeTaskDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	taskId, ok := parseInt64Param(c, "taskId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.NodeTaskRPC().DeleteNodeTask(adminRPCContext(c, rpcClient), &pb.DeleteNodeTaskRequest{
		NodeTaskId: taskId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}
