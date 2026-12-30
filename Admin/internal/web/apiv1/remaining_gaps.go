// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"io"
	"mime"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/configloaders"
	"github.com/TeaOSLab/EdgeAdmin/internal/configs"
	teaconst "github.com/TeaOSLab/EdgeAdmin/internal/const"
	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeAdmin/internal/utils/otputils"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/clusters/clusterutils"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/helpers"
	"github.com/TeaOSLab/EdgeCommon/pkg/configutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/nodeconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/firewallconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/sslconfigs"
	"github.com/gin-gonic/gin"
	"github.com/iwind/TeaGo/Tea"
	"github.com/iwind/TeaGo/rands"
	timeutil "github.com/iwind/TeaGo/utils/time"
	"github.com/skip2/go-qrcode"
	"github.com/xlzd/gotp"
)

// ==================== Node Logs Actions ====================

func handleNodeLogsRead(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		LogIds []int64 `json:"logIds"`
		Ids    []int64 `json:"ids"`
		NodeId int64   `json:"nodeId"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	logIds := req.LogIds
	if len(logIds) == 0 {
		logIds = req.Ids
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.NodeLogRPC().UpdateNodeLogsRead(adminRPCContext(c, rpcClient), &pb.UpdateNodeLogsReadRequest{
		NodeLogIds: logIds,
		NodeId:     req.NodeId,
		Role:       nodeconfigs.NodeRoleNode,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	helpers.NotifyNodeLogsCountChange()
	respondOK(c, gin.H{"ok": true})
}

func handleNodeLogsReadAll(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.NodeLogRPC().UpdateAllNodeLogsRead(adminRPCContext(c, rpcClient), &pb.UpdateAllNodeLogsReadRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	helpers.NotifyNodeLogsCountChange()
	respondOK(c, gin.H{"ok": true})
}

func handleNodeLogsDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	keyword := strings.TrimSpace(stringValue(body["keyword"]))
	if keyword == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "目前仅允许通过关键词删除")
		return
	}
	var fixedState configutils.BoolState = 0
	var allServers = false
	logType := strings.TrimSpace(stringValue(body["type"]))
	if logType == "needFix" {
		fixedState = configutils.BoolStateNo
		allServers = true
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.NodeLogRPC().DeleteNodeLogs(adminRPCContext(c, rpcClient), &pb.DeleteNodeLogsRequest{
		NodeClusterId: int64Number(body["clusterId"]),
		NodeId:        int64Number(body["nodeId"]),
		Role:          nodeconfigs.NodeRoleNode,
		DayFrom:       strings.TrimSpace(stringValue(body["dayFrom"])),
		DayTo:         strings.TrimSpace(stringValue(body["dayTo"])),
		Keyword:       keyword,
		Level:         strings.TrimSpace(stringValue(body["level"])),
		IsUnread:      logType == "unread",
		Tag:           strings.TrimSpace(stringValue(body["tag"])),
		FixedState:    int32(fixedState),
		AllServers:    allServers,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "批量删除节点运行日志")
	respondOK(c, gin.H{"ok": true})
}

// ==================== Node Task Actions ====================

func handleNodeTasksCheck(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeTaskRPC().ExistsNodeTasks(adminRPCContext(c, rpcClient), &pb.ExistsNodeTasksRequest{
		ExcludeTypes: []string{"ipItemChanged"},
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"isDoing": resp.ExistTasks, "hasError": resp.ExistError})
}

func handleNodeTasksDeleteAll(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.NodeTaskRPC().DeleteAllNodeTasks(adminRPCContext(c, rpcClient), &pb.DeleteAllNodeTasksRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "删除全部节点同步任务")
	respondOK(c, gin.H{"ok": true})
}

func handleNodeTasksDeleteBatch(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		TaskIds []int64 `json:"taskIds"`
		Ids     []int64 `json:"ids"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	taskIds := req.TaskIds
	if len(taskIds) == 0 {
		taskIds = req.Ids
	}
	if len(taskIds) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择要删除的任务")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.NodeTaskRPC().DeleteNodeTasks(adminRPCContext(c, rpcClient), &pb.DeleteNodeTasksRequest{NodeTaskIds: taskIds})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "批量删除节点同步任务")
	respondOK(c, gin.H{"ok": true})
}

