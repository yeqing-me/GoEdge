// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/configutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/nodeconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
	"github.com/iwind/TeaGo/maps"
	"github.com/iwind/TeaGo/types"
	"google.golang.org/grpc/status"
)

func handleClustersList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var keyword = strings.TrimSpace(c.Query("keyword"))
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.NodeClusterRPC().CountAllEnabledNodeClusters(ctx, &pb.CountAllEnabledNodeClustersRequest{
		Keyword: keyword,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.NodeClusterRPC().ListEnabledNodeClusters(ctx, &pb.ListEnabledNodeClustersRequest{
			Keyword: keyword,
			Offset:  offset,
			Size:    size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, cluster := range listResp.NodeClusters {
			var countAllNodes int64
			var countActiveNodes int64
			var countUpgradeNodes int64
			if r, err := rpcClient.NodeRPC().CountAllEnabledNodesMatch(ctx, &pb.CountAllEnabledNodesMatchRequest{NodeClusterId: cluster.Id}); err == nil && r != nil {
				countAllNodes = r.Count
			}
			if r, err := rpcClient.NodeRPC().CountAllEnabledNodesMatch(ctx, &pb.CountAllEnabledNodesMatchRequest{
				NodeClusterId: cluster.Id,
				ActiveState:   types.Int32(configutils.BoolStateYes),
			}); err == nil && r != nil {
				countActiveNodes = r.Count
			}
			if r, err := rpcClient.NodeRPC().CountAllUpgradeNodesWithNodeClusterId(ctx, &pb.CountAllUpgradeNodesWithNodeClusterIdRequest{NodeClusterId: cluster.Id}); err == nil && r != nil {
				countUpgradeNodes = r.Count
			}

			var dnsDomainName = ""
			if cluster.DnsDomainId > 0 {
				if dnsInfo, err := rpcClient.NodeClusterRPC().FindEnabledNodeClusterDNS(ctx, &pb.FindEnabledNodeClusterDNSRequest{NodeClusterId: cluster.Id}); err == nil && dnsInfo != nil && dnsInfo.Domain != nil {
					dnsDomainName = dnsInfo.Domain.Name
				}
			}
			var countServers int64
			if r, err := rpcClient.ServerRPC().CountAllEnabledServersMatch(ctx, &pb.CountAllEnabledServersMatchRequest{NodeClusterId: cluster.Id}); err == nil && r != nil {
				countServers = r.Count
			}
			var timeZone = cluster.TimeZone
			if timeZone == "" {
				timeZone = nodeconfigs.DefaultTimeZoneLocation
			}

			items = append(items, gin.H{
				"id":                cluster.Id,
				"name":              cluster.Name,
				"installDir":        cluster.InstallDir,
				"timeZone":          timeZone,
				"dnsName":           cluster.DnsName,
				"dnsDomainId":       cluster.DnsDomainId,
				"dnsDomainName":     dnsDomainName,
				"countAllNodes":     countAllNodes,
				"countActiveNodes":  countActiveNodes,
				"countUpgradeNodes": countUpgradeNodes,
				"countServers":      countServers,
				"isPinned":          cluster.IsPinned,
				"uniqueId":          cluster.UniqueId,
			})
		}
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleClusterCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Name                 string `json:"name"`
		GrantId              int64  `json:"grantId"`
		InstallDir           string `json:"installDir"`
		CachePolicyId        int64  `json:"cachePolicyId"`
		HttpFirewallPolicyId int64  `json:"httpFirewallPolicyId"`
		DnsDomainId          int64  `json:"dnsDomainId"`
		DnsName              string `json:"dnsName"`
		DnsTTL               int32  `json:"dnsTTL"`
		AutoInstallNftables  *bool  `json:"autoInstallNftables"`
		AutoSystemTuning     *bool  `json:"autoSystemTuning"`
		AutoTrimDisks        *bool  `json:"autoTrimDisks"`
		AutoEnableBBR        *bool  `json:"autoEnableBBR"`
		MaxConcurrentReads   int32  `json:"maxConcurrentReads"`
		MaxConcurrentWrites  int32  `json:"maxConcurrentWrites"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	if len(req.Name) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入集群名称")
		return
	}

	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var autoNftables = true
	if req.AutoInstallNftables != nil {
		autoNftables = *req.AutoInstallNftables
	}
	var autoSystemTuning = true
	if req.AutoSystemTuning != nil {
		autoSystemTuning = *req.AutoSystemTuning
	}
	var autoTrimDisks = false
	if req.AutoTrimDisks != nil {
		autoTrimDisks = *req.AutoTrimDisks
	}
	var autoBBR = true
	if req.AutoEnableBBR != nil {
		autoBBR = *req.AutoEnableBBR
	}
	resp, err := rpcClient.NodeClusterRPC().CreateNodeCluster(adminRPCContext(c, rpcClient), &pb.CreateNodeClusterRequest{
		Name:                 req.Name,
		NodeGrantId:          req.GrantId,
		InstallDir:           strings.TrimSpace(req.InstallDir),
		HttpCachePolicyId:    req.CachePolicyId,
		HttpFirewallPolicyId: req.HttpFirewallPolicyId,
		DnsDomainId:          req.DnsDomainId,
		DnsName:              strings.ToLower(strings.TrimSpace(req.DnsName)),
		DnsTTL:               req.DnsTTL,
		AutoInstallNftables:  autoNftables,
		AutoSystemTuning:     autoSystemTuning,
		AutoTrimDisks:        autoTrimDisks,
		AutoEnableBBR:        autoBBR,
		MaxConcurrentReads:   req.MaxConcurrentReads,
		MaxConcurrentWrites:  req.MaxConcurrentWrites,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建节点集群 "+req.Name)
	respondOK(c, gin.H{"id": resp.NodeClusterId})
}

func handleClusterDetail(c *gin.Context) {
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)

	resp, err := rpcClient.NodeClusterRPC().FindEnabledNodeCluster(ctx, &pb.FindEnabledNodeClusterRequest{
		NodeClusterId: clusterId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.NodeCluster == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到集群")
		return
	}
	var cluster = resp.NodeCluster

	var clockConfig = nodeconfigs.DefaultClockConfig()
	if len(cluster.ClockJSON) > 0 {
		_ = json.Unmarshal(cluster.ClockJSON, clockConfig)
	}
	var sshParams = nodeconfigs.DefaultSSHParams()
	if len(cluster.SshParamsJSON) > 0 {
		_ = json.Unmarshal(cluster.SshParamsJSON, sshParams)
	}
	var timeZone = cluster.TimeZone
	if len(timeZone) == 0 {
		timeZone = nodeconfigs.DefaultTimeZoneLocation
	}

	var countNodes, countActiveNodes, countServers int64
	if r, err := rpcClient.NodeRPC().CountAllEnabledNodesMatch(ctx, &pb.CountAllEnabledNodesMatchRequest{NodeClusterId: clusterId}); err == nil && r != nil {
		countNodes = r.Count
	}
	if r, err := rpcClient.NodeRPC().CountAllEnabledNodesMatch(ctx, &pb.CountAllEnabledNodesMatchRequest{
		NodeClusterId: clusterId,
		ActiveState:   types.Int32(configutils.BoolStateYes),
	}); err == nil && r != nil {
		countActiveNodes = r.Count
	}
	if r, err := rpcClient.ServerRPC().CountAllEnabledServersMatch(ctx, &pb.CountAllEnabledServersMatchRequest{NodeClusterId: clusterId}); err == nil && r != nil {
		countServers = r.Count
	}

	var dnsDomainName = ""
	if cluster.DnsDomainId > 0 {
		if d, err := rpcClient.DNSDomainRPC().FindBasicDNSDomain(ctx, &pb.FindBasicDNSDomainRequest{DnsDomainId: cluster.DnsDomainId}); err == nil && d != nil && d.DnsDomain != nil {
			dnsDomainName = d.DnsDomain.Name
		}
	}

	respondOK(c, gin.H{
		"id":                   cluster.Id,
		"name":                 cluster.Name,
		"uniqueId":             cluster.UniqueId,
		"secret":               cluster.Secret,
		"installDir":           cluster.InstallDir,
		"grantId":              cluster.NodeGrantId,
		"timeZone":             timeZone,
		"nodeMaxThreads":       cluster.NodeMaxThreads,
		"autoOpenPorts":        cluster.AutoOpenPorts,
		"autoRemoteStart":      cluster.AutoRemoteStart,
		"autoInstallNftables":  cluster.AutoInstallNftables,
		"autoEnableBBR":        cluster.AutoEnableBBR,
		"autoSystemTuning":     cluster.AutoSystemTuning,
		"autoTrimDisks":        cluster.AutoTrimDisks,
		"maxConcurrentReads":   cluster.MaxConcurrentReads,
		"maxConcurrentWrites":  cluster.MaxConcurrentWrites,
		"clock":                clockConfig,
		"sshParams":            sshParams,
		"httpCachePolicyId":    cluster.HttpCachePolicyId,
		"httpFirewallPolicyId": cluster.HttpFirewallPolicyId,
		"dnsDomainId":          cluster.DnsDomainId,
		"dnsDomainName":        dnsDomainName,
		"dnsName":              cluster.DnsName,
		"countNodes":           countNodes,
		"countActiveNodes":     countActiveNodes,
		"countServers":         countServers,
	})
}

func handleClusterUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	var req struct {
		Name                string `json:"name"`
		GrantId             int64  `json:"grantId"`
		SshPort             int    `json:"sshPort"`
		InstallDir          string `json:"installDir"`
		TimeZone            string `json:"timeZone"`
		NodeMaxThreads      *int32 `json:"nodeMaxThreads"`
		AutoOpenPorts       bool   `json:"autoOpenPorts"`
		ClockAutoSync       bool   `json:"clockAutoSync"`
		ClockServer         string `json:"clockServer"`
		AutoRemoteStart     bool   `json:"autoRemoteStart"`
		AutoInstallNftables bool   `json:"autoInstallNftables"`
		AutoEnableBBR       bool   `json:"autoEnableBBR"`
		AutoSystemTuning    bool   `json:"autoSystemTuning"`
		AutoTrimDisks       bool   `json:"autoTrimDisks"`
		MaxConcurrentReads  *int32 `json:"maxConcurrentReads"`
		MaxConcurrentWrites *int32 `json:"maxConcurrentWrites"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	if len(req.Name) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入集群名称")
		return
	}

	var sshParams = nodeconfigs.DefaultSSHParams()
	if req.SshPort > 0 {
		sshParams.Port = req.SshPort
	}
	sshParamsJSON, _ := json.Marshal(sshParams)

	var clockConfig = nodeconfigs.DefaultClockConfig()
	clockConfig.AutoSync = req.ClockAutoSync
	clockConfig.Server = strings.TrimSpace(req.ClockServer)
	clockConfigJSON, _ := json.Marshal(clockConfig)

	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	existingResp, err := rpcClient.NodeClusterRPC().FindEnabledNodeCluster(ctx, &pb.FindEnabledNodeClusterRequest{NodeClusterId: clusterId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if existingResp.NodeCluster == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到集群")
		return
	}
	var existing = existingResp.NodeCluster
	var nodeMaxThreads = existing.NodeMaxThreads
	if req.NodeMaxThreads != nil {
		nodeMaxThreads = *req.NodeMaxThreads
	}
	var maxConcurrentReads = existing.MaxConcurrentReads
	if req.MaxConcurrentReads != nil {
		maxConcurrentReads = *req.MaxConcurrentReads
	}
	var maxConcurrentWrites = existing.MaxConcurrentWrites
	if req.MaxConcurrentWrites != nil {
		maxConcurrentWrites = *req.MaxConcurrentWrites
	}
	_, err = rpcClient.NodeClusterRPC().UpdateNodeCluster(ctx, &pb.UpdateNodeClusterRequest{
		NodeClusterId:       clusterId,
		Name:                req.Name,
		NodeGrantId:         req.GrantId,
		InstallDir:          strings.TrimSpace(req.InstallDir),
		TimeZone:            strings.TrimSpace(req.TimeZone),
		NodeMaxThreads:      nodeMaxThreads,
		AutoOpenPorts:       req.AutoOpenPorts,
		ClockJSON:           clockConfigJSON,
		AutoRemoteStart:     req.AutoRemoteStart,
		AutoInstallNftables: req.AutoInstallNftables,
		AutoEnableBBR:       req.AutoEnableBBR,
		AutoSystemTuning:    req.AutoSystemTuning,
		AutoTrimDisks:       req.AutoTrimDisks,
		SshParamsJSON:       sshParamsJSON,
		MaxConcurrentReads:  maxConcurrentReads,
		MaxConcurrentWrites: maxConcurrentWrites,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改集群基础设置 #"+strconv.FormatInt(clusterId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleClusterDelete(c *gin.Context) {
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
	ctx := adminRPCContext(c, rpcClient)
	if countResp, err := rpcClient.ServerRPC().CountAllEnabledServersMatch(ctx, &pb.CountAllEnabledServersMatchRequest{NodeClusterId: clusterId}); err == nil && countResp != nil && countResp.Count > 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此集群下还有网站，请先删除或迁移网站后再删除集群")
		return
	}
	_, err := rpcClient.NodeClusterRPC().DeleteNodeCluster(ctx, &pb.DeleteNodeClusterRequest{
		NodeClusterId: clusterId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "删除节点集群 #"+strconv.FormatInt(clusterId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleClusterNodesList(c *gin.Context) {
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var keyword = strings.TrimSpace(c.Query("keyword"))
	var groupId = parseInt64Query(c, "groupId")
	var regionId = parseInt64Query(c, "regionId")
	var activeState = parseInt32Query(c, "activeState")
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.NodeRPC().CountAllEnabledNodesMatch(ctx, &pb.CountAllEnabledNodesMatchRequest{
		NodeClusterId: clusterId,
		NodeGroupId:   groupId,
		NodeRegionId:  regionId,
		Keyword:       keyword,
		ActiveState:   activeState,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.NodeRPC().ListEnabledNodesMatch(ctx, &pb.ListEnabledNodesMatchRequest{
			NodeClusterId: clusterId,
			NodeGroupId:   groupId,
			NodeRegionId:  regionId,
			Keyword:       keyword,
			ActiveState:   activeState,
			Offset:        offset,
			Size:          size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, node := range listResp.Nodes {
			var statusObj = &nodeconfigs.NodeStatus{}
			if len(node.StatusJSON) > 0 {
				_ = json.Unmarshal(node.StatusJSON, statusObj)
			}
			var ipList = []gin.H{}
			for _, addr := range node.IpAddresses {
				ipList = append(ipList, gin.H{
					"id":        addr.Id,
					"ip":        addr.Ip,
					"name":      addr.Name,
					"canAccess": addr.CanAccess,
					"isOn":      addr.IsOn,
					"isUp":      addr.IsUp,
				})
			}
			var groupName = ""
			if node.NodeGroup != nil {
				groupName = node.NodeGroup.Name
			}
			var regionName = ""
			if node.NodeRegion != nil {
				regionName = node.NodeRegion.Name
			}
			items = append(items, gin.H{
				"id":          node.Id,
				"name":        node.Name,
				"isOn":        node.IsOn,
				"isUp":        node.IsUp,
				"isInstalled": node.IsInstalled,
				"isActive":    statusObj.IsActive,
				"cpuUsage":    statusObj.CPUUsage,
				"memUsage":    statusObj.MemoryUsage,
				"load1m":      statusObj.Load1m,
				"version":     statusObj.BuildVersion,
				"ipAddresses": ipList,
				"groupName":   groupName,
				"regionName":  regionName,
				"uniqueId":    node.UniqueId,
			})
		}
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleClusterNodeCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	var req struct {
		Name                    string   `json:"name"`
		IpAddresses             []string `json:"ipAddresses"`
		SshHost                 string   `json:"sshHost"`
		SshPort                 int      `json:"sshPort"`
		GrantId                 int64    `json:"grantId"`
		GroupId                 int64    `json:"groupId"`
		RegionId                int64    `json:"regionId"`
		DnsRoutes               []string `json:"dnsRoutes"`
		SecondaryClusterIds     []int64  `json:"secondaryClusterIds"`
		Level                   int32    `json:"level"`
		LnAddrs                 []string `json:"lnAddrs"`
		EnableIPLists           bool     `json:"enableIPLists"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	req.SshHost = strings.TrimSpace(req.SshHost)
	if len(req.Name) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入节点名称")
		return
	}
	if len(req.SshHost) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入SSH主机地址")
		return
	}
	if req.SshPort <= 0 || req.SshPort >= 65535 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入有效的SSH端口 (1-65534)")
		return
	}
	if req.GrantId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择SSH登录认证")
		return
	}

	var cleanIPs = []string{}
	for _, rawIP := range req.IpAddresses {
		var ip = strings.TrimSpace(rawIP)
		if len(ip) > 0 {
			cleanIPs = append(cleanIPs, ip)
		}
	}
	if len(cleanIPs) == 0 {
		cleanIPs = append(cleanIPs, req.SshHost)
	}

	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)

	loginParams := maps.Map{
		"grantId": req.GrantId,
		"host":    req.SshHost,
		"port":    req.SshPort,
	}
	loginParamsJSON, _ := json.Marshal(loginParams)

	createResp, err := rpcClient.NodeRPC().CreateNode(ctx, &pb.CreateNodeRequest{
		Name:          req.Name,
		NodeClusterId: clusterId,
		NodeGroupId:   req.GroupId,
		NodeRegionId:  req.RegionId,
		DnsRoutes:     req.DnsRoutes,
		NodeLogin: &pb.NodeLogin{
			Id:     0,
			Name:   "SSH",
			Type:   "ssh",
			Params: loginParamsJSON,
		},
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var nodeId = createResp.NodeId
	if len(req.SecondaryClusterIds) > 0 || req.Level > 0 || len(req.LnAddrs) > 0 || req.EnableIPLists {
		_, _ = rpcClient.NodeRPC().UpdateNode(ctx, &pb.UpdateNodeRequest{
			NodeId:                  nodeId,
			Name:                    req.Name,
			NodeClusterId:           clusterId,
			SecondaryNodeClusterIds: req.SecondaryClusterIds,
			IsOn:                    true,
			NodeGroupId:             req.GroupId,
			NodeRegionId:            req.RegionId,
			Level:                   req.Level,
			LnAddrs:                 req.LnAddrs,
			EnableIPLists:           req.EnableIPLists,
		})
	}

	for _, ip := range cleanIPs {
		_, _ = rpcClient.NodeIPAddressRPC().CreateNodeIPAddress(ctx, &pb.CreateNodeIPAddressRequest{
			NodeId:    nodeId,
			Role:      nodeconfigs.NodeRoleNode,
			Ip:        ip,
			CanAccess: true,
			IsUp:      true,
		})
	}

	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建边缘节点 "+req.Name)
	respondOK(c, gin.H{"nodeId": nodeId})
}

func handleClusterNodeInspect(c *gin.Context) {
	var req struct {
		NodeId int64 `json:"nodeId"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.NodeId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择要检查的节点")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeRPC().InspectNode(adminRPCContext(c, rpcClient), &pb.InspectNodeRequest{
		NodeId: req.NodeId,
	})
	if err != nil {
		var msg = err.Error()
		if st, ok := status.FromError(err); ok && len(st.Message()) > 0 {
			msg = st.Message()
		}
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, msg)
		return
	}
	respondOK(c, buildAPIInspectNodeInfo(resp))
}

func buildAPIInspectNodeInfo(resp *pb.InspectNodeResponse) gin.H {
	var cpu = strings.TrimSpace(resp.CpuModel)
	if len(cpu) == 0 {
		cpu = "-"
	}
	if resp.CpuCores > 0 {
		cpu += " * " + strconv.Itoa(int(resp.CpuCores))
	}

	var memory = formatBytesShort(resp.MemoryTotal)
	if resp.SwapTotal > 0 {
		memory += " (" + formatBytesShort(resp.SwapTotal) + " swap)"
	}

	var diskTexts = []string{}
	for index, disk := range resp.Disks {
		var text = formatBytesShort(disk.Total) + "(可用 " + formatBytesShort(disk.Available)
		if index > 0 {
			if disk.Mounted && len(disk.MountPoint) > 0 {
				text += " " + disk.MountPoint
			} else {
				text += " 未挂载"
			}
		}
		text += ")"
		diskTexts = append(diskTexts, text)
	}
	var disks = strings.Join(diskTexts, " + ")
	if len(disks) == 0 {
		disks = "-"
	}

	var osText = strings.TrimSpace(resp.OsName)
	if len(osText) == 0 {
		osText = "未知"
	}
	if v := strings.TrimSpace(resp.OsVersion); len(v) > 0 {
		osText += " " + v
	}
	if codename := strings.TrimSpace(resp.OsCodename); len(codename) > 0 {
		osText += "(" + codename + ")"
	}
	if kernel := strings.TrimSpace(resp.KernelVersion); len(kernel) > 0 {
		osText += " (" + kernel + ")"
	}

	var latency = "-"
	if resp.LatencyMs >= 0 {
		if resp.LatencyMs == 0 {
			latency = "<1ms"
		} else {
			latency = strconv.Itoa(int(resp.LatencyMs)) + "ms"
		}
	}
	var ipv4 = "不支持"
	if resp.SupportIPv4 {
		ipv4 = "支持"
	}
	var ipv6 = "不支持"
	if resp.SupportIPv6 {
		ipv6 = "支持"
	}
	var network = latency + "  IPv4: " + ipv4 + "  IPv6: " + ipv6

	var timeText = strings.TrimSpace(resp.Time)
	if len(timeText) == 0 {
		timeText = "-"
	} else if tz := strings.TrimSpace(resp.Timezone); len(tz) > 0 {
		timeText += " " + tz
	}
	var timeStatus = ""
	var timeStatusRed = false
	if resp.TimeOffsetSeconds > 1 || resp.TimeOffsetSeconds < -1 {
		var abs = resp.TimeOffsetSeconds
		if abs < 0 {
			abs = -abs
		}
		timeStatus = "偏差 " + strconv.FormatInt(abs, 10) + "s"
		timeStatusRed = true
	} else if resp.TimeSyncKnown && !resp.TimeSynced {
		timeStatus = "未同步"
	}

	var tcpCongestion = strings.TrimSpace(resp.TcpCongestionControl)
	if len(tcpCongestion) == 0 {
		tcpCongestion = "-"
	}

	return gin.H{
		"cpu":           cpu,
		"memory":        memory,
		"disks":         disks,
		"os":            osText,
		"isDebian":      resp.IsDebian,
		"network":       network,
		"tcpCongestion": tcpCongestion,
		"time":          timeText,
		"timeStatus":    timeStatus,
		"timeStatusRed": timeStatusRed,
	}
}

func formatBytesShort(bytes uint64) string {
	const (
		KB = 1024
		MB = 1024 * KB
		GB = 1024 * MB
		TB = 1024 * GB
	)
	switch {
	case bytes >= TB:
		return strconv.FormatFloat(float64(bytes)/float64(TB), 'f', 1, 64) + "T"
	case bytes >= GB:
		return strconv.FormatFloat(float64(bytes)/float64(GB), 'f', 1, 64) + "G"
	case bytes >= MB:
		return strconv.FormatFloat(float64(bytes)/float64(MB), 'f', 1, 64) + "M"
	case bytes >= KB:
		return strconv.FormatFloat(float64(bytes)/float64(KB), 'f', 1, 64) + "K"
	default:
		return strconv.FormatUint(bytes, 10) + "B"
	}
}

func handleClusterNodeDetail(c *gin.Context) {
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)

	resp, err := rpcClient.NodeRPC().FindEnabledNode(ctx, &pb.FindEnabledNodeRequest{NodeId: nodeId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.Node == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到节点")
		return
	}
	var node = resp.Node

	var statusObj = &nodeconfigs.NodeStatus{}
	if len(node.StatusJSON) > 0 {
		_ = json.Unmarshal(node.StatusJSON, statusObj)
	}

	var sshHost = ""
	var sshPort = 22
	var grantId int64 = 0
	var loginId int64 = 0
	if node.NodeLogin != nil {
		loginId = node.NodeLogin.Id
		var m = maps.Map{}
		_ = json.Unmarshal(node.NodeLogin.Params, &m)
		sshHost = m.GetString("host")
		if p := m.GetInt("port"); p > 0 {
			sshPort = p
		}
		grantId = m.GetInt64("grantId")
	}

	var ipList = []gin.H{}
	if addrsResp, err := rpcClient.NodeIPAddressRPC().FindAllEnabledNodeIPAddressesWithNodeId(ctx, &pb.FindAllEnabledNodeIPAddressesWithNodeIdRequest{
		NodeId: nodeId,
		Role:   nodeconfigs.NodeRoleNode,
	}); err == nil && addrsResp != nil {
		for _, addr := range addrsResp.NodeIPAddresses {
			clusters := []gin.H{}
			for _, c := range addr.NodeClusters {
				clusters = append(clusters, gin.H{"id": c.Id, "name": c.Name})
			}
			ipList = append(ipList, gin.H{
				"id":          addr.Id,
				"ip":          addr.Ip,
				"name":        addr.Name,
				"description": addr.Description,
				"backupIP":    addr.BackupIP,
				"canAccess":   addr.CanAccess,
				"isOn":        addr.IsOn,
				"isUp":        addr.IsUp,
				"isHealthy":   addr.IsHealthy,
				"clusters":    clusters,
			})
		}
	}

	var apiEndpoints = []string{}
	if apiNodesResp, err := rpcClient.APINodeRPC().FindAllEnabledAPINodes(ctx, &pb.FindAllEnabledAPINodesRequest{}); err == nil && apiNodesResp != nil {
		for _, apiNode := range apiNodesResp.ApiNodes {
			if apiNode.IsOn {
				apiEndpoints = append(apiEndpoints, apiNode.AccessAddrs...)
			}
		}
	}

	var installStatus = gin.H{}
	if node.InstallStatus != nil {
		installStatus = gin.H{
			"isRunning":  node.InstallStatus.IsRunning,
			"isFinished": node.InstallStatus.IsFinished,
			"isOk":       node.InstallStatus.IsOk,
			"error":      node.InstallStatus.Error,
			"errorCode":  node.InstallStatus.ErrorCode,
		}
	}

	var clusterId int64
	var clusterName string
	if node.NodeCluster != nil {
		clusterId = node.NodeCluster.Id
		clusterName = node.NodeCluster.Name
	}
	var groupId int64
	var groupName string
	if node.NodeGroup != nil {
		groupId = node.NodeGroup.Id
		groupName = node.NodeGroup.Name
	}
	var regionId int64
	var regionName string
	if node.NodeRegion != nil {
		regionId = node.NodeRegion.Id
		regionName = node.NodeRegion.Name
	}

	secondaryClusters := []gin.H{}
	for _, sc := range node.SecondaryNodeClusters {
		secondaryClusters = append(secondaryClusters, gin.H{"id": sc.Id, "name": sc.Name})
	}
	dnsRoutes := []gin.H{}
	for _, route := range node.DnsRoutes {
		dnsRoutes = append(dnsRoutes, gin.H{"code": route.Code, "name": route.Name})
	}
	resolverResp, _ := rpcClient.NodeRPC().FindNodeDNSResolver(ctx, &pb.FindNodeDNSResolverRequest{NodeId: nodeId})
	apiConfigResp, _ := rpcClient.NodeRPC().FindNodeAPIConfig(ctx, &pb.FindNodeAPIConfigRequest{NodeId: nodeId})
	var maxCacheDisk, maxCacheMemory any
	if node.MaxCacheDiskCapacity != nil {
		maxCacheDisk = gin.H{"count": node.MaxCacheDiskCapacity.Count, "unit": node.MaxCacheDiskCapacity.Unit}
	}
	if node.MaxCacheMemoryCapacity != nil {
		maxCacheMemory = gin.H{"count": node.MaxCacheMemoryCapacity.Count, "unit": node.MaxCacheMemoryCapacity.Unit}
	}
	respondOK(c, gin.H{
		"id":            node.Id,
		"name":          node.Name,
		"uniqueId":      node.UniqueId,
		"secret":        node.Secret,
		"isOn":          node.IsOn,
		"isUp":          node.IsUp,
		"isInstalled":   node.IsInstalled,
		"clusterId":     clusterId,
		"clusterName":   clusterName,
		"groupId":       groupId,
		"groupName":     groupName,
		"regionId":      regionId,
		"regionName":    regionName,
		"level":         node.Level,
		"lnAddrs":       node.LnAddrs,
		"enableIPLists": node.EnableIPLists,
		"dnsRoutes":     dnsRoutes,
		"secondaryClusters": secondaryClusters,
		"maxCPU":        node.MaxCPU,
		"cacheDiskDir":  node.CacheDiskDir,
		"maxCacheDiskCapacity":   maxCacheDisk,
		"maxCacheMemoryCapacity": maxCacheMemory,
		"dnsResolver":   parseJSONMap(resolverResp.GetDnsResolverJSON()),
		"apiNodeAddrs":  parseJSONList(apiConfigResp.GetApiNodeAddrsJSON()),
		"status":        statusObj,
		"installStatus": installStatus,
		"ssh": gin.H{
			"loginId": loginId,
			"host":    sshHost,
			"port":    sshPort,
			"grantId": grantId,
		},
		"ipAddresses":  ipList,
		"apiEndpoints": apiEndpoints,
	})
}

func handleClusterNodeUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	var req struct {
		Name                    string   `json:"name"`
		GroupId                 int64    `json:"groupId"`
		RegionId                int64    `json:"regionId"`
		IsOn                    bool     `json:"isOn"`
		SecondaryNodeClusterIds []int64  `json:"secondaryNodeClusterIds"`
		Level                   int32    `json:"level"`
		LnAddrs                 []string `json:"lnAddrs"`
		EnableIPLists           bool     `json:"enableIPLists"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	if len(req.Name) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入节点名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.NodeRPC().UpdateNode(adminRPCContext(c, rpcClient), &pb.UpdateNodeRequest{
		NodeId:                  nodeId,
		NodeClusterId:           clusterId,
		SecondaryNodeClusterIds: req.SecondaryNodeClusterIds,
		Name:                    req.Name,
		NodeGroupId:             req.GroupId,
		NodeRegionId:            req.RegionId,
		IsOn:                    req.IsOn,
		Level:                   req.Level,
		LnAddrs:                 req.LnAddrs,
		EnableIPLists:           req.EnableIPLists,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改边缘节点 #"+strconv.FormatInt(nodeId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleClusterNodeUpdateSSH(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	var req struct {
		LoginId int64  `json:"loginId"`
		Host    string `json:"host"`
		Port    int    `json:"port"`
		GrantId int64  `json:"grantId"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Host = strings.TrimSpace(req.Host)
	if len(req.Host) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入SSH主机地址")
		return
	}
	if req.Port <= 0 || req.Port >= 65535 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入有效的SSH端口")
		return
	}
	if req.GrantId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择SSH登录认证")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	paramsJSON, _ := json.Marshal(maps.Map{
		"grantId": req.GrantId,
		"host":    req.Host,
		"port":    req.Port,
	})
	_, err := rpcClient.NodeRPC().UpdateNodeLogin(adminRPCContext(c, rpcClient), &pb.UpdateNodeLoginRequest{
		NodeId: nodeId,
		NodeLogin: &pb.NodeLogin{
			Id:     req.LoginId,
			Name:   "SSH",
			Type:   "ssh",
			Params: paramsJSON,
		},
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改节点SSH设置 #"+strconv.FormatInt(nodeId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleClusterNodeInstall(c *gin.Context) {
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
	_, err := rpcClient.NodeRPC().InstallNode(adminRPCContext(c, rpcClient), &pb.InstallNodeRequest{NodeId: nodeId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "远程安装边缘节点 #"+strconv.FormatInt(nodeId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleClusterNodeInstallStatus(c *gin.Context) {
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeRPC().FindNodeInstallStatus(adminRPCContext(c, rpcClient), &pb.FindNodeInstallStatusRequest{
		NodeId: nodeId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.InstallStatus == nil {
		respondOK(c, gin.H{"isRunning": false, "isFinished": false, "isOk": false, "error": ""})
		return
	}
	respondOK(c, gin.H{
		"isRunning":  resp.InstallStatus.IsRunning,
		"isFinished": resp.InstallStatus.IsFinished,
		"isOk":       resp.InstallStatus.IsOk,
		"error":      resp.InstallStatus.Error,
		"errorCode":  resp.InstallStatus.ErrorCode,
	})
}

func handleClusterNodeAction(action string) gin.HandlerFunc {
	return func(c *gin.Context) {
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
		var ctx = adminRPCContext(c, rpcClient)
		var err error
		switch action {
		case "start":
			_, err = rpcClient.NodeRPC().StartNode(ctx, &pb.StartNodeRequest{NodeId: nodeId})
		case "stop":
			_, err = rpcClient.NodeRPC().StopNode(ctx, &pb.StopNodeRequest{NodeId: nodeId})
		case "upgrade":
			_, err = rpcClient.NodeRPC().UpgradeNode(ctx, &pb.UpgradeNodeRequest{NodeId: nodeId})
		case "delete":
			clusterId, clusterOk := parseInt64Param(c, "clusterId")
			if !clusterOk {
				return
			}
			_, err = rpcClient.NodeRPC().DeleteNodeFromNodeCluster(ctx, &pb.DeleteNodeFromNodeClusterRequest{NodeId: nodeId, NodeClusterId: clusterId})
		}
		if err != nil {
			respondRPCError(c, err)
			return
		}
		createAuditLog(c, rpcClient, oplogs.LevelInfo, "节点操作("+action+") #"+strconv.FormatInt(nodeId, 10))
		respondOK(c, gin.H{"ok": true})
	}
}

func handleClusterNodeAddIP(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	var req struct {
		Ip             string  `json:"ip"`
		Name           string  `json:"name"`
		CanAccess      bool    `json:"canAccess"`
		Description    string  `json:"description"`
		BackupIP       string  `json:"backupIP"`
		IsUp           *bool   `json:"isUp"`
		IsOn           *bool   `json:"isOn"`
		NodeClusterIds []int64 `json:"nodeClusterIds"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Ip = strings.TrimSpace(req.Ip)
	if len(req.Ip) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入IP地址")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var isUp = true
	if req.IsUp != nil {
		isUp = *req.IsUp
	}
	resp, err := rpcClient.NodeIPAddressRPC().CreateNodeIPAddress(adminRPCContext(c, rpcClient), &pb.CreateNodeIPAddressRequest{
		NodeId:         nodeId,
		Role:           nodeconfigs.NodeRoleNode,
		Ip:             req.Ip,
		Name:           strings.TrimSpace(req.Name),
		CanAccess:      req.CanAccess,
		IsUp:           isUp,
		NodeClusterIds: req.NodeClusterIds,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": resp.NodeIPAddressId})
}

func handleClusterNodeDeleteIP(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	addressId, ok := parseInt64Param(c, "addressId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.NodeIPAddressRPC().DisableNodeIPAddress(adminRPCContext(c, rpcClient), &pb.DisableNodeIPAddressRequest{
		NodeIPAddressId: addressId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleClusterGroupsList(c *gin.Context) {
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
	var items = []gin.H{}
	ctx := adminRPCContext(c, rpcClient)
	for _, g := range resp.NodeGroups {
		var countNodes int64
		if r, e := rpcClient.NodeRPC().CountAllEnabledNodesMatch(ctx, &pb.CountAllEnabledNodesMatchRequest{NodeClusterId: clusterId, NodeGroupId: g.Id}); e == nil && r != nil {
			countNodes = r.Count
		}
		items = append(items, gin.H{
			"id":         g.Id,
			"name":       g.Name,
			"countNodes": countNodes,
		})
	}
	respondOK(c, gin.H{"items": items})
}

func handleClusterGroupCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	var req struct {
		Name string `json:"name"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.Name)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入分组名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeGroupRPC().CreateNodeGroup(adminRPCContext(c, rpcClient), &pb.CreateNodeGroupRequest{
		NodeClusterId: clusterId,
		Name:          strings.TrimSpace(req.Name),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": resp.NodeGroupId})
}

func handleClusterGroupDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	groupId, ok := parseInt64Param(c, "groupId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	if countResp, err := rpcClient.NodeRPC().CountAllEnabledNodesMatch(ctx, &pb.CountAllEnabledNodesMatchRequest{NodeGroupId: groupId}); err == nil && countResp != nil && countResp.Count > 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此分组下还有节点，不能删除")
		return
	}
	_, err := rpcClient.NodeGroupRPC().DeleteNodeGroup(ctx, &pb.DeleteNodeGroupRequest{
		NodeGroupId: groupId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}
