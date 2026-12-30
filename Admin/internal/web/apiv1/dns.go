// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
)

func handleDNSClustersList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.NodeClusterRPC().CountAllEnabledNodeClusters(ctx, &pb.CountAllEnabledNodeClustersRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.NodeClusterRPC().ListEnabledNodeClusters(ctx, &pb.ListEnabledNodeClustersRequest{
			Offset: offset,
			Size:   size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, cluster := range listResp.NodeClusters {
			var domainName = ""
			var providerName = ""
			if cluster.DnsDomainId > 0 {
				if domainResp, err := rpcClient.DNSDomainRPC().FindBasicDNSDomain(ctx, &pb.FindBasicDNSDomainRequest{DnsDomainId: cluster.DnsDomainId}); err == nil && domainResp != nil && domainResp.DnsDomain != nil {
					domainName = domainResp.DnsDomain.Name
					if domainResp.DnsDomain.ProviderId > 0 {
						if pResp, err := rpcClient.DNSProviderRPC().FindEnabledDNSProvider(ctx, &pb.FindEnabledDNSProviderRequest{DnsProviderId: domainResp.DnsDomain.ProviderId}); err == nil && pResp != nil && pResp.DnsProvider != nil {
							providerName = pResp.DnsProvider.Name
						}
					}
				}
			}
			items = append(items, gin.H{
				"id":           cluster.Id,
				"name":         cluster.Name,
				"dnsName":      cluster.DnsName,
				"dnsDomainId":  cluster.DnsDomainId,
				"domainName":   domainName,
				"providerName": providerName,
			})
		}
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleDNSClusterSync(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	clusterResp, err := rpcClient.NodeClusterRPC().FindEnabledNodeCluster(ctx, &pb.FindEnabledNodeClusterRequest{NodeClusterId: clusterId})
	if err != nil || clusterResp.NodeCluster == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到集群")
		return
	}
	if clusterResp.NodeCluster.DnsDomainId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "该集群尚未绑定 DNS 域名")
		return
	}
	resp, err := rpcClient.DNSDomainRPC().SyncDNSDomainData(ctx, &pb.SyncDNSDomainDataRequest{
		DnsDomainId: clusterResp.NodeCluster.DnsDomainId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if !resp.IsOk {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, resp.Error)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleDNSProviderTypes(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.DNSProviderRPC().FindAllDNSProviderTypes(adminRPCContext(c, rpcClient), &pb.FindAllDNSProviderTypesRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	for _, t := range resp.ProviderTypes {
		items = append(items, gin.H{
			"code":        t.Code,
			"name":        t.Name,
			"description": t.Description,
		})
	}
	respondOK(c, gin.H{"items": items})
}

func handleDNSProvidersList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var keyword = strings.TrimSpace(c.Query("keyword"))
	var domainKeyword = strings.TrimSpace(c.Query("domain"))
	var providerType = strings.TrimSpace(c.Query("type"))
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.DNSProviderRPC().CountAllEnabledDNSProviders(ctx, &pb.CountAllEnabledDNSProvidersRequest{
		Keyword: keyword,
		Domain:  domainKeyword,
		Type:    providerType,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.DNSProviderRPC().ListEnabledDNSProviders(ctx, &pb.ListEnabledDNSProvidersRequest{
			Keyword: keyword,
			Domain:  domainKeyword,
			Type:    providerType,
			Offset:  offset,
			Size:    size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, p := range listResp.DnsProviders {
			var countDomains int64
			if r, err := rpcClient.DNSDomainRPC().CountAllDNSDomainsWithDNSProviderId(ctx, &pb.CountAllDNSDomainsWithDNSProviderIdRequest{DnsProviderId: p.Id}); err == nil && r != nil {
				countDomains = r.Count
			}
			var countClusters int64
			if r, err := rpcClient.NodeClusterRPC().CountAllEnabledNodeClustersWithDNSProviderId(ctx, &pb.CountAllEnabledNodeClustersWithDNSProviderIdRequest{DnsProviderId: p.Id}); err == nil && r != nil {
				countClusters = r.Count
			}
			items = append(items, gin.H{
				"id":              p.Id,
				"name":            p.Name,
				"type":            p.Type,
				"typeName":        p.TypeName,
				"minTTL":          p.MinTTL,
				"countDomains":    countDomains,
				"countClusters":   countClusters,
				"dataUpdatedTime": timeutil.FormatTime("Y-m-d H:i:s", p.DataUpdatedAt),
			})
		}
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleDNSProviderCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Name      string         `json:"name"`
		Type      string         `json:"type"`
		MinTTL    int32          `json:"minTTL"`
		ApiParams map[string]any `json:"apiParams"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	req.Type = strings.TrimSpace(req.Type)
	if len(req.Name) == 0 || len(req.Type) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请填写服务商名称与类型")
		return
	}
	paramsJSON, _ := json.Marshal(req.ApiParams)

	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	if req.MinTTL <= 0 {
		req.MinTTL = 600
	}
	resp, err := rpcClient.DNSProviderRPC().CreateDNSProvider(adminRPCContext(c, rpcClient), &pb.CreateDNSProviderRequest{
		Name:          req.Name,
		Type:          req.Type,
		MinTTL:        req.MinTTL,
		ApiParamsJSON: paramsJSON,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建DNS服务商 "+req.Name)
	respondOK(c, gin.H{"id": resp.DnsProviderId})
}

func handleDNSProviderDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	providerId, ok := parseInt64Param(c, "providerId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	if resp, err := rpcClient.DNSDomainRPC().CountAllDNSDomainsWithDNSProviderId(ctx, &pb.CountAllDNSDomainsWithDNSProviderIdRequest{DnsProviderId: providerId}); err == nil && resp != nil && resp.Count > 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此服务商下还有域名，不能删除")
		return
	}
	if resp, err := rpcClient.NodeClusterRPC().CountAllEnabledNodeClustersWithDNSProviderId(ctx, &pb.CountAllEnabledNodeClustersWithDNSProviderIdRequest{DnsProviderId: providerId}); err == nil && resp != nil && resp.Count > 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此服务商正被集群使用，不能删除")
		return
	}
	_, err := rpcClient.DNSProviderRPC().DeleteDNSProvider(ctx, &pb.DeleteDNSProviderRequest{
		DnsProviderId: providerId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleDNSProviderDomains(c *gin.Context) {
	providerId, ok := parseInt64Param(c, "providerId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 50)

	countResp, err := rpcClient.DNSDomainRPC().CountAllDNSDomainsWithDNSProviderId(ctx, &pb.CountAllDNSDomainsWithDNSProviderIdRequest{
		DnsProviderId: providerId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.DNSDomainRPC().ListBasicDNSDomainsWithDNSProviderId(ctx, &pb.ListBasicDNSDomainsWithDNSProviderIdRequest{
			DnsProviderId: providerId,
			Offset:        offset,
			Size:          size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, d := range listResp.DnsDomains {
			items = append(items, gin.H{
				"id":              d.Id,
				"name":            d.Name,
				"isUp":            d.IsUp,
				"dataUpdatedTime": timeutil.FormatTime("Y-m-d H:i:s", d.DataUpdatedAt),
			})
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleDNSProviderSyncDomains(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	providerId, ok := parseInt64Param(c, "providerId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.DNSDomainRPC().SyncDNSDomainsFromProvider(adminRPCContext(c, rpcClient), &pb.SyncDNSDomainsFromProviderRequest{
		DnsProviderId: providerId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true, "hasChanges": resp.HasChanges})
}

func handleDNSIssuesList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.DNSRPC().FindAllDNSIssues(adminRPCContext(c, rpcClient), &pb.FindAllDNSIssuesRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	for _, issue := range resp.Issues {
		items = append(items, gin.H{
			"target":      issue.Target,
			"targetId":    issue.TargetId,
			"type":        issue.Type,
			"description": issue.Description,
			"mustFix":     issue.MustFix,
			"params":      issue.Params,
		})
	}
	respondOK(c, gin.H{"items": items})
}

func handleDNSTasksList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.DNSTaskRPC().FindAllDoingDNSTasks(adminRPCContext(c, rpcClient), &pb.FindAllDoingDNSTasksRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	for _, t := range resp.DnsTasks {
		var clusterName, domainName, nodeName, serverName string
		if t.NodeCluster != nil {
			clusterName = t.NodeCluster.Name
		}
		if t.DnsDomain != nil {
			domainName = t.DnsDomain.Name
		}
		if t.Node != nil {
			nodeName = t.Node.Name
		}
		if t.Server != nil {
			serverName = t.Server.Name
		}
		items = append(items, gin.H{
			"id":          t.Id,
			"type":        t.Type,
			"isDone":      t.IsDone,
			"isOk":        t.IsOk,
			"error":       t.Error,
			"updatedTime": timeutil.FormatTime("Y-m-d H:i:s", t.UpdatedAt),
			"clusterName": clusterName,
			"domainName":  domainName,
			"nodeName":    nodeName,
			"serverName":  serverName,
		})
	}
	respondOK(c, gin.H{"items": items})
}

func handleDNSTaskDelete(c *gin.Context) {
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
	_, err := rpcClient.DNSTaskRPC().DeleteDNSTask(adminRPCContext(c, rpcClient), &pb.DeleteDNSTaskRequest{
		DnsTaskId: taskId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}
