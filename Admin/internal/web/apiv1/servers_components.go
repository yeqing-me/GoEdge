// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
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
	_, size, _ := parsePagination(c, 30)

	resp, err := rpcClient.HTTPAccessLogRPC().ListHTTPAccessLogs(ctx, &pb.ListHTTPAccessLogsRequest{
		RequestId:         requestId,
		ServerId:          serverId,
		Day:               day,
		Keyword:           keyword,
		Domain:            domain,
		Ip:                ip,
		HasError:          hasError,
		HasFirewallPolicy: hasWAF,
		Size:              size,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	for _, logItem := range resp.HttpAccessLogs {
		items = append(items, gin.H{
			"requestId":         logItem.RequestId,
			"serverId":          logItem.ServerId,
			"nodeId":            logItem.NodeId,
			"remoteAddr":        logItem.RemoteAddr,
			"host":              logItem.Host,
			"requestMethod":     logItem.RequestMethod,
			"requestURI":        logItem.RequestURI,
			"proto":             logItem.Proto,
			"status":            logItem.Status,
			"bytesSent":         logItem.BytesSent,
			"requestTime":       logItem.RequestTime,
			"timeLocal":         logItem.TimeLocal,
			"userAgent":         logItem.UserAgent,
			"referer":           logItem.Referer,
			"firewallRuleSetId": logItem.FirewallRuleSetId,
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
	page, size, offset := parsePagination(c, 20)

	var isCA = typeFilter == "ca"
	var isAvailable = typeFilter == "available"
	var isExpired = typeFilter == "expired"
	var expiringDays int32 = 0
	if typeFilter == "expiring30" {
		expiringDays = 30
	} else if typeFilter == "expiring7" {
		expiringDays = 7
	}

	countResp, err := rpcClient.SSLCertRPC().CountSSLCerts(ctx, &pb.CountSSLCertRequest{
		IsCA:         isCA,
		IsAvailable:  isAvailable,
		IsExpired:    isExpired,
		ExpiringDays: expiringDays,
		Keyword:      keyword,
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
		for _, cert := range configs {
			items = append(items, gin.H{
				"id":          cert.Id,
				"name":        cert.Name,
				"description": cert.Description,
				"dnsNames":    cert.DNSNames,
				"commonNames": cert.CommonNames,
				"isOn":        cert.IsOn,
				"isCA":        cert.IsCA,
				"isACME":      cert.IsACME,
				"timeBeginAt": cert.TimeBeginAt,
				"timeEndAt":   cert.TimeEndAt,
				"beginTime":   timeutil.FormatTime("Y-m-d", cert.TimeBeginAt),
				"endTime":     timeutil.FormatTime("Y-m-d", cert.TimeEndAt),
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
		Name        string `json:"name"`
		Description string `json:"description"`
		CertData    string `json:"certData"`
		KeyData     string `json:"keyData"`
		IsCA        bool   `json:"isCA"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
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
		IsOn:        true,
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
	_, err := rpcClient.SSLCertRPC().DeleteSSLCert(adminRPCContext(c, rpcClient), &pb.DeleteSSLCertRequest{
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
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.HTTPCachePolicyRPC().CountAllEnabledHTTPCachePolicies(ctx, &pb.CountAllEnabledHTTPCachePoliciesRequest{
		Keyword: keyword,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.HTTPCachePolicyRPC().ListEnabledHTTPCachePolicies(ctx, &pb.ListEnabledHTTPCachePoliciesRequest{
			Keyword: keyword,
			Offset:  offset,
			Size:    size,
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
			if p.Capacity != nil {
				capText = strconv.FormatInt(p.Capacity.Count, 10) + " " + p.Capacity.Unit
			}
			items = append(items, gin.H{
				"id":          p.Id,
				"name":        p.Name,
				"description": p.Description,
				"type":        p.Type,
				"isOn":        p.IsOn,
				"capacity":    capText,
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
	_, err := rpcClient.HTTPCachePolicyRPC().DeleteHTTPCachePolicy(adminRPCContext(c, rpcClient), &pb.DeleteHTTPCachePolicyRequest{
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
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.HTTPCacheTaskRPC().CreateHTTPCacheTask(adminRPCContext(c, rpcClient), &pb.CreateHTTPCacheTaskRequest{
		Type:    req.Type,
		KeyType: req.KeyType,
		Keys:    req.Keys,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建缓存"+req.Type+"任务")
	respondOK(c, gin.H{"id": resp.HttpCacheTaskId})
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
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.HTTPFirewallPolicyRPC().CountAllEnabledHTTPFirewallPolicies(ctx, &pb.CountAllEnabledHTTPFirewallPoliciesRequest{
		Keyword: keyword,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.HTTPFirewallPolicyRPC().ListEnabledHTTPFirewallPolicies(ctx, &pb.ListEnabledHTTPFirewallPoliciesRequest{
			Keyword: keyword,
			Offset:  offset,
			Size:    size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, p := range listResp.HttpFirewallPolicies {
			items = append(items, gin.H{
				"id":          p.Id,
				"name":        p.Name,
				"description": p.Description,
				"isOn":        p.IsOn,
				"mode":        p.Mode,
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
		Name        string `json:"name"`
		Description string `json:"description"`
		Mode        string `json:"mode"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.Name)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 WAF 策略名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.HTTPFirewallPolicyRPC().CreateHTTPFirewallPolicy(adminRPCContext(c, rpcClient), &pb.CreateHTTPFirewallPolicyRequest{
		IsOn:        true,
		Name:        strings.TrimSpace(req.Name),
		Description: strings.TrimSpace(req.Description),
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
	_, err := rpcClient.HTTPFirewallPolicyRPC().DeleteHTTPFirewallPolicy(adminRPCContext(c, rpcClient), &pb.DeleteHTTPFirewallPolicyRequest{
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
			items = append(items, gin.H{
				"id":          item.Id,
				"ipFrom":      item.IpFrom,
				"ipTo":        item.IpTo,
				"type":        item.Type,
				"eventLevel":  item.EventLevel,
				"reason":      item.Reason,
				"expiredAt":   item.ExpiredAt,
				"createdTime": timeutil.FormatTime("Y-m-d H:i:s", item.CreatedAt),
			})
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
		IpFrom string `json:"ipFrom"`
		IpTo   string `json:"ipTo"`
		Reason string `json:"reason"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.IpFrom)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 IP 地址")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.IPItemRPC().CreateIPItem(adminRPCContext(c, rpcClient), &pb.CreateIPItemRequest{
		IpListId: listId,
		IpFrom:   strings.TrimSpace(req.IpFrom),
		IpTo:     strings.TrimSpace(req.IpTo),
		Reason:   strings.TrimSpace(req.Reason),
		Type:     "ipv4",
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
