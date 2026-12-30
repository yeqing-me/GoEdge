// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/firewallconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/sslconfigs"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
)

// ==================== Access Logs ====================

func handleAccessLogsList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var day = strings.TrimSpace(c.Query("day"))
	if len(day) == 0 {
		day = timeutil.Format("Ymd")
	} else {
		day = strings.ReplaceAll(day, "-", "")
	}
	var keyword = strings.TrimSpace(c.Query("keyword"))
	var domain = strings.TrimSpace(c.Query("domain"))
	var ip = strings.TrimSpace(c.Query("ip"))
	var serverId = parseInt64Query(c, "serverId")
	var hasError = parseBoolQuery(c, "hasError")
	var hasWAF = parseBoolQuery(c, "hasWAF")
	var requestId = strings.TrimSpace(c.Query("requestId"))
	var hourFrom = strings.TrimSpace(c.Query("hourFrom"))
	if hourFrom == "" {
		hourFrom = strings.TrimSpace(c.Query("hour"))
	}
	var hourTo = strings.TrimSpace(c.Query("hourTo"))
	if hourTo == "" {
		hourTo = strings.TrimSpace(c.Query("hour"))
	}
	var clusterId = parseInt64Query(c, "clusterId")
	var nodeId = parseInt64Query(c, "nodeId")
	var partition = parseInt32Query(c, "partition")
	var firewallPolicyId = parseInt64Query(c, "firewallPolicyId")
	var firewallRuleGroupId = parseInt64Query(c, "firewallRuleGroupId")
	var firewallRuleSetId = parseInt64Query(c, "firewallRuleSetId")
	var reverse = parseBoolQuery(c, "reverse")
	_, size, _ := parsePagination(c, 30)

	resp, err := rpcClient.HTTPAccessLogRPC().ListHTTPAccessLogs(ctx, &pb.ListHTTPAccessLogsRequest{
		RequestId:           requestId,
		ServerId:            serverId,
		Day:                 day,
		HourFrom:            hourFrom,
		HourTo:              hourTo,
		NodeClusterId:       clusterId,
		NodeId:              nodeId,
		Partition:           partition,
		Reverse:             reverse,
		Keyword:             keyword,
		Domain:              domain,
		Ip:                  ip,
		HasError:            hasError,
		HasFirewallPolicy:   hasWAF,
		FirewallPolicyId:    firewallPolicyId,
		FirewallRuleGroupId: firewallRuleGroupId,
		FirewallRuleSetId:   firewallRuleSetId,
		Size:                size,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	var serverNameCache = map[int64]string{}
	for _, logItem := range resp.HttpAccessLogs {
		var nodeName = ""
		var clusterId int64
		var clusterName = ""
		if logItem.Node != nil {
			nodeName = logItem.Node.Name
			if logItem.Node.NodeCluster != nil {
				clusterId = logItem.Node.NodeCluster.Id
				clusterName = logItem.Node.NodeCluster.Name
			}
		}
		serverName, cached := serverNameCache[logItem.ServerId]
		if !cached && logItem.ServerId > 0 {
			if sResp, e := rpcClient.ServerRPC().FindEnabledServer(ctx, &pb.FindEnabledServerRequest{ServerId: logItem.ServerId}); e == nil && sResp.Server != nil {
				serverName = sResp.Server.Name
			}
			serverNameCache[logItem.ServerId] = serverName
		}
		items = append(items, gin.H{
			"requestId":           logItem.RequestId,
			"serverId":            logItem.ServerId,
			"serverName":          serverName,
			"nodeId":              logItem.NodeId,
			"nodeName":            nodeName,
			"clusterId":           clusterId,
			"clusterName":         clusterName,
			"remoteAddr":          logItem.RemoteAddr,
			"host":                logItem.Host,
			"requestMethod":       logItem.RequestMethod,
			"requestURI":          logItem.RequestURI,
			"requestPath":         logItem.RequestPath,
			"proto":               logItem.Proto,
			"scheme":              logItem.Scheme,
			"status":              logItem.Status,
			"statusMessage":       logItem.StatusMessage,
			"bytesSent":           logItem.BytesSent,
			"requestTime":         logItem.RequestTime,
			"timeLocal":           logItem.TimeLocal,
			"userAgent":           logItem.UserAgent,
			"referer":             logItem.Referer,
			"originAddress":       logItem.OriginAddress,
			"originStatus":        logItem.OriginStatus,
			"errors":              logItem.Errors,
			"firewallPolicyId":    logItem.FirewallPolicyId,
			"firewallRuleGroupId": logItem.FirewallRuleGroupId,
			"firewallRuleSetId":   logItem.FirewallRuleSetId,
			"firewallRuleId":      logItem.FirewallRuleId,
			"firewallActions":     logItem.FirewallActions,
			"tags":                logItem.Tags,
		})
	}

	respondOK(c, gin.H{
		"items":         items,
		"hasMore":       resp.HasMore,
		"lastRequestId": resp.RequestId,
		"day":           day,
	})
}

// ==================== SSL Certs ====================

func handleCertsList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var keyword = strings.TrimSpace(c.Query("keyword"))
	var typeFilter = strings.TrimSpace(c.Query("type"))
	var userId = parseInt64Query(c, "userId")
	var userType = strings.TrimSpace(c.Query("userType"))
	var userOnly = userType == "user" || userId > 0
	page, size, offset := parsePagination(c, 20)

	var isCA = typeFilter == "ca"
	var isAvailable = typeFilter == "available"
	var isExpired = typeFilter == "expired"
	var expiringDays int32 = 0
	if typeFilter == "expiring30" || typeFilter == "30days" {
		expiringDays = 30
	} else if typeFilter == "expiring7" || typeFilter == "7days" {
		expiringDays = 7
	}

	countResp, err := rpcClient.SSLCertRPC().CountSSLCerts(ctx, &pb.CountSSLCertRequest{
		IsCA:         isCA,
		IsAvailable:  isAvailable,
		IsExpired:    isExpired,
		ExpiringDays: expiringDays,
		Keyword:      keyword,
		UserId:       userId,
		UserOnly:     userOnly,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.SSLCertRPC().ListSSLCerts(ctx, &pb.ListSSLCertsRequest{
			IsCA:         isCA,
			IsAvailable:  isAvailable,
			IsExpired:    isExpired,
			ExpiringDays: expiringDays,
			Keyword:      keyword,
			UserId:       userId,
			UserOnly:     userOnly,
			Offset:       offset,
			Size:         size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		var configs = []*sslconfigs.SSLCertConfig{}
		if len(listResp.SslCertsJSON) > 0 {
			_ = json.Unmarshal(listResp.SslCertsJSON, &configs)
		}
		var now = time.Now().Unix()
		for _, cert := range configs {
			var countServers int64
			if r, e := rpcClient.ServerRPC().CountAllEnabledServersWithSSLCertId(ctx, &pb.CountAllEnabledServersWithSSLCertIdRequest{SslCertId: cert.Id}); e == nil && r != nil {
				countServers = r.Count
			}
			var userIdValue int64
			var userName = ""
			if r, e := rpcClient.SSLCertRPC().FindSSLCertUser(ctx, &pb.FindSSLCertUserRequest{SslCertId: cert.Id}); e == nil && r != nil && r.User != nil {
				userIdValue = r.User.Id
				userName = r.User.Fullname
				if userName == "" {
					userName = r.User.Username
				}
			}
			var topIssuer = ""
			if len(cert.CommonNames) > 0 {
				topIssuer = cert.CommonNames[len(cert.CommonNames)-1]
			}
			items = append(items, gin.H{
				"id":            cert.Id,
				"name":          cert.Name,
				"description":   cert.Description,
				"dnsNames":      cert.DNSNames,
				"commonNames":   cert.CommonNames,
				"topIssuer":     topIssuer,
				"isOn":          cert.IsOn,
				"isCA":          cert.IsCA,
				"isACME":        cert.IsACME,
				"isExpired":     now > cert.TimeEndAt,
				"isAvailable":   now <= cert.TimeEndAt,
				"countServers":  countServers,
				"userId":        userIdValue,
				"userName":      userName,
				"timeBeginAt":   cert.TimeBeginAt,
				"timeEndAt":     cert.TimeEndAt,
				"beginTime":     timeutil.FormatTime("Y-m-d", cert.TimeBeginAt),
				"endTime":       timeutil.FormatTime("Y-m-d", cert.TimeEndAt),
			})
		}
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleCertCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		UserId      int64  `json:"userId"`
		Name        string `json:"name"`
		Description string `json:"description"`
		CertData    string `json:"certData"`
		KeyData     string `json:"keyData"`
		IsCA        bool   `json:"isCA"`
		IsOn        *bool  `json:"isOn"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	var isOn = true
	if req.IsOn != nil {
		isOn = *req.IsOn
	}
	req.Name = strings.TrimSpace(req.Name)
	req.CertData = strings.TrimSpace(req.CertData)
	req.KeyData = strings.TrimSpace(req.KeyData)
	if len(req.Name) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入证书名称")
		return
	}
	if len(req.CertData) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入证书内容 (PEM)")
		return
	}

	var certConfig = &sslconfigs.SSLCertConfig{
		IsCA:     req.IsCA,
		CertData: []byte(req.CertData),
		KeyData:  []byte(req.KeyData),
	}
	if err := certConfig.Init(context.Background()); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "证书解析失败："+err.Error())
		return
	}

	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.SSLCertRPC().CreateSSLCert(adminRPCContext(c, rpcClient), &pb.CreateSSLCertRequest{
		IsOn:        isOn,
		UserId:      req.UserId,
		Name:        req.Name,
		Description: strings.TrimSpace(req.Description),
		ServerName:  certConfig.ServerName,
		IsCA:        req.IsCA,
		CertData:    certConfig.CertData,
		KeyData:     certConfig.KeyData,
		TimeBeginAt: certConfig.TimeBeginAt,
		TimeEndAt:   certConfig.TimeEndAt,
		DnsNames:    certConfig.DNSNames,
		CommonNames: certConfig.CommonNames,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "上传SSL证书 "+req.Name)
	respondOK(c, gin.H{"id": resp.SslCertId})
}

func handleCertDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	certId, ok := parseInt64Param(c, "certId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	if resp, err := rpcClient.ServerRPC().CountAllEnabledServersWithSSLCertId(ctx, &pb.CountAllEnabledServersWithSSLCertIdRequest{SslCertId: certId}); err == nil && resp != nil && resp.Count > 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此证书正被网站使用，不能删除")
		return
	}
	if resp, err := rpcClient.APINodeRPC().CountAllEnabledAPINodesWithSSLCertId(ctx, &pb.CountAllEnabledAPINodesWithSSLCertIdRequest{SslCertId: certId}); err == nil && resp != nil && resp.Count > 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此证书正被 API 节点使用，不能删除")
		return
	}
	_, err := rpcClient.SSLCertRPC().DeleteSSLCert(ctx, &pb.DeleteSSLCertRequest{
		SslCertId: certId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== Cache Policies & Purge/Fetch ====================

func handleCachePoliciesList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var keyword = strings.TrimSpace(c.Query("keyword"))
	var clusterId = parseInt64Query(c, "clusterId")
	if clusterId == 0 {
		clusterId = parseInt64Query(c, "nodeClusterId")
	}
	var storageType = strings.TrimSpace(c.Query("storageType"))
	if storageType == "" {
		storageType = strings.TrimSpace(c.Query("type"))
	}
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.HTTPCachePolicyRPC().CountAllEnabledHTTPCachePolicies(ctx, &pb.CountAllEnabledHTTPCachePoliciesRequest{
		Keyword:       keyword,
		NodeClusterId: clusterId,
		Type:          storageType,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.HTTPCachePolicyRPC().ListEnabledHTTPCachePolicies(ctx, &pb.ListEnabledHTTPCachePoliciesRequest{
			Keyword:       keyword,
			NodeClusterId: clusterId,
			Type:          storageType,
			Offset:        offset,
			Size:          size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		var configs = []*serverconfigs.HTTPCachePolicy{}
		if len(listResp.HttpCachePoliciesJSON) > 0 {
			_ = json.Unmarshal(listResp.HttpCachePoliciesJSON, &configs)
		}
		for _, p := range configs {
			var capText = ""
			if p.Capacity != nil && p.Capacity.Count > 0 {
				capText = strconv.FormatInt(p.Capacity.Count, 10) + " " + p.Capacity.Unit
			}
			var countClusters int64
			if r, e := rpcClient.NodeClusterRPC().CountAllEnabledNodeClustersWithHTTPCachePolicyId(ctx, &pb.CountAllEnabledNodeClustersWithHTTPCachePolicyIdRequest{HttpCachePolicyId: p.Id}); e == nil && r != nil {
				countClusters = r.Count
			}
			var memoryCapText = ""
			if p.Options != nil {
				if memoryPolicy, ok := p.Options["memoryPolicy"].(map[string]any); ok {
					if capMap, ok := memoryPolicy["capacity"].(map[string]any); ok {
						if cnt, ok := capMap["count"].(float64); ok && cnt > 0 {
							memoryCapText = strconv.FormatInt(int64(cnt), 10) + " " + stringValue(capMap["unit"])
						}
					}
				}
			}
			items = append(items, gin.H{
				"id":            p.Id,
				"name":          p.Name,
				"description":   p.Description,
				"type":          p.Type,
				"typeName":      serverconfigs.FindCachePolicyStorageName(p.Type),
				"isOn":          p.IsOn,
				"capacity":      capText,
				"memoryCapacity": memoryCapText,
				"countClusters": countClusters,
			})
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleCachePolicyCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Name        string `json:"name"`
		Description string `json:"description"`
		Type        string `json:"type"`
		Dir         string `json:"dir"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.Name)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入缓存策略名称")
		return
	}
	if len(req.Type) == 0 {
		req.Type = "file"
	}
	optionsJSON, _ := json.Marshal(gin.H{"dir": strings.TrimSpace(req.Dir)})
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.HTTPCachePolicyRPC().CreateHTTPCachePolicy(adminRPCContext(c, rpcClient), &pb.CreateHTTPCachePolicyRequest{
		IsOn:        true,
		Name:        strings.TrimSpace(req.Name),
		Description: strings.TrimSpace(req.Description),
		Type:        req.Type,
		OptionsJSON: optionsJSON,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建缓存策略 "+req.Name)
	respondOK(c, gin.H{"id": resp.HttpCachePolicyId})
}

func handleCachePolicyDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	if resp, err := rpcClient.NodeClusterRPC().CountAllEnabledNodeClustersWithHTTPCachePolicyId(ctx, &pb.CountAllEnabledNodeClustersWithHTTPCachePolicyIdRequest{HttpCachePolicyId: policyId}); err == nil && resp != nil && resp.Count > 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此缓存策略正被集群使用，不能删除")
		return
	}
	_, err := rpcClient.HTTPCachePolicyRPC().DeleteHTTPCachePolicy(ctx, &pb.DeleteHTTPCachePolicyRequest{
		HttpCachePolicyId: policyId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleCacheTasksList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.HTTPCacheTaskRPC().CountHTTPCacheTasks(ctx, &pb.CountHTTPCacheTasksRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.HTTPCacheTaskRPC().ListHTTPCacheTasks(ctx, &pb.ListHTTPCacheTasksRequest{
			Offset: offset,
			Size:   size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, t := range listResp.HttpCacheTasks {
			items = append(items, gin.H{
				"id":          t.Id,
				"type":        t.Type,
				"keyType":     t.KeyType,
				"description": t.Description,
				"isDone":      t.IsDone,
				"isOk":        t.IsOk,
				"createdTime": timeutil.FormatTime("Y-m-d H:i:s", t.CreatedAt),
			})
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleCacheTaskCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Type        string   `json:"type"`
		KeyType     string   `json:"keyType"`
		Keys        []string `json:"keys"`
		Description string   `json:"description"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(req.Keys) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入要刷新或预热的 URL 列表")
		return
	}
	if len(req.Type) == 0 {
		req.Type = "purge"
	}
	if len(req.KeyType) == 0 {
		req.KeyType = "key"
	}
	req.Keys = uniqueNonEmptyStrings(req.Keys)
	if len(req.Keys) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入要刷新或预热的 URL 列表")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	if validateResp, validateErr := rpcClient.HTTPCacheTaskKeyRPC().ValidateHTTPCacheTaskKeys(ctx, &pb.ValidateHTTPCacheTaskKeysRequest{Keys: req.Keys}); validateErr == nil && validateResp != nil && len(validateResp.FailKeys) > 0 {
		failKeys := []gin.H{}
		for _, key := range validateResp.FailKeys {
			failKeys = append(failKeys, gin.H{"key": key.Key, "reason": key.ReasonCode})
		}
		respondOK(c, gin.H{"submitted": false, "failKeys": failKeys})
		return
	}
	resp, err := rpcClient.HTTPCacheTaskRPC().CreateHTTPCacheTask(ctx, &pb.CreateHTTPCacheTaskRequest{
		Type:    req.Type,
		KeyType: req.KeyType,
		Keys:    req.Keys,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建缓存"+req.Type+"任务")
	respondOK(c, gin.H{"submitted": true, "id": resp.HttpCacheTaskId, "taskId": resp.HttpCacheTaskId})
}

func handleCacheTaskDelete(c *gin.Context) {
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
	_, err := rpcClient.HTTPCacheTaskRPC().DeleteHTTPCacheTask(adminRPCContext(c, rpcClient), &pb.DeleteHTTPCacheTaskRequest{
		HttpCacheTaskId: taskId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== WAF Policies ====================

func handleWAFPoliciesList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var keyword = strings.TrimSpace(c.Query("keyword"))
	var clusterId = parseInt64Query(c, "clusterId")
	if clusterId == 0 {
		clusterId = parseInt64Query(c, "nodeClusterId")
	}
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.HTTPFirewallPolicyRPC().CountAllEnabledHTTPFirewallPolicies(ctx, &pb.CountAllEnabledHTTPFirewallPoliciesRequest{
		Keyword:       keyword,
		NodeClusterId: clusterId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.HTTPFirewallPolicyRPC().ListEnabledHTTPFirewallPolicies(ctx, &pb.ListEnabledHTTPFirewallPoliciesRequest{
			Keyword:       keyword,
			NodeClusterId: clusterId,
			Offset:        offset,
			Size:          size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, p := range listResp.HttpFirewallPolicies {
			var countInbound, countOutbound = 0, 0
			if len(p.InboundJSON) > 0 {
				var inbound firewallconfigs.HTTPFirewallInboundConfig
				if json.Unmarshal(p.InboundJSON, &inbound) == nil {
					countInbound = len(inbound.GroupRefs)
				}
			}
			if len(p.OutboundJSON) > 0 {
				var outbound firewallconfigs.HTTPFirewallOutboundConfig
				if json.Unmarshal(p.OutboundJSON, &outbound) == nil {
					countOutbound = len(outbound.GroupRefs)
				}
			}
			var countClusters int64
			if r, e := rpcClient.NodeClusterRPC().CountAllEnabledNodeClustersWithHTTPFirewallPolicyId(ctx, &pb.CountAllEnabledNodeClustersWithHTTPFirewallPolicyIdRequest{HttpFirewallPolicyId: p.Id}); e == nil && r != nil {
				countClusters = r.Count
			}
			var mode = p.Mode
			if mode == "" {
				mode = firewallconfigs.FirewallModeDefend
			}
			items = append(items, gin.H{
				"id":            p.Id,
				"name":          p.Name,
				"description":   p.Description,
				"isOn":          p.IsOn,
				"mode":          mode,
				"countInbound":  countInbound,
				"countOutbound": countOutbound,
				"countClusters": countClusters,
			})
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleWAFPolicyCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Name        string   `json:"name"`
		Description string   `json:"description"`
		Mode        string   `json:"mode"`
		IsOn        *bool    `json:"isOn"`
		GroupCodes  []string `json:"groupCodes"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.Name)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 WAF 策略名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var isOn = true
	if req.IsOn != nil {
		isOn = *req.IsOn
	}
	resp, err := rpcClient.HTTPFirewallPolicyRPC().CreateHTTPFirewallPolicy(adminRPCContext(c, rpcClient), &pb.CreateHTTPFirewallPolicyRequest{
		IsOn:                   isOn,
		Name:                   strings.TrimSpace(req.Name),
		Description:            strings.TrimSpace(req.Description),
		HttpFirewallGroupCodes: req.GroupCodes,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建WAF策略 "+req.Name)
	respondOK(c, gin.H{"id": resp.HttpFirewallPolicyId})
}

func handleWAFPolicyDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	if resp, err := rpcClient.NodeClusterRPC().CountAllEnabledNodeClustersWithHTTPFirewallPolicyId(ctx, &pb.CountAllEnabledNodeClustersWithHTTPFirewallPolicyIdRequest{HttpFirewallPolicyId: policyId}); err == nil && resp != nil && resp.Count > 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此 WAF 策略正被集群使用，不能删除")
		return
	}
	_, err := rpcClient.HTTPFirewallPolicyRPC().DeleteHTTPFirewallPolicy(ctx, &pb.DeleteHTTPFirewallPolicyRequest{
		HttpFirewallPolicyId: policyId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== IP Lists & Items ====================

func handleIPListsList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var listType = strings.TrimSpace(c.Query("type"))
	var keyword = strings.TrimSpace(c.Query("keyword"))
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.IPListRPC().CountAllEnabledIPLists(ctx, &pb.CountAllEnabledIPListsRequest{
		Type:     listType,
		IsPublic: true,
		Keyword:  keyword,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.IPListRPC().ListEnabledIPLists(ctx, &pb.ListEnabledIPListsRequest{
			Type:     listType,
			IsPublic: true,
			Keyword:  keyword,
			Offset:   offset,
			Size:     size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, l := range listResp.IpLists {
			var countItems int64
			if r, err := rpcClient.IPItemRPC().CountIPItemsWithListId(ctx, &pb.CountIPItemsWithListIdRequest{IpListId: l.Id}); err == nil && r != nil {
				countItems = r.Count
			}
			items = append(items, gin.H{
				"id":          l.Id,
				"name":        l.Name,
				"type":        l.Type,
				"code":        l.Code,
				"description": l.Description,
				"isGlobal":    l.IsGlobal,
				"countItems":  countItems,
			})
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleIPListCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Name        string `json:"name"`
		Type        string `json:"type"`
		Code        string `json:"code"`
		Description string `json:"description"`
		IsGlobal    bool   `json:"isGlobal"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.Name)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 IP 名单名称")
		return
	}
	if len(req.Type) == 0 {
		req.Type = "black"
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.IPListRPC().CreateIPList(adminRPCContext(c, rpcClient), &pb.CreateIPListRequest{
		Type:        req.Type,
		Name:        strings.TrimSpace(req.Name),
		Code:        strings.TrimSpace(req.Code),
		Description: strings.TrimSpace(req.Description),
		IsPublic:    true,
		IsGlobal:    req.IsGlobal,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建IP名单 "+req.Name)
	respondOK(c, gin.H{"id": resp.IpListId})
}

func handleIPListDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	listId, ok := parseInt64Param(c, "listId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.IPListRPC().DeleteIPList(adminRPCContext(c, rpcClient), &pb.DeleteIPListRequest{
		IpListId: listId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleIPListItemsList(c *gin.Context) {
	listId, ok := parseInt64Param(c, "listId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 30)
	var keyword = strings.TrimSpace(c.Query("keyword"))
	var eventLevel = strings.TrimSpace(c.Query("eventLevel"))

	countResp, err := rpcClient.IPItemRPC().CountIPItemsWithListId(ctx, &pb.CountIPItemsWithListIdRequest{
		IpListId:   listId,
		Keyword:    keyword,
		EventLevel: eventLevel,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.IPItemRPC().ListIPItemsWithListId(ctx, &pb.ListIPItemsWithListIdRequest{
			IpListId:   listId,
			Keyword:    keyword,
			EventLevel: eventLevel,
			Offset:     offset,
			Size:       size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, item := range listResp.IpItems {
			var row = gin.H{
				"id":            item.Id,
				"value":         item.Value,
				"ipFrom":        item.IpFrom,
				"ipTo":          item.IpTo,
				"type":          item.Type,
				"eventLevel":    item.EventLevel,
				"reason":        item.Reason,
				"expiredAt":     item.ExpiredAt,
				"isRead":        item.IsRead,
				"isGlobal":      item.IsGlobal,
				"listId":        item.ListId,
				"listType":      item.ListType,
				"serverId":      item.ServerId,
				"nodeId":        item.NodeId,
				"createdTime":   timeutil.FormatTime("Y-m-d H:i:s", item.CreatedAt),
			}
			if item.SourceHTTPFirewallPolicy != nil {
				row["sourcePolicyName"] = item.SourceHTTPFirewallPolicy.Name
			}
			if item.SourceHTTPFirewallRuleGroup != nil {
				row["sourceGroupName"] = item.SourceHTTPFirewallRuleGroup.Name
			}
			if item.SourceHTTPFirewallRuleSet != nil {
				row["sourceSetName"] = item.SourceHTTPFirewallRuleSet.Name
			}
			if item.SourceServer != nil {
				row["sourceServerName"] = item.SourceServer.Name
			}
			if item.SourceNode != nil {
				row["sourceNodeName"] = item.SourceNode.Name
			}
			items = append(items, row)
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleIPListItemCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	listId, ok := parseInt64Param(c, "listId")
	if !ok {
		return
	}
	var req struct {
		Value                         string `json:"value"`
		IpFrom                        string `json:"ipFrom"`
		IpTo                          string `json:"ipTo"`
		Reason                        string `json:"reason"`
		Type                          string `json:"type"`
		EventLevel                    string `json:"eventLevel"`
		ExpiredAt                     int64  `json:"expiredAt"`
		NodeId                        int64  `json:"nodeId"`
		ServerId                      int64  `json:"serverId"`
		SourceNodeId                  int64  `json:"sourceNodeId"`
		SourceServerId                int64  `json:"sourceServerId"`
		SourceHTTPFirewallPolicyId    int64  `json:"sourceHTTPFirewallPolicyId"`
		SourceHTTPFirewallRuleGroupId int64  `json:"sourceHTTPFirewallRuleGroupId"`
		SourceHTTPFirewallRuleSetId   int64  `json:"sourceHTTPFirewallRuleSetId"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	if strings.TrimSpace(req.IpFrom) == "" {
		req.IpFrom = strings.TrimSpace(req.Value)
	}
	if len(strings.TrimSpace(req.IpFrom)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 IP 地址")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var itemType = strings.TrimSpace(req.Type)
	if itemType == "" || itemType == "ip" {
		if strings.Contains(strings.TrimSpace(req.IpFrom), ":") {
			itemType = "ipv6"
		} else {
			itemType = "ipv4"
		}
	}
	resp, err := rpcClient.IPItemRPC().CreateIPItem(adminRPCContext(c, rpcClient), &pb.CreateIPItemRequest{
		IpListId:                      listId,
		Value:                         strings.TrimSpace(req.Value),
		IpFrom:                        strings.TrimSpace(req.IpFrom),
		IpTo:                          strings.TrimSpace(req.IpTo),
		Reason:                        strings.TrimSpace(req.Reason),
		Type:                          itemType,
		EventLevel:                    strings.TrimSpace(req.EventLevel),
		ExpiredAt:                     req.ExpiredAt,
		NodeId:                        req.NodeId,
		ServerId:                      req.ServerId,
		SourceNodeId:                  req.SourceNodeId,
		SourceServerId:                req.SourceServerId,
		SourceHTTPFirewallPolicyId:    req.SourceHTTPFirewallPolicyId,
		SourceHTTPFirewallRuleGroupId: req.SourceHTTPFirewallRuleGroupId,
		SourceHTTPFirewallRuleSetId:   req.SourceHTTPFirewallRuleSetId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": resp.IpItemId})
}

func handleIPListItemDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	itemId, ok := parseInt64Param(c, "itemId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.IPItemRPC().DeleteIPItem(adminRPCContext(c, rpcClient), &pb.DeleteIPItemRequest{
		IpItemId: itemId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== Metrics ====================

func handleMetricsList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var category = strings.TrimSpace(c.Query("category"))
	if len(category) == 0 {
		category = "http"
	}
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.MetricItemRPC().CountAllEnabledMetricItems(ctx, &pb.CountAllEnabledMetricItemsRequest{
		Category: category,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.MetricItemRPC().ListEnabledMetricItems(ctx, &pb.ListEnabledMetricItemsRequest{
			Category: category,
			Offset:   offset,
			Size:     size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, m := range listResp.MetricItems {
			items = append(items, gin.H{
				"id":         m.Id,
				"name":       m.Name,
				"code":       m.Code,
				"category":   m.Category,
				"period":     m.Period,
				"periodUnit": m.PeriodUnit,
				"keys":       m.Keys,
				"value":      m.Value,
				"isOn":       m.IsOn,
				"isPublic":   m.IsPublic,
			})
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleMetricDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	itemId, ok := parseInt64Param(c, "itemId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.MetricItemRPC().DeleteMetricItem(adminRPCContext(c, rpcClient), &pb.DeleteMetricItemRequest{
		MetricItemId: itemId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}