func handleClusterNodeBatchCreate(c *gin.Context) {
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
	groupID := int64Number(body["groupId"])
	regionID := int64Number(body["regionId"])
	var ipList []string
	for _, line := range strings.FieldsFunc(stringValue(body["ipList"]), func(r rune) bool { return r == '\n' || r == '\r' }) {
		line = strings.TrimSpace(strings.ReplaceAll(line, " ", ""))
		if line == "" {
			continue
		}
		if net.ParseIP(line) == nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "发现错误的IP地址："+line)
			return
		}
		ipList = append(ipList, line)
	}
	if len(ipList) == 0 {
		for _, raw := range stringSlice(body["ipAddresses"]) {
			line := strings.TrimSpace(raw)
			if line == "" {
				continue
			}
			if net.ParseIP(line) == nil {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "发现错误的IP地址："+line)
				return
			}
			ipList = append(ipList, line)
		}
	}
	if len(ipList) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入节点IP列表")
		return
	}
	seen := map[string]bool{}
	uniqueIPs := make([]string, 0, len(ipList))
	for _, ip := range ipList {
		if seen[ip] {
			continue
		}
		seen[ip] = true
		uniqueIPs = append(uniqueIPs, ip)
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	nodeIds := []int64{}
	for _, ip := range uniqueIPs {
		resp, err := rpcClient.NodeRPC().CreateNode(ctx, &pb.CreateNodeRequest{
			Name:          ip,
			NodeClusterId: clusterId,
			NodeGroupId:   groupID,
			NodeRegionId:  regionID,
			NodeLogin:     nil,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		nodeIds = append(nodeIds, resp.NodeId)
		if _, err := rpcClient.NodeIPAddressRPC().CreateNodeIPAddress(ctx, &pb.CreateNodeIPAddressRequest{
			NodeId: resp.NodeId, Role: nodeconfigs.NodeRoleNode, Name: "IP地址", Ip: ip, CanAccess: true, IsUp: true,
		}); err != nil {
			respondRPCError(c, err)
			return
		}
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "批量创建边缘节点")
	respondOK(c, gin.H{"ok": true, "count": len(nodeIds), "nodeIds": nodeIds})
}

// ==================== Cluster Options / Actions ====================

func handleClusterPin(c *gin.Context) {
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
	isPinned := boolValue(body["isPinned"])
	if _, err := rpcClient.NodeClusterRPC().UpdateNodeClusterPinned(adminRPCContext(c, rpcClient), &pb.UpdateNodeClusterPinnedRequest{
		NodeClusterId: clusterId, IsPinned: isPinned,
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	if isPinned {
		createAuditLog(c, rpcClient, oplogs.LevelInfo, "置顶节点集群")
	} else {
		createAuditLog(c, rpcClient, oplogs.LevelInfo, "取消置顶节点集群")
	}
	respondOK(c, gin.H{"ok": true})
}

func handleClusterOptions(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeClusterRPC().FindAllEnabledNodeClusters(adminRPCContext(c, rpcClient), &pb.FindAllEnabledNodeClustersRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, item := range resp.NodeClusters {
		items = append(items, gin.H{"id": item.Id, "name": item.Name})
	}
	respondOK(c, gin.H{"items": items, "clusters": items})
}

func handleClusterNodeOptions(c *gin.Context) {
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeRPC().FindAllEnabledNodesWithNodeClusterId(adminRPCContext(c, rpcClient), &pb.FindAllEnabledNodesWithNodeClusterIdRequest{
		NodeClusterId: clusterId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, item := range resp.Nodes {
		items = append(items, gin.H{"id": item.Id, "name": item.Name})
	}
	respondOK(c, gin.H{"items": items, "nodes": items})
}

func handleClusterGroupOptions(c *gin.Context) {
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeGroupRPC().FindAllEnabledNodeGroupsWithNodeClusterId(adminRPCContext(c, rpcClient), &pb.FindAllEnabledNodeGroupsWithNodeClusterIdRequest{
		NodeClusterId: clusterId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, item := range resp.NodeGroups {
		items = append(items, gin.H{"id": item.Id, "name": item.Name})
	}
	respondOK(c, gin.H{"items": items, "groups": items})
}

func handleClusterRegionOptions(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeRegionRPC().FindAllAvailableNodeRegions(adminRPCContext(c, rpcClient), &pb.FindAllAvailableNodeRegionsRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, item := range resp.NodeRegions {
		items = append(items, gin.H{"id": item.Id, "name": item.Name})
	}
	respondOK(c, gin.H{"items": items, "regions": items})
}

func handleClusterRegionSort(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		RegionIds []int64 `json:"regionIds"`
		Ids       []int64 `json:"ids"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	ids := req.RegionIds
	if len(ids) == 0 {
		ids = req.Ids
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	if _, err := rpcClient.NodeRegionRPC().UpdateNodeRegionOrders(adminRPCContext(c, rpcClient), &pb.UpdateNodeRegionOrdersRequest{NodeRegionIds: ids}); err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改节点区域排序")
	respondOK(c, gin.H{"ok": true})
}

func handleClusterNodeGroupSort(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	var req struct {
		GroupIds []int64 `json:"groupIds"`
		Ids      []int64 `json:"ids"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	ids := req.GroupIds
	if len(ids) == 0 {
		ids = req.Ids
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	if _, err := rpcClient.NodeGroupRPC().UpdateNodeGroupOrders(adminRPCContext(c, rpcClient), &pb.UpdateNodeGroupOrdersRequest{NodeGroupIds: ids}); err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改节点分组排序 #"+formatInt64(clusterId))
	respondOK(c, gin.H{"ok": true})
}

func handleClusterInstallers(c *gin.Context) {
	files := clusterutils.ListInstallerFiles()
	if files == nil {
		respondOK(c, gin.H{"items": []any{}})
		return
	}
	respondOK(c, gin.H{"items": files})
}

func handleClusterDownloadInstaller(c *gin.Context) {
	name := strings.TrimSpace(c.Query("name"))
	if name == "" || !regexp.MustCompile(`^[a-zA-Z0-9.-]+$`).MatchString(name) {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到安装文件")
		return
	}
	var zipFile = Tea.Root + "/edge-api/deploy/" + name
	fp, err := os.Open(zipFile)
	if err != nil {
		if os.IsNotExist(err) {
			respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到安装文件")
			return
		}
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "无法打开安装文件")
		return
	}
	defer func() { _ = fp.Close() }()
	stat, err := fp.Stat()
	if err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "无法读取安装文件")
		return
	}
	c.Header("Content-Disposition", "attachment; filename=\""+name+"\"")
	c.Header("Content-Type", "application/zip")
	c.Header("Content-Length", formatInt64(stat.Size()))
	_, _ = io.Copy(c.Writer, fp)
}

func handleSuggestLoginPorts(c *gin.Context) {
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	host := strings.TrimSpace(stringValue(body["host"]))
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeLoginRPC().FindNodeLoginSuggestPorts(adminRPCContext(c, rpcClient), &pb.FindNodeLoginSuggestPortsRequest{Host: host})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	ports := resp.Ports
	if ports == nil {
		ports = []int32{}
	}
	availablePorts := resp.AvailablePorts
	if availablePorts == nil {
		availablePorts = []int32{}
	}
	respondOK(c, gin.H{"ports": ports, "availablePorts": availablePorts})
}

// ==================== DNS Options / Tasks / Domain Detail ====================

func handleDNSDomainOptions(c *gin.Context) {
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	providerId := int64Number(body["providerId"])
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.DNSDomainRPC().FindAllBasicDNSDomainsWithDNSProviderId(adminRPCContext(c, rpcClient), &pb.FindAllBasicDNSDomainsWithDNSProviderIdRequest{
		DnsProviderId: providerId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	domains := append([]*pb.DNSDomain{}, resp.DnsDomains...)
	sort.Slice(domains, func(i, j int) bool { return domains[i].Name < domains[j].Name })
	items := []gin.H{}
	for _, domain := range domains {
		if !domain.IsOn || domain.IsDeleted || !domain.IsUp {
			continue
		}
		items = append(items, gin.H{"id": domain.Id, "name": domain.Name})
	}
	respondOK(c, gin.H{"items": items, "domains": items})
}

func handleDNSProviderOptions(c *gin.Context) {
	providerType := strings.TrimSpace(c.Query("type"))
	if providerType == "" && c.Request.Method == http.MethodPost {
		if body, ok := bindJSONMap(c); ok {
			providerType = strings.TrimSpace(stringValue(body["type"]))
		}
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.DNSProviderRPC().FindAllEnabledDNSProvidersWithType(adminRPCContext(c, rpcClient), &pb.FindAllEnabledDNSProvidersWithTypeRequest{
		ProviderTypeCode: providerType,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, provider := range resp.DnsProviders {
		items = append(items, gin.H{"id": provider.Id, "name": provider.Name})
	}
	respondOK(c, gin.H{"items": items, "providers": items})
}

func handleDNSIssueSyncDomain(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	domainId := int64Number(body["domainId"])
	if domainId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择要同步的域名")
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
		respondOK(c, gin.H{"ok": false, "shouldFix": resp.ShouldFix, "error": resp.Error})
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleDNSTasksCheck(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.DNSTaskRPC().ExistsDNSTasks(adminRPCContext(c, rpcClient), &pb.ExistsDNSTasksRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"isDoing": resp.ExistTasks, "hasError": resp.ExistError})
}

func handleDNSTasksDeleteAll(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.DNSTaskRPC().DeleteAllDNSTasks(adminRPCContext(c, rpcClient), &pb.DeleteAllDNSTasksRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "删除全部DNS同步任务")
	respondOK(c, gin.H{"ok": true})
}

func handleDNSDomainServers(c *gin.Context) {
	domainId, ok := parseInt64Param(c, "domainId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	domainResp, err := rpcClient.DNSDomainRPC().FindBasicDNSDomain(ctx, &pb.FindBasicDNSDomainRequest{DnsDomainId: domainId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if domainResp.DnsDomain == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到域名")
		return
	}
	domain := domainResp.DnsDomain
	clustersResp, err := rpcClient.NodeClusterRPC().FindAllEnabledNodeClustersWithDNSDomainId(ctx, &pb.FindAllEnabledNodeClustersWithDNSDomainIdRequest{DnsDomainId: domainId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	clusters := []gin.H{}
	for _, cluster := range clustersResp.NodeClusters {
		serversResp, err := rpcClient.ServerRPC().FindAllEnabledServersDNSWithNodeClusterId(ctx, &pb.FindAllEnabledServersDNSWithNodeClusterIdRequest{NodeClusterId: cluster.Id})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		servers := []gin.H{}
		for _, server := range serversResp.Servers {
			isOk := false
			if cluster.DnsName != "" && server.DnsName != "" {
				if checkResp, err := rpcClient.DNSDomainRPC().ExistDNSDomainRecord(ctx, &pb.ExistDNSDomainRecordRequest{
					DnsDomainId: domainId, Name: server.DnsName, Type: "CNAME", Value: cluster.DnsName + "." + domain.Name,
				}); err == nil && checkResp != nil {
					isOk = checkResp.IsOk
				}
			}
			servers = append(servers, gin.H{"id": server.Id, "name": server.Name, "dnsName": server.DnsName, "isOk": isOk})
		}
		clusters = append(clusters, gin.H{"id": cluster.Id, "name": cluster.Name, "dnsName": cluster.DnsName, "servers": servers})
	}
	respondOK(c, gin.H{"domain": domain.Name, "clusters": clusters})
}

func handleDNSDomainNodes(c *gin.Context) {
	domainId, ok := parseInt64Param(c, "domainId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	domainResp, err := rpcClient.DNSDomainRPC().FindBasicDNSDomain(ctx, &pb.FindBasicDNSDomainRequest{DnsDomainId: domainId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if domainResp.DnsDomain == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到域名")
		return
	}
	domain := domainResp.DnsDomain
	clustersResp, err := rpcClient.NodeClusterRPC().FindAllEnabledNodeClustersWithDNSDomainId(ctx, &pb.FindAllEnabledNodeClustersWithDNSDomainIdRequest{DnsDomainId: domainId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	clusters := []gin.H{}
	for _, cluster := range clustersResp.NodeClusters {
		nodesResp, err := rpcClient.NodeRPC().FindAllEnabledNodesDNSWithNodeClusterId(ctx, &pb.FindAllEnabledNodesDNSWithNodeClusterIdRequest{
			NodeClusterId: cluster.Id, IsInstalled: true,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		nodes := []gin.H{}
		for _, node := range nodesResp.Nodes {
			isOk := false
			if node.IpAddr != "" && cluster.DnsName != "" {
				recordType := "A"
				if strings.Contains(node.IpAddr, ":") {
					recordType = "AAAA"
				}
				route := cluster.DnsDefaultRoute
				if len(node.Routes) > 0 && node.Routes[0] != nil {
					route = node.Routes[0].Code
				}
				if checkResp, err := rpcClient.DNSDomainRPC().ExistDNSDomainRecord(ctx, &pb.ExistDNSDomainRecordRequest{
					DnsDomainId: domainId, Name: cluster.DnsName, Type: recordType, Route: route, Value: node.IpAddr,
				}); err == nil && checkResp != nil {
					isOk = checkResp.IsOk
				}
			}
			nodes = append(nodes, gin.H{
				"id": node.Id, "name": node.Name, "ipAddr": node.IpAddr, "clusterId": node.NodeClusterId, "isOk": isOk,
			})
		}
		clusters = append(clusters, gin.H{"id": cluster.Id, "name": cluster.Name, "domain": domain.Name, "nodes": nodes})
	}
	respondOK(c, gin.H{"domain": domain.Name, "clusters": clusters})
}

// ==================== Server Batch / Logs / DNS / Sort Actions ====================

func handleServersDeleteBatch(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		ServerIds []int64 `json:"serverIds"`
		Ids       []int64 `json:"ids"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	ids := req.ServerIds
	if len(ids) == 0 {
		ids = req.Ids
	}
	if len(ids) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择要删除的网站")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	if _, err := rpcClient.ServerRPC().DeleteServers(adminRPCContext(c, rpcClient), &pb.DeleteServersRequest{ServerIds: ids}); err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "批量删除网站服务")
	respondOK(c, gin.H{"ok": true})
}

func handleServersNearby(c *gin.Context) {
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	serverId := int64Number(body["serverId"])
	urlPattern := stringValue(body["url"])
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.ServerRPC().FindNearbyServers(adminRPCContext(c, rpcClient), &pb.FindNearbyServersRequest{ServerId: serverId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	groups := []gin.H{}
	for _, group := range resp.Groups {
		name := group.Name
		switch resp.Scope {
		case "cluster":
			name = "[集群]" + name
		case "group":
			name = "[分组]" + name
		}
		items := []gin.H{}
		for _, server := range group.Servers {
			url := strings.ReplaceAll(urlPattern, "${serverId}", formatInt64(server.Id))
			items = append(items, gin.H{"id": server.Id, "name": server.Name, "url": url, "isActive": serverId == server.Id})
		}
		groups = append(groups, gin.H{"name": name, "items": items})
	}
	respondOK(c, gin.H{"scope": resp.Scope, "groups": groups})
}

func handleAccessLogHasLogs(c *gin.Context) {
	method := c.Request.Method
	params := map[string]any{}
	if method == http.MethodPost {
		if body, ok := bindJSONMap(c); ok {
			params = body
		} else {
			return
		}
	} else {
		for key, values := range c.Request.URL.Query() {
			if len(values) > 0 {
				params[key] = values[0]
			}
		}
	}
	day := strings.TrimSpace(stringValue(params["day"]))
	if day == "" {
		day = timeutil.Format("Y-m-d")
	}
	if regexp.MustCompile(`\d{4}-\d{2}-\d{2}`).MatchString(day) {
		day = strings.ReplaceAll(day, "-", "")
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.HTTPAccessLogRPC().ListHTTPAccessLogs(adminRPCContext(c, rpcClient), &pb.ListHTTPAccessLogsRequest{
		Partition:         int32(int64Number(params["partition"])),
		RequestId:         strings.TrimSpace(stringValue(params["requestId"])),
		NodeClusterId:     int64Number(params["clusterId"]),
		NodeId:            int64Number(params["nodeId"]),
		ServerId:          int64Number(params["serverId"]),
		HasError:          boolValue(params["hasError"]) || int64Number(params["hasError"]) > 0,
		HasFirewallPolicy: boolValue(params["hasWAF"]) || boolValue(params["hasFirewallPolicy"]) || int64Number(params["hasWAF"]) > 0,
		Day:               day,
		HourFrom:          strings.TrimSpace(stringValue(params["hour"])),
		HourTo:            strings.TrimSpace(stringValue(params["hour"])),
		Keyword:           strings.TrimSpace(stringValue(params["keyword"])),
		Ip:                strings.TrimSpace(stringValue(params["ip"])),
		Domain:            strings.TrimSpace(stringValue(params["domain"])),
		Size:              1,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"hasLogs": len(resp.HttpAccessLogs) > 0})
}

func handleAccessLogPartitions(c *gin.Context) {
	day := strings.TrimSpace(c.Query("day"))
	if day == "" {
		day = timeutil.Format("Ymd")
	}
	day = strings.ReplaceAll(day, "-", "")
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.HTTPAccessLogRPC().FindHTTPAccessLogPartitions(adminRPCContext(c, rpcClient), &pb.FindHTTPAccessLogPartitionsRequest{Day: day})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	partitions := resp.Partitions
	if partitions == nil {
		partitions = []int32{}
	}
	respondOK(c, gin.H{"partitions": partitions})
}

func accessLogHeadersToStrings(headers map[string]*pb.Strings) map[string][]string {
	result := map[string][]string{}
	for key, values := range headers {
		if values == nil {
			continue
		}
		result[key] = values.Values
	}
	return result
}

func handleAccessLogDetail(c *gin.Context) {
	requestId := strings.TrimSpace(c.Query("requestId"))
	if requestId == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "缺少 requestId")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.HTTPAccessLogRPC().FindHTTPAccessLog(adminRPCContext(c, rpcClient), &pb.FindHTTPAccessLogRequest{RequestId: requestId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.HttpAccessLog == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到访问日志")
		return
	}
	item := resp.HttpAccessLog
	statusMessage := item.StatusMessage
	if statusMessage == "" {
		statusMessage = http.StatusText(int(item.Status))
	}
	nodeName := ""
	if item.Node != nil {
		nodeName = item.Node.Name
	}
	respondOK(c, gin.H{
		"requestId":           item.RequestId,
		"serverId":            item.ServerId,
		"nodeId":              item.NodeId,
		"nodeName":            nodeName,
		"locationId":          item.LocationId,
		"rewriteId":           item.RewriteId,
		"originId":            item.OriginId,
		"remoteAddr":          item.RemoteAddr,
		"rawRemoteAddr":       item.RawRemoteAddr,
		"remotePort":          item.RemotePort,
		"remoteUser":          item.RemoteUser,
		"requestURI":          item.RequestURI,
		"requestPath":         item.RequestPath,
		"requestLength":       item.RequestLength,
		"requestTime":         item.RequestTime,
		"requestMethod":       item.RequestMethod,
		"requestFilename":     item.RequestFilename,
		"requestBody":         string(item.RequestBody),
		"scheme":              item.Scheme,
		"proto":               item.Proto,
		"bytesSent":           item.BytesSent,
		"bodyBytesSent":       item.BodyBytesSent,
		"status":              item.Status,
		"statusMessage":       statusMessage,
		"sentHeader":          accessLogHeadersToStrings(item.SentHeader),
		"timeISO8601":         item.TimeISO8601,
		"timeLocal":           item.TimeLocal,
		"msec":                item.Msec,
		"timestamp":           item.Timestamp,
		"host":                item.Host,
		"referer":             item.Referer,
		"userAgent":           item.UserAgent,
		"request":             item.Request,
		"contentType":         item.ContentType,
		"cookie":              item.Cookie,
		"args":                item.Args,
		"queryString":         item.QueryString,
		"header":              accessLogHeadersToStrings(item.Header),
		"serverName":          item.ServerName,
		"serverPort":          item.ServerPort,
		"serverProtocol":      item.ServerProtocol,
		"hostname":            item.Hostname,
		"originAddress":       item.OriginAddress,
		"originStatus":        item.OriginStatus,
		"errors":              item.Errors,
		"attrs":               item.Attrs,
		"firewallPolicyId":    item.FirewallPolicyId,
		"firewallRuleGroupId": item.FirewallRuleGroupId,
		"firewallRuleSetId":   item.FirewallRuleSetId,
		"firewallRuleId":      item.FirewallRuleId,
		"firewallActions":     item.FirewallActions,
		"tags":                item.Tags,
	})
}

func handleServerDNSRegenerate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	if _, err := rpcClient.ServerRPC().RegenerateServerDNSName(adminRPCContext(c, rpcClient), &pb.RegenerateServerDNSNameRequest{ServerId: serverId}); err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "重新生成网站CNAME")
	respondOK(c, gin.H{"ok": true})
}

func handleServerNamesAudit(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	var req struct {
		AuditingOK     bool   `json:"auditingOK"`
		AuditingReason string `json:"auditingReason"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.AuditingReason = strings.TrimSpace(req.AuditingReason)
	if !req.AuditingOK && req.AuditingReason == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入审核不通过原因")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	if _, err := rpcClient.ServerRPC().UpdateServerNamesAuditing(adminRPCContext(c, rpcClient), &pb.UpdateServerNamesAuditingRequest{
		ServerId: serverId,
		AuditingResult: &pb.ServerNameAuditingResult{
			IsOk:   req.AuditingOK,
			Reason: req.AuditingReason,
		},
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "审核网站域名")
	respondOK(c, gin.H{"ok": true})
}

func handleServerHeaderOptions(c *gin.Context) {
	headerType := strings.TrimSpace(c.Query("type"))
	if headerType == "" && c.Request.Method == http.MethodPost {
		if body, ok := bindJSONMap(c); ok {
			headerType = strings.TrimSpace(stringValue(body["type"]))
		}
	}
	var headers []string
	if headerType == "request" {
		headers = serverconfigs.AllHTTPCommonRequestHeaders
	} else if headerType == "response" {
		headers = serverconfigs.AllHTTPCommonResponseHeaders
	} else {
		headers = []string{}
	}
	respondOK(c, gin.H{"headers": headers})
}

func handleServerGroupSort(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		GroupIds []int64 `json:"groupIds"`
		Ids      []int64 `json:"ids"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	ids := req.GroupIds
	if len(ids) == 0 {
		ids = req.Ids
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	if _, err := rpcClient.ServerGroupRPC().UpdateServerGroupOrders(adminRPCContext(c, rpcClient), &pb.UpdateServerGroupOrdersRequest{ServerGroupIds: ids}); err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改网站分组排序")
	respondOK(c, gin.H{"ok": true})
}

func handleServerLocationSort(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	var req struct {
		LocationIds []int64 `json:"locationIds"`
		Ids         []int64 `json:"ids"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	ids := req.LocationIds
	if len(ids) == 0 {
		ids = req.Ids
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	webId, webCfg, err := loadWebOwnerConfig(rpcClient, c, webOwnerServer, serverId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var refs = []*serverconfigs.HTTPLocationRef{}
	if raw, ok := webCfg["locationRefs"]; ok {
		if b, err := json.Marshal(raw); err == nil {
			_ = json.Unmarshal(b, &refs)
		}
	}
	refMap := map[int64]*serverconfigs.HTTPLocationRef{}
	for _, ref := range refs {
		refMap[ref.LocationId] = ref
	}
	newRefs := []*serverconfigs.HTTPLocationRef{}
	for _, id := range ids {
		if ref, ok := refMap[id]; ok {
			newRefs = append(newRefs, ref)
		}
	}
	refsJSON, _ := json.Marshal(newRefs)
	if _, err := rpcClient.HTTPWebRPC().UpdateHTTPWebLocations(adminRPCContext(c, rpcClient), &pb.UpdateHTTPWebLocationsRequest{
		HttpWebId: webId, LocationsJSON: refsJSON,
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleServerRewriteSort(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	var req struct {
		RewriteRuleIds []int64 `json:"rewriteRuleIds"`
		Ids            []int64 `json:"ids"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	ids := req.RewriteRuleIds
	if len(ids) == 0 {
		ids = req.Ids
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	webId, webCfg, err := loadWebOwnerConfig(rpcClient, c, webOwnerServer, serverId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var refs = []*serverconfigs.HTTPRewriteRef{}
	if raw, ok := webCfg["rewriteRefs"]; ok {
		if b, err := json.Marshal(raw); err == nil {
			_ = json.Unmarshal(b, &refs)
		}
	}
	refMap := map[int64]*serverconfigs.HTTPRewriteRef{}
	for _, ref := range refs {
		refMap[ref.RewriteRuleId] = ref
	}
	newRefs := []*serverconfigs.HTTPRewriteRef{}
	for _, id := range ids {
		if ref, ok := refMap[id]; ok {
			newRefs = append(newRefs, ref)
		}
	}
	refsJSON, _ := json.Marshal(newRefs)
	if _, err := rpcClient.HTTPWebRPC().UpdateHTTPWebRewriteRules(adminRPCContext(c, rpcClient), &pb.UpdateHTTPWebRewriteRulesRequest{
		HttpWebId: webId, RewriteRulesJSON: refsJSON,
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleServerAccessRandom(c *gin.Context) {
	respondOK(c, gin.H{"random": rands.HexString(32)})
}

// ==================== Certificate Downloads ====================

func handleCertDownload(c *gin.Context) {
	certId, ok := parseInt64Param(c, "certId")
	if !ok {
		return
	}
	kind := strings.TrimSpace(c.Param("kind"))
	if kind != "cert" && kind != "key" && kind != "zip" {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "不支持的下载类型")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.SSLCertRPC().FindEnabledSSLCertConfig(adminRPCContext(c, rpcClient), &pb.FindEnabledSSLCertConfigRequest{SslCertId: certId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if len(resp.SslCertJSON) == 0 {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到证书")
		return
	}
	certConfig := &sslconfigs.SSLCertConfig{}
	if err := json.Unmarshal(resp.SslCertJSON, certConfig); err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "解析证书配置失败")
		return
	}
	suffix := formatInt64(certId)
	inline := c.Query("inline") == "1" || c.Query("inline") == "true"
	switch kind {
	case "cert":
		if inline {
			c.Data(http.StatusOK, "text/plain; charset=utf-8", certConfig.CertData)
			return
		}
		c.Header("Content-Disposition", "attachment; filename=\"cert-"+suffix+".pem\"")
		c.Data(http.StatusOK, "application/x-pem-file", certConfig.CertData)
	case "key":
		if inline {
			c.Data(http.StatusOK, "text/plain; charset=utf-8", certConfig.KeyData)
			return
		}
		c.Header("Content-Disposition", "attachment; filename=\"key-"+suffix+".pem\"")
		c.Data(http.StatusOK, "application/x-pem-file", certConfig.KeyData)
	default:
		var buf bytes.Buffer
		z := zip.NewWriter(&buf)
		if w, err := z.Create("cert.pem"); err == nil {
			_, _ = w.Write(certConfig.CertData)
		}
		if !certConfig.IsCA {
			if w, err := z.Create("key.pem"); err == nil {
				_, _ = w.Write(certConfig.KeyData)
			}
		}
		_ = z.Close()
		c.Header("Content-Disposition", "attachment; filename=\"cert-"+suffix+".zip\"")
		c.Data(http.StatusOK, "application/zip", buf.Bytes())
	}
}

// ==================== OTP QR Code ====================

func respondOTPQRCode(c *gin.Context, secret string, username string, issuer string, filename string) {
	if secret == "" {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "未开启OTP登录")
		return
	}
	if issuer == "" {
		issuer = "GoEdge"
	}
	url := gotp.NewDefaultTOTP(secret).ProvisioningUri(username, issuer)
	data, err := qrcode.Encode(otputils.FixIssuer(url), qrcode.Medium, 256)
	if err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "生成二维码失败")
		return
	}
	if c.Query("download") == "1" || c.Query("download") == "true" {
		c.Header("Content-Disposition", "attachment; filename=\""+filename+"\"")
	}
	c.Data(http.StatusOK, "image/png", data)
}

func handleUserOTPQRCode(c *gin.Context) {
	userId, ok := parseInt64Param(c, "userId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	loginResp, err := rpcClient.LoginRPC().FindEnabledLogin(ctx, &pb.FindEnabledLoginRequest{UserId: userId, Type: "otp"})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if loginResp.Login == nil || !loginResp.Login.IsOn {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "未开启OTP登录")
		return
	}
	loginParams := parseJSONMap(loginResp.Login.ParamsJSON)
	userResp, err := rpcClient.UserRPC().FindEnabledUser(ctx, &pb.FindEnabledUserRequest{UserId: userId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if userResp.User == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到用户")
		return
	}
	uiConfig, _ := configloaders.LoadAdminUIConfig()
	productName := ""
	if uiConfig != nil {
		productName = uiConfig.ProductName
	}
	if productName == "" {
		productName = "GoEdge用户"
	}
	respondOTPQRCode(c, stringValue(loginParams["secret"]), userResp.User.Username, productName, "OTP-USER-"+userResp.User.Username+".png")
}

func handleAdminOTPQRCode(c *gin.Context) {
	adminId, ok := parseInt64Param(c, "adminId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	loginResp, err := rpcClient.LoginRPC().FindEnabledLogin(ctx, &pb.FindEnabledLoginRequest{AdminId: adminId, Type: "otp"})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if loginResp.Login == nil || !loginResp.Login.IsOn {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "未开启OTP登录")
		return
	}
	loginParams := parseJSONMap(loginResp.Login.ParamsJSON)
	adminResp, err := rpcClient.AdminRPC().FindEnabledAdmin(ctx, &pb.FindEnabledAdminRequest{AdminId: adminId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if adminResp.Admin == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到管理员")
		return
	}
	uiConfig, _ := configloaders.LoadAdminUIConfig()
	issuer := ""
	if uiConfig != nil {
		issuer = uiConfig.AdminSystemName
	}
	respondOTPQRCode(c, stringValue(loginParams["secret"]), adminResp.Admin.Username, issuer, "OTP-ADMIN-"+adminResp.Admin.Username+".png")
}

// ==================== API Node Upgrade Check ====================

func handleAPINodeUpgradeCheck(c *gin.Context) {
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	nodeResp, err := rpcClient.APINodeRPC().FindEnabledAPINode(adminRPCContext(c, rpcClient), &pb.FindEnabledAPINodeRequest{ApiNodeId: nodeId})
	if err != nil {
		respondOK(c, gin.H{"isOk": false})
		return
	}
	if nodeResp.ApiNode == nil || len(nodeResp.ApiNode.AccessAddrs) == 0 {
		respondOK(c, gin.H{"isOk": false})
		return
	}
	apiConfig, err := configs.LoadAPIConfig()
	if err != nil {
		respondOK(c, gin.H{"isOk": false})
		return
	}
	newConfig := apiConfig.Clone()
	newConfig.RPCEndpoints = nodeResp.ApiNode.AccessAddrs
	client, err := rpc.NewRPCClient(newConfig, false)
	if err != nil {
		respondOK(c, gin.H{"isOk": false})
		return
	}
	defer func() { _ = client.Close() }()
	versionResp, err := client.APINodeRPC().FindCurrentAPINodeVersion(client.Context(0), &pb.FindCurrentAPINodeVersionRequest{})
	if err != nil {
		respondOK(c, gin.H{"isOk": false})
		return
	}
	respondOK(c, gin.H{"isOk": versionResp.Version == teaconst.Version})
}

// ==================== File Serving ====================

func serveFileById(c *gin.Context, requirePublic bool) {
	fileId, ok := parseInt64Param(c, "fileId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	fileResp, err := rpcClient.FileRPC().FindEnabledFile(ctx, &pb.FindEnabledFileRequest{FileId: fileId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if fileResp.File == nil || (requirePublic && !fileResp.File.IsPublic) {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到文件")
		return
	}
	file := fileResp.File
	chunkIdsResp, err := rpcClient.FileChunkRPC().FindAllFileChunkIds(ctx, &pb.FindAllFileChunkIdsRequest{FileId: file.Id})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if len(file.MimeType) > 0 {
		c.Header("Content-Type", file.MimeType)
	} else if len(file.Filename) > 0 {
		if mimeType := mime.TypeByExtension(filepath.Ext(file.Filename)); mimeType != "" {
			c.Header("Content-Type", mimeType)
		}
	}
	c.Header("Content-Length", formatInt64(file.Size))
	for _, chunkId := range chunkIdsResp.FileChunkIds {
		chunkResp, err := rpcClient.FileChunkRPC().DownloadFileChunk(ctx, &pb.DownloadFileChunkRequest{FileChunkId: chunkId})
		if err != nil {
			return
		}
		if chunkResp.FileChunk == nil {
			continue
		}
		_, _ = c.Writer.Write(chunkResp.FileChunk.Data)
	}
}

func handleFileDownload(c *gin.Context) {
	serveFileById(c, false)
}

func handleUIImage(c *gin.Context) {
	serveFileById(c, true)
}

// ==================== UI / Region Options ====================

func handleUIOptions(kind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		rpcClient, ok := getRPC(c)
		if !ok {
			return
		}
		ctx := adminRPCContext(c, rpcClient)
		switch kind {
		case "countries":
			resp, err := rpcClient.RegionCountryRPC().FindAllRegionCountries(ctx, &pb.FindAllRegionCountriesRequest{})
			if err != nil {
				respondRPCError(c, err)
				return
			}
			items := []gin.H{}
			for _, country := range resp.RegionCountries {
				letter := ""
				if len(country.Pinyin) > 0 && len(country.Pinyin[0]) > 0 {
					letter = strings.ToUpper(country.Pinyin[0][:1])
				}
				codes := country.Codes
				if codes == nil {
					codes = []string{}
				}
				items = append(items, gin.H{"id": country.Id, "name": country.Name, "fullname": strings.TrimSpace(letter + " " + country.Name), "codes": codes})
			}
			respondOK(c, gin.H{"countries": items, "items": items})
		case "provinces":
			resp, err := rpcClient.RegionProvinceRPC().FindAllRegionProvincesWithRegionCountryId(ctx, &pb.FindAllRegionProvincesWithRegionCountryIdRequest{RegionCountryId: 1})
			if err != nil {
				respondRPCError(c, err)
				return
			}
			items := []gin.H{}
			for _, province := range resp.RegionProvinces {
				codes := province.Codes
				if codes == nil {
					codes = []string{}
				}
				items = append(items, gin.H{"id": province.Id, "name": province.DisplayName, "codes": codes})
			}
			respondOK(c, gin.H{"provinces": items, "items": items})
		case "providers":
			resp, err := rpcClient.RegionProviderRPC().FindAllRegionProviders(ctx, &pb.FindAllRegionProvidersRequest{})
			if err != nil {
				respondRPCError(c, err)
				return
			}
			items := []gin.H{}
			for _, provider := range resp.RegionProviders {
				codes := provider.Codes
				if codes == nil {
					codes = []string{}
				}
				items = append(items, gin.H{"id": provider.Id, "name": provider.Name, "codes": codes})
			}
			respondOK(c, gin.H{"providers": items, "items": items})
		case "cities":
			resp, err := rpcClient.RegionCityRPC().FindAllRegionCities(ctx, &pb.FindAllRegionCitiesRequest{IncludeRegionProvince: true})
			if err != nil {
				respondRPCError(c, err)
				return
			}
			items := []gin.H{}
			for _, city := range resp.RegionCities {
				codes := city.Codes
				if codes == nil {
					codes = []string{}
				}
				fullname := city.Name
				if city.RegionProvince != nil && city.RegionProvince.Name != "" && city.RegionProvince.Name != city.Name {
					fullname = city.RegionProvince.Name + " " + city.Name
				}
				items = append(items, gin.H{"id": city.Id, "name": city.Name, "fullname": fullname, "codes": codes})
			}
			respondOK(c, gin.H{"cities": items, "items": items})
		case "event-levels":
			respondOK(c, gin.H{"eventLevels": firewallconfigs.FindAllFirewallEventLevels()})
		}
	}
}
