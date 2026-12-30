// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/dns/domains/domainutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
)

// ==================== DNS Cluster Detail / Update ====================

func handleDNSClusterDetail(c *gin.Context) {
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	clusterResp, err := rpcClient.NodeClusterRPC().FindEnabledNodeCluster(ctx, &pb.FindEnabledNodeClusterRequest{NodeClusterId: clusterId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if clusterResp.NodeCluster == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到集群")
		return
	}
	cluster := clusterResp.NodeCluster
	dnsResp, err := rpcClient.NodeClusterRPC().FindEnabledNodeClusterDNS(ctx, &pb.FindEnabledNodeClusterDNSRequest{NodeClusterId: clusterId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var domainId, providerId int64
	var domainName, providerName, providerTypeName string
	if dnsResp.Domain != nil {
		domainId = dnsResp.Domain.Id
		domainName = dnsResp.Domain.Name
	}
	if dnsResp.Provider != nil {
		providerId = dnsResp.Provider.Id
		providerName = dnsResp.Provider.Name
		providerTypeName = dnsResp.Provider.TypeName
	}
	dnsInfo := gin.H{
		"dnsName": dnsResp.Name, "domainId": domainId, "domainName": domainName,
		"providerId": providerId, "providerName": providerName, "providerTypeName": providerTypeName,
		"nodesAutoSync": dnsResp.NodesAutoSync, "serversAutoSync": dnsResp.ServersAutoSync,
		"cnameRecords": dnsResp.CnameRecords, "ttl": dnsResp.Ttl, "cnameAsDomain": dnsResp.CnameAsDomain,
		"includingLnNodes": dnsResp.IncludingLnNodes, "generateServerCNAME": dnsResp.GenerateServerCNAME,
		"defaultRoute": dnsResp.DefaultRoute,
	}
	// 可用域名列表
	domains := []gin.H{}
	if pResp, err := rpcClient.DNSProviderRPC().FindAllEnabledDNSProviders(ctx, &pb.FindAllEnabledDNSProvidersRequest{}); err == nil && pResp != nil {
		for _, p := range pResp.DnsProviders {
			if dResp, e := rpcClient.DNSDomainRPC().FindAllBasicDNSDomainsWithDNSProviderId(ctx, &pb.FindAllBasicDNSDomainsWithDNSProviderIdRequest{DnsProviderId: p.Id}); e == nil && dResp != nil {
				for _, d := range dResp.DnsDomains {
					domains = append(domains, gin.H{"id": d.Id, "name": d.Name, "providerName": p.Name})
				}
			}
		}
	}
	// 节点 DNS 记录
	allNodes := []*pb.NodeDNSInfo{}
	if notInstalled, e := rpcClient.NodeRPC().FindAllEnabledNodesDNSWithNodeClusterId(ctx, &pb.FindAllEnabledNodesDNSWithNodeClusterIdRequest{NodeClusterId: clusterId, IsInstalled: false}); e == nil && notInstalled != nil {
		allNodes = append(allNodes, notInstalled.Nodes...)
	}
	installedIds := map[int64]bool{}
	if installed, e := rpcClient.NodeRPC().FindAllEnabledNodesDNSWithNodeClusterId(ctx, &pb.FindAllEnabledNodesDNSWithNodeClusterIdRequest{NodeClusterId: clusterId, IsInstalled: true}); e == nil && installed != nil {
		for _, node := range installed.Nodes {
			installedIds[node.Id] = true
		}
		allNodes = append(allNodes, installed.Nodes...)
	}
	nodes := []gin.H{}
	for _, node := range allNodes {
		var routes = node.Routes
		if len(routes) == 0 {
			routes = []*pb.DNSRoute{{}}
		}
		for _, route := range routes {
			var isResolved = false
			if installedIds[node.Id] && cluster.DnsDomainId > 0 && len(cluster.DnsName) > 0 && len(node.IpAddr) > 0 {
				var recordType = "A"
				if strings.Contains(node.IpAddr, ":") {
					recordType = "AAAA"
				}
				if checkResp, e := rpcClient.DNSDomainRPC().ExistDNSDomainRecord(ctx, &pb.ExistDNSDomainRecordRequest{
					DnsDomainId: cluster.DnsDomainId, Name: cluster.DnsName, Type: recordType, Route: route.Code, Value: node.IpAddr,
				}); e == nil && checkResp != nil {
					isResolved = checkResp.IsOk
				}
			}
			nodes = append(nodes, gin.H{
				"id": node.Id, "name": node.Name, "ipAddr": node.IpAddr, "ipAddrId": node.NodeIPAddressId,
				"routeName": route.Name, "routeCode": route.Code, "isInstalled": installedIds[node.Id],
				"isResolved": isResolved, "isBackup": node.IsBackupForCluster || node.IsBackupForGroup, "isOffline": node.IsOffline,
			})
		}
	}
	// 网站 DNS 记录
	serversResp, err := rpcClient.ServerRPC().FindAllEnabledServersDNSWithNodeClusterId(ctx, &pb.FindAllEnabledServersDNSWithNodeClusterIdRequest{NodeClusterId: clusterId})
	servers := []gin.H{}
	if err == nil && serversResp != nil {
		for _, server := range serversResp.Servers {
			var isResolved = false
			if cluster.DnsDomainId > 0 && len(cluster.DnsName) > 0 && len(server.DnsName) > 0 && len(domainName) > 0 {
				if checkResp, e := rpcClient.DNSDomainRPC().ExistDNSDomainRecord(ctx, &pb.ExistDNSDomainRecordRequest{
					DnsDomainId: cluster.DnsDomainId, Name: server.DnsName, Type: "CNAME", Value: cluster.DnsName + "." + domainName,
				}); e == nil && checkResp != nil {
					isResolved = checkResp.IsOk
				}
			}
			servers = append(servers, gin.H{"id": server.Id, "name": server.Name, "dnsName": server.DnsName, "isResolved": isResolved})
		}
	}
	// 变化与问题
	var dnsHasChanges = false
	if chResp, e := rpcClient.NodeClusterRPC().CheckNodeClusterDNSChanges(ctx, &pb.CheckNodeClusterDNSChangesRequest{NodeClusterId: clusterId}); e == nil && chResp != nil {
		dnsHasChanges = chResp.IsChanged
	}
	issues := []gin.H{}
	if iResp, e := rpcClient.DNSRPC().FindAllDNSIssues(ctx, &pb.FindAllDNSIssuesRequest{NodeClusterId: clusterId}); e == nil && iResp != nil {
		for _, issue := range iResp.Issues {
			issues = append(issues, gin.H{
				"target": issue.Target, "targetId": issue.TargetId, "type": issue.Type,
				"description": issue.Description, "params": issue.Params, "mustFix": issue.MustFix,
			})
		}
	}
	tasks := []gin.H{}
	if tResp, e := rpcClient.DNSTaskRPC().FindAllDoingDNSTasks(ctx, &pb.FindAllDoingDNSTasksRequest{NodeClusterId: clusterId}); e == nil && tResp != nil {
		for _, task := range tResp.DnsTasks {
			var nodeName, serverName string
			if task.Node != nil {
				nodeName = task.Node.Name
			}
			if task.Server != nil {
				serverName = task.Server.Name
			}
			tasks = append(tasks, gin.H{
				"id": task.Id, "type": task.Type, "isDone": task.IsDone, "isOk": task.IsOk, "error": task.Error,
				"updatedTime": timeutil.FormatTime("Y-m-d H:i:s", task.UpdatedAt),
				"nodeName": nodeName, "serverName": serverName,
			})
		}
	}
	respondOK(c, gin.H{
		"cluster": gin.H{"id": cluster.Id, "name": cluster.Name},
		"dns":     dnsInfo, "domains": domains, "nodes": nodes, "servers": servers,
		"dnsHasChanges": dnsHasChanges, "issues": issues, "tasks": tasks,
	})
}

func handleDNSClusterUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	dnsName := strings.TrimSpace(stringValue(body["dnsName"]))
	if dnsName != "" {
		if !domainutils.ValidateDomainFormat(dnsName) {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入正确的DNS子域名")
			return
		}
		if checkResp, err := rpcClient.NodeClusterRPC().CheckNodeClusterDNSName(ctx, &pb.CheckNodeClusterDNSNameRequest{NodeClusterId: clusterId, DnsName: dnsName}); err == nil && checkResp != nil && checkResp.IsUsed {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此DNS子域名已经被使用")
			return
		}
	}
	_, err := rpcClient.NodeClusterRPC().UpdateNodeClusterDNS(ctx, &pb.UpdateNodeClusterDNSRequest{
		NodeClusterId:       clusterId,
		DnsName:             dnsName,
		DnsDomainId:         int64Number(body["domainId"]),
		NodesAutoSync:       boolValue(body["nodesAutoSync"]),
		ServersAutoSync:     boolValue(body["serversAutoSync"]),
		CnameRecords:        stringSlice(body["cnameRecords"]),
		Ttl:                 int32(int64Number(body["ttl"])),
		CnameAsDomain:       boolValue(body["cnameAsDomain"]),
		IncludingLnNodes:    boolValue(body["includingLnNodes"]),
		GenerateServerCNAME: boolValue(body["generateServerCNAME"]),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改集群DNS设置")
	respondOK(c, gin.H{"ok": true})
}

// ==================== DNS Provider Detail / Update / Domains ====================

func handleDNSProviderDetail(c *gin.Context) {
	providerId, ok := parseInt64Param(c, "providerId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.DNSProviderRPC().FindEnabledDNSProvider(ctx, &pb.FindEnabledDNSProviderRequest{DnsProviderId: providerId, MaskParams: false})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.DnsProvider == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到 DNS 服务商")
		return
	}
	p := resp.DnsProvider
	page, size, offset := parsePagination(c, 20)
	var filter = strings.TrimSpace(c.Query("filter"))
	var isDeleted = filter == "deleted"
	var isDown = filter == "down"
	countResp, err := rpcClient.DNSDomainRPC().CountAllDNSDomainsWithDNSProviderId(ctx, &pb.CountAllDNSDomainsWithDNSProviderIdRequest{
		DnsProviderId: providerId, IsDeleted: isDeleted, IsDown: isDown,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	domains := []gin.H{}
	if countResp.Count > 0 {
		dResp, err := rpcClient.DNSDomainRPC().ListBasicDNSDomainsWithDNSProviderId(ctx, &pb.ListBasicDNSDomainsWithDNSProviderIdRequest{
			DnsProviderId: providerId, IsDeleted: isDeleted, IsDown: isDown, Offset: offset, Size: size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, d := range dResp.DnsDomains {
			domains = append(domains, gin.H{
				"id": d.Id, "name": d.Name, "isOn": d.IsOn, "isUp": d.IsUp, "isDeleted": d.IsDeleted,
				"dataUpdatedTime": timeutil.FormatTime("Y-m-d H:i:s", d.DataUpdatedAt),
				"countRoutes":     len(d.Routes), "countServerRecords": d.CountServerRecords, "serversChanged": d.ServersChanged,
				"countNodeRecords": d.CountNodeRecords, "nodesChanged": d.NodesChanged,
				"countClusters": d.CountNodeClusters, "countAllNodes": d.CountAllNodes, "countAllServers": d.CountAllServers,
			})
		}
	}
	respondOK(c, gin.H{
		"provider": gin.H{
			"id": p.Id, "name": p.Name, "type": p.Type, "typeName": p.TypeName, "minTTL": p.MinTTL,
			"apiParams": parseJSONMap(p.ApiParamsJSON),
		},
		"domains": pagedResponse(domains, countResp.Count, page, size),
	})
}

func handleDNSProviderUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	providerId, ok := parseInt64Param(c, "providerId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.DNSProviderRPC().FindEnabledDNSProvider(ctx, &pb.FindEnabledDNSProviderRequest{DnsProviderId: providerId, MaskParams: false})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.DnsProvider == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到 DNS 服务商")
		return
	}
	p := resp.DnsProvider
	name := stringValue(body["name"])
	if name == "" {
		name = p.Name
	}
	if strings.TrimSpace(name) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入服务商名称")
		return
	}
	apiParams := p.ApiParamsJSON
	if v, ok := body["apiParams"]; ok {
		apiParams = jsonBytes(v, map[string]any{})
	}
	ttl := p.MinTTL
	if v, ok := body["minTTL"]; ok {
		ttl = int32(int64Number(v))
	}
	_, err = rpcClient.DNSProviderRPC().UpdateDNSProvider(ctx, &pb.UpdateDNSProviderRequest{
		DnsProviderId: providerId, Name: strings.TrimSpace(name), ApiParamsJSON: apiParams, MinTTL: ttl,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改DNS服务商 "+name)
	respondOK(c, gin.H{"ok": true})
}

func handleDNSDomainCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	providerId, ok := parseInt64Param(c, "providerId")
	if !ok {
		return
	}
	var req struct {
		Name string `json:"name"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入域名")
		return
	}
	name := strings.ToLower(strings.ReplaceAll(strings.TrimSpace(req.Name), " ", ""))
	if !domainutils.ValidateDomainFormat(name) || !strings.Contains(name, ".") {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入正确的域名格式")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.DNSDomainRPC().CreateDNSDomain(adminRPCContext(c, rpcClient), &pb.CreateDNSDomainRequest{DnsProviderId: providerId, Name: name})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": resp.DnsDomainId})
}

func handleDNSDomainDetail(c *gin.Context) {
	domainId, ok := parseInt64Param(c, "domainId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.DNSDomainRPC().FindDNSDomain(ctx, &pb.FindDNSDomainRequest{DnsDomainId: domainId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.DnsDomain == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到域名")
		return
	}
	d := resp.DnsDomain
	routes := []gin.H{}
	if rResp, err := rpcClient.DNSDomainRPC().FindAllDNSDomainRoutes(ctx, &pb.FindAllDNSDomainRoutesRequest{DnsDomainId: domainId}); err == nil && rResp != nil {
		for _, r := range rResp.Routes {
			routes = append(routes, gin.H{"name": r.Name, "code": r.Code})
		}
	}
	clusters := []gin.H{}
	if cResp, err := rpcClient.NodeClusterRPC().FindAllEnabledNodeClustersWithDNSDomainId(ctx, &pb.FindAllEnabledNodeClustersWithDNSDomainIdRequest{DnsDomainId: domainId}); err == nil && cResp != nil {
		for _, cluster := range cResp.NodeClusters {
			clusters = append(clusters, gin.H{"id": cluster.Id, "name": cluster.Name, "dnsName": cluster.DnsName})
		}
	}
	respondOK(c, gin.H{
		"id": d.Id, "name": d.Name, "isOn": d.IsOn, "isUp": d.IsUp, "isDeleted": d.IsDeleted,
		"providerId": d.ProviderId, "dataError": d.DataError,
		"dataUpdatedTime":    timeutil.FormatTime("Y-m-d H:i:s", d.DataUpdatedAt),
		"countServerRecords": d.CountServerRecords, "countNodeRecords": d.CountNodeRecords,
		"countAllServers": d.CountAllServers, "countAllNodes": d.CountAllNodes,
		"serversChanged": d.ServersChanged, "nodesChanged": d.NodesChanged,
		"routes": routes, "clusters": clusters,
	})
}

func handleDNSDomainUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	domainId, ok := parseInt64Param(c, "domainId")
	if !ok {
		return
	}
	var req struct {
		Name string `json:"name"`
		IsOn bool   `json:"isOn"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入域名")
		return
	}
	name := strings.ToLower(strings.ReplaceAll(strings.TrimSpace(req.Name), " ", ""))
	if !domainutils.ValidateDomainFormat(name) || !strings.Contains(name, ".") {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入正确的域名格式")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.DNSDomainRPC().UpdateDNSDomain(adminRPCContext(c, rpcClient), &pb.UpdateDNSDomainRequest{DnsDomainId: domainId, Name: name, IsOn: req.IsOn})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleDNSDomainDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	domainId, ok := parseInt64Param(c, "domainId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	if resp, err := rpcClient.NodeClusterRPC().CountAllEnabledNodeClustersWithDNSDomainId(ctx, &pb.CountAllEnabledNodeClustersWithDNSDomainIdRequest{DnsDomainId: domainId}); err == nil && resp != nil && resp.Count > 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此域名正被集群使用，不能删除")
		return
	}
	_, err := rpcClient.DNSDomainRPC().DeleteDNSDomain(ctx, &pb.DeleteDNSDomainRequest{DnsDomainId: domainId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleDNSDomainSync(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	domainId, ok := parseInt64Param(c, "domainId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.DNSDomainRPC().SyncDNSDomainData(adminRPCContext(c, rpcClient), &pb.SyncDNSDomainDataRequest{DnsDomainId: domainId})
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

func handleDNSDomainRecover(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	domainId, ok := parseInt64Param(c, "domainId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.DNSDomainRPC().RecoverDNSDomain(adminRPCContext(c, rpcClient), &pb.RecoverDNSDomainRequest{DnsDomainId: domainId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== DNS Issues / Tasks ====================

func handleDNSIssueUpdateNode(c *gin.Context) {
	var nodeId int64
	var body map[string]any
	if c.Request.Method == http.MethodGet {
		nodeId, _ = parseInt64Param(c, "nodeId")
		if nodeId <= 0 {
			nodeId = parseInt64Query(c, "nodeId")
		}
	} else {
		if denyDemoMode(c) {
			return
		}
		var ok bool
		body, ok = bindJSONMap(c)
		if !ok {
			return
		}
		nodeId = int64Number(body["nodeId"])
	}
	if nodeId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "缺少节点 ID")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	nodeResp, err := rpcClient.NodeRPC().FindEnabledNode(adminRPCContext(c, rpcClient), &pb.FindEnabledNodeRequest{NodeId: nodeId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if nodeResp.Node == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到节点")
		return
	}
	var clusterId int64
	if nodeResp.Node.NodeCluster != nil {
		clusterId = nodeResp.Node.NodeCluster.Id
	}
	dnsResp, err := rpcClient.NodeRPC().FindEnabledNodeDNS(adminRPCContext(c, rpcClient), &pb.FindEnabledNodeDNSRequest{NodeId: nodeId, NodeClusterId: clusterId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var current = gin.H{"nodeId": nodeId, "ipAddr": "", "nodeIPAddressId": int64(0), "dnsDomainId": int64(0), "routes": []string{}, "routesAll": []gin.H{}}
	if dnsResp.Node != nil {
		var routes = []string{}
		for _, r := range dnsResp.Node.Routes {
			routes = append(routes, r.Code)
		}
		current["ipAddr"] = dnsResp.Node.IpAddr
		current["nodeIPAddressId"] = dnsResp.Node.NodeIPAddressId
		current["dnsDomainId"] = dnsResp.Node.DnsDomainId
		current["dnsDomainName"] = dnsResp.Node.DnsDomainName
		current["routes"] = routes
		if dnsResp.Node.DnsDomainId > 0 {
			if rResp, e := rpcClient.DNSDomainRPC().FindAllDNSDomainRoutes(adminRPCContext(c, rpcClient), &pb.FindAllDNSDomainRoutesRequest{DnsDomainId: dnsResp.Node.DnsDomainId}); e == nil && rResp != nil {
				all := []gin.H{}
				for _, r := range rResp.Routes {
					all = append(all, gin.H{"name": r.Name, "code": r.Code})
				}
				current["routesAll"] = all
			}
		}
	}
	if c.Request.Method == http.MethodGet {
		respondOK(c, current)
		return
	}
	_, err = rpcClient.NodeRPC().UpdateNodeDNS(adminRPCContext(c, rpcClient), &pb.UpdateNodeDNSRequest{
		NodeId: nodeId, IpAddr: stringValue(body["ipAddr"]), NodeIPAddressId: int64Number(body["nodeIPAddressId"]),
		DnsDomainId: int64Number(body["dnsDomainId"]), Routes: stringSlice(body["routes"]),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleDNSTaskDetail(c *gin.Context) {
	taskId, ok := parseInt64Param(c, "taskId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.DNSTaskRPC().FindAllDoingDNSTasks(adminRPCContext(c, rpcClient), &pb.FindAllDoingDNSTasksRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	for _, task := range resp.DnsTasks {
		if task.Id == taskId {
			respondOK(c, gin.H{
				"id": task.Id, "type": task.Type, "isDone": task.IsDone, "isOk": task.IsOk, "error": task.Error,
				"updatedTime": timeutil.FormatTime("Y-m-d H:i:s", task.UpdatedAt),
				"clusterName": func() string {
					if task.NodeCluster != nil {
						return task.NodeCluster.Name
					}
					return ""
				}(),
				"domainName": func() string {
					if task.DnsDomain != nil {
						return task.DnsDomain.Name
					}
					return ""
				}(),
			})
			return
		}
	}
	respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到任务")
}

var _ = json.Marshal
