// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"errors"
	"net"
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/dns/domains/domainutils"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/nodes/nodeutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/messageconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/nodeconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/ddosconfigs"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
)

func clusterSettingsGet(rpcClient *rpc.RPCClient, c *gin.Context, clusterId int64, section string) (gin.H, bool) {
	ctx := adminRPCContext(c, rpcClient)
	switch section {
	case "cache", "waf":
		resp, err := rpcClient.NodeClusterRPC().FindEnabledNodeCluster(ctx, &pb.FindEnabledNodeClusterRequest{NodeClusterId: clusterId})
		if err != nil {
			respondRPCError(c, err)
			return nil, false
		}
		if resp.NodeCluster == nil {
			respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到集群")
			return nil, false
		}
		if section == "cache" {
			return gin.H{"cachePolicyId": resp.NodeCluster.HttpCachePolicyId}, true
		}
		return gin.H{"firewallPolicyId": resp.NodeCluster.HttpFirewallPolicyId}, true
	case "dns":
		dnsResp, err := rpcClient.NodeClusterRPC().FindEnabledNodeClusterDNS(ctx, &pb.FindEnabledNodeClusterDNSRequest{NodeClusterId: clusterId})
		if err != nil {
			respondRPCError(c, err)
			return nil, false
		}
		var domainName = ""
		var domainId int64
		if dnsResp.Domain != nil {
			domainName = dnsResp.Domain.Name
			domainId = dnsResp.Domain.Id
		}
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
		return gin.H{
			"dnsName":             dnsResp.Name,
			"domainId":            domainId,
			"domainName":          domainName,
			"domains":             domains,
			"nodesAutoSync":       dnsResp.NodesAutoSync,
			"serversAutoSync":     dnsResp.ServersAutoSync,
			"cnameRecords":        dnsResp.CnameRecords,
			"ttl":                 dnsResp.Ttl,
			"cnameAsDomain":       dnsResp.CnameAsDomain,
			"includingLnNodes":    dnsResp.IncludingLnNodes,
			"generateServerCNAME": dnsResp.GenerateServerCNAME,
		}, true
	case "dnsRecords":
		clusterResp, err := rpcClient.NodeClusterRPC().FindEnabledNodeCluster(ctx, &pb.FindEnabledNodeClusterRequest{NodeClusterId: clusterId})
		if err != nil {
			respondRPCError(c, err)
			return nil, false
		}
		if clusterResp.NodeCluster == nil {
			respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到集群")
			return nil, false
		}
		dnsResp, err := rpcClient.NodeClusterRPC().FindEnabledNodeClusterDNS(ctx, &pb.FindEnabledNodeClusterDNSRequest{NodeClusterId: clusterId})
		if err != nil {
			respondRPCError(c, err)
			return nil, false
		}
		var domainId int64
		var domainName = ""
		if dnsResp.Domain != nil {
			domainId = dnsResp.Domain.Id
			domainName = dnsResp.Domain.Name
		}
		var providerName = ""
		if dnsResp.Provider != nil {
			providerName = dnsResp.Provider.Name
		}
		notInstalledResp, err := rpcClient.NodeRPC().FindAllEnabledNodesDNSWithNodeClusterId(ctx, &pb.FindAllEnabledNodesDNSWithNodeClusterIdRequest{NodeClusterId: clusterId, IsInstalled: false})
		if err != nil {
			respondRPCError(c, err)
			return nil, false
		}
		installedResp, err := rpcClient.NodeRPC().FindAllEnabledNodesDNSWithNodeClusterId(ctx, &pb.FindAllEnabledNodesDNSWithNodeClusterIdRequest{NodeClusterId: clusterId, IsInstalled: true})
		if err != nil {
			respondRPCError(c, err)
			return nil, false
		}
		installedIds := map[int64]bool{}
		for _, node := range installedResp.Nodes {
			installedIds[node.Id] = true
		}
		allNodes := append(notInstalledResp.Nodes, installedResp.Nodes...)
		records := []gin.H{}
		for _, node := range allNodes {
			isInstalled := installedIds[node.Id]
			routes := node.Routes
			if len(routes) == 0 {
				routes = []*pb.DNSRoute{{Code: dnsResp.DefaultRoute, Name: ""}}
			}
			for _, route := range routes {
				isResolved := false
				if isInstalled && domainId > 0 && len(dnsResp.Name) > 0 && len(node.IpAddr) > 0 {
					recordType := "A"
					if strings.Contains(node.IpAddr, ":") {
						recordType = "AAAA"
					}
					if checkResp, e := rpcClient.DNSDomainRPC().ExistDNSDomainRecord(ctx, &pb.ExistDNSDomainRecordRequest{
						DnsDomainId: domainId,
						Name:        dnsResp.Name,
						Type:        recordType,
						Route:       route.Code,
						Value:       node.IpAddr,
					}); e == nil && checkResp != nil {
						isResolved = checkResp.IsOk
					}
				}
				records = append(records, gin.H{
					"nodeId":      node.Id,
					"nodeName":    node.Name,
					"ipAddr":      node.IpAddr,
					"routeCode":   route.Code,
					"routeName":   route.Name,
					"isResolved":  isResolved,
					"isInstalled": isInstalled,
					"isBackup":    node.IsBackupForCluster || node.IsBackupForGroup,
					"isOffline":   node.IsOffline,
				})
			}
		}
		serversResp, err := rpcClient.ServerRPC().FindAllEnabledServersDNSWithNodeClusterId(ctx, &pb.FindAllEnabledServersDNSWithNodeClusterIdRequest{NodeClusterId: clusterId})
		if err != nil {
			respondRPCError(c, err)
			return nil, false
		}
		servers := []gin.H{}
		for _, server := range serversResp.Servers {
			isResolved := false
			if domainId > 0 && len(dnsResp.Name) > 0 && len(server.DnsName) > 0 && len(domainName) > 0 {
				if checkResp, e := rpcClient.DNSDomainRPC().ExistDNSDomainRecord(ctx, &pb.ExistDNSDomainRecordRequest{
					DnsDomainId: domainId, Name: server.DnsName, Type: "CNAME", Value: dnsResp.Name + "." + domainName,
				}); e == nil && checkResp != nil {
					isResolved = checkResp.IsOk
				}
			}
			servers = append(servers, gin.H{"id": server.Id, "name": server.Name, "dnsName": server.DnsName, "isResolved": isResolved})
		}
		var dnsHasChanges = false
		if chResp, e := rpcClient.NodeClusterRPC().CheckNodeClusterDNSChanges(ctx, &pb.CheckNodeClusterDNSChangesRequest{NodeClusterId: clusterId}); e == nil && chResp != nil {
			dnsHasChanges = chResp.IsChanged
		}
		issues := []gin.H{}
		if iResp, e := rpcClient.DNSRPC().FindAllDNSIssues(ctx, &pb.FindAllDNSIssuesRequest{NodeClusterId: clusterId}); e == nil && iResp != nil {
			for _, issue := range iResp.Issues {
				issues = append(issues, gin.H{"target": issue.Target, "targetId": issue.TargetId, "type": issue.Type, "description": issue.Description, "params": issue.Params, "mustFix": issue.MustFix})
			}
		}
		tasks := []gin.H{}
		if tResp, e := rpcClient.DNSTaskRPC().FindAllDoingDNSTasks(ctx, &pb.FindAllDoingDNSTasksRequest{NodeClusterId: clusterId}); e == nil && tResp != nil {
			for _, task := range tResp.DnsTasks {
				tasks = append(tasks, gin.H{"id": task.Id, "type": task.Type, "isDone": task.IsDone, "isOk": task.IsOk, "error": task.Error, "updatedTime": timeutil.FormatTime("Y-m-d H:i:s", task.UpdatedAt)})
			}
		}
		cnameRecords := dnsResp.CnameRecords
		if cnameRecords == nil {
			cnameRecords = []string{}
		}
		return gin.H{
			"dnsName":       dnsResp.Name,
			"domainId":      domainId,
			"domainName":    domainName,
			"providerName":  providerName,
			"defaultRoute":  dnsResp.DefaultRoute,
			"cnameRecords":  cnameRecords,
			"dnsHasChanges": dnsHasChanges,
			"records":       records,
			"servers":       servers,
			"issues":        issues,
			"tasks":         tasks,
		}, true
	case "health":
		resp, err := rpcClient.NodeClusterRPC().FindNodeClusterHealthCheckConfig(ctx, &pb.FindNodeClusterHealthCheckConfigRequest{NodeClusterId: clusterId})
		if err != nil {
			respondRPCError(c, err)
			return nil, false
		}
		return gin.H{"healthCheck": parseJSONMap(resp.HealthCheckJSON)}, true
	case "globalServerConfig":
		resp, err := rpcClient.NodeClusterRPC().FindNodeClusterGlobalServerConfig(ctx, &pb.FindNodeClusterGlobalServerConfigRequest{NodeClusterId: clusterId})
		if err != nil {
			respondRPCError(c, err)
			return nil, false
		}
		return gin.H{"config": parseJSONMap(resp.GlobalServerConfigJSON)}, true
	case "webp":
		resp, err := rpcClient.NodeClusterRPC().FindEnabledNodeClusterWebPPolicy(ctx, &pb.FindEnabledNodeClusterWebPPolicyRequest{NodeClusterId: clusterId})
		if err != nil {
			respondRPCError(c, err)
			return nil, false
		}
		cfg := parseJSONMap(resp.WebpPolicyJSON)
		if len(cfg) == 0 {
			data, _ := json.Marshal(nodeconfigs.DefaultWebPImagePolicy)
			cfg = parseJSONMap(data)
		}
		return gin.H{"config": cfg}, true
	case "metrics":
		category := strings.TrimSpace(c.Query("category"))
		if category == "" {
			category = "http"
		}
		resp, err := rpcClient.NodeClusterMetricItemRPC().FindAllNodeClusterMetricItems(ctx, &pb.FindAllNodeClusterMetricItemsRequest{NodeClusterId: clusterId, Category: category})
		if err != nil {
			respondRPCError(c, err)
			return nil, false
		}
		items := []gin.H{}
		for _, m := range resp.MetricItems {
			items = append(items, gin.H{
				"id": m.Id, "name": m.Name, "code": m.Code, "category": m.Category,
				"period": m.Period, "periodUnit": m.PeriodUnit, "keys": m.Keys,
				"value": m.Value, "isOn": m.IsOn, "isPublic": m.IsPublic,
			})
		}
		return gin.H{"items": items, "category": category}, true
	case "ddosProtection":
		resp, err := rpcClient.NodeClusterRPC().FindNodeClusterDDoSProtection(ctx, &pb.FindNodeClusterDDoSProtectionRequest{NodeClusterId: clusterId})
		if err != nil {
			respondRPCError(c, err)
			return nil, false
		}
		cfg := parseJSONMap(resp.DdosProtectionJSON)
		if len(cfg) == 0 {
			data, _ := json.Marshal(ddosconfigs.DefaultProtectionConfig())
			cfg = parseJSONMap(data)
		}
		return gin.H{"config": cfg}, true
	case "service":
		resp, err := rpcClient.NodeClusterRPC().FindNodeClusterSystemService(ctx, &pb.FindNodeClusterSystemServiceRequest{NodeClusterId: clusterId, Type: string(nodeconfigs.SystemServiceTypeSystemd)})
		if err != nil {
			respondRPCError(c, err)
			return nil, false
		}
		cfg := parseJSONMap(resp.ParamsJSON)
		if len(cfg) == 0 {
			cfg = map[string]any{"isOn": false}
		}
		return gin.H{"config": cfg}, true
	case "firewallAction":
		resp, err := rpcClient.NodeClusterFirewallActionRPC().FindAllEnabledNodeClusterFirewallActions(ctx, &pb.FindAllEnabledNodeClusterFirewallActionsRequest{NodeClusterId: clusterId})
		if err != nil {
			respondRPCError(c, err)
			return nil, false
		}
		items := []gin.H{}
		for _, a := range resp.NodeClusterFirewallActions {
			items = append(items, gin.H{"id": a.Id, "name": a.Name, "eventLevel": a.EventLevel, "type": a.Type, "params": parseJSONMap(a.ParamsJSON)})
		}
		return gin.H{"items": items}, true
	}
	respondError(c, http.StatusNotFound, errorCodeNotFound, "未知的集群设置项: "+section)
	return nil, false
}

func handleClusterSettingsGet(c *gin.Context) {
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	section := strings.TrimSpace(c.Param("section"))
	data, ok := clusterSettingsGet(rpcClient, c, clusterId, section)
	if !ok {
		return
	}
	data["section"] = section
	respondOK(c, data)
}

func handleClusterSettingsUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	section := strings.TrimSpace(c.Param("section"))
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	var err error
	switch section {
	case "cache":
		_, err = rpcClient.NodeClusterRPC().UpdateNodeClusterHTTPCachePolicyId(ctx, &pb.UpdateNodeClusterHTTPCachePolicyIdRequest{NodeClusterId: clusterId, HttpCachePolicyId: int64Number(body["cachePolicyId"])})
	case "waf":
		_, err = rpcClient.NodeClusterRPC().UpdateNodeClusterHTTPFirewallPolicyId(ctx, &pb.UpdateNodeClusterHTTPFirewallPolicyIdRequest{NodeClusterId: clusterId, HttpFirewallPolicyId: int64Number(body["firewallPolicyId"])})
	case "dns":
		dnsName := strings.TrimSpace(stringValue(body["dnsName"]))
		if dnsName != "" {
			if !domainutils.ValidateDomainFormat(dnsName) {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入正确的DNS子域名")
				err = errInvalidDNSName
				break
			}
			if checkResp, e := rpcClient.NodeClusterRPC().CheckNodeClusterDNSName(ctx, &pb.CheckNodeClusterDNSNameRequest{NodeClusterId: clusterId, DnsName: dnsName}); e == nil && checkResp != nil && checkResp.IsUsed {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此DNS子域名已经被使用，请换一个再试")
				err = errInvalidDNSName
				break
			}
		}
		_, err = rpcClient.NodeClusterRPC().UpdateNodeClusterDNS(ctx, &pb.UpdateNodeClusterDNSRequest{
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
	case "health":
		val := body["healthCheck"]
		if val == nil {
			val = body
		}
		_, err = rpcClient.NodeClusterRPC().UpdateNodeClusterHealthCheck(ctx, &pb.UpdateNodeClusterHealthCheckRequest{NodeClusterId: clusterId, HealthCheckJSON: jsonBytes(val, nil)})
	case "globalServerConfig":
		val := body["config"]
		if val == nil {
			val = body
		}
		_, err = rpcClient.NodeClusterRPC().UpdateNodeClusterGlobalServerConfig(ctx, &pb.UpdateNodeClusterGlobalServerConfigRequest{NodeClusterId: clusterId, GlobalServerConfigJSON: jsonBytes(val, nil)})
	case "webp":
		val := body["config"]
		if val == nil {
			val = body
		}
		_, err = rpcClient.NodeClusterRPC().UpdateNodeClusterWebPPolicy(ctx, &pb.UpdateNodeClusterWebPPolicyRequest{NodeClusterId: clusterId, WebPPolicyJSON: jsonBytes(val, nil)})
	case "ddosProtection":
		val := body["config"]
		if val == nil {
			val = body
		}
		_, err = rpcClient.NodeClusterRPC().UpdateNodeClusterDDoSProtection(ctx, &pb.UpdateNodeClusterDDoSProtectionRequest{NodeClusterId: clusterId, DdosProtectionJSON: jsonBytes(val, nil)})
	case "service":
		val := body["config"]
		if val == nil {
			val = body
		}
		_, err = rpcClient.NodeClusterRPC().UpdateNodeClusterSystemService(ctx, &pb.UpdateNodeClusterSystemServiceRequest{NodeClusterId: clusterId, Type: string(nodeconfigs.SystemServiceTypeSystemd), ParamsJSON: jsonBytes(val, nil)})
	default:
		respondError(c, http.StatusNotFound, errorCodeNotFound, "未知的集群设置项: "+section)
		return
	}
	if err != nil {
		if err == errInvalidDNSName {
			return
		}
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改集群设置("+strconv.FormatInt(clusterId, 10)+"/"+section+")")
	respondOK(c, gin.H{"ok": true})
}

var errInvalidDNSName = errors.New("invalid dns name")

func handleClusterMetricToggle(enable bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		clusterId, ok := parseInt64Param(c, "clusterId")
		if !ok {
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
		ctx := adminRPCContext(c, rpcClient)
		var err error
		if enable {
			_, err = rpcClient.NodeClusterMetricItemRPC().EnableNodeClusterMetricItem(ctx, &pb.EnableNodeClusterMetricItemRequest{NodeClusterId: clusterId, MetricItemId: itemId})
		} else {
			_, err = rpcClient.NodeClusterMetricItemRPC().DisableNodeClusterMetricItem(ctx, &pb.DisableNodeClusterMetricItemRequest{NodeClusterId: clusterId, MetricItemId: itemId})
		}
		if err != nil {
			respondRPCError(c, err)
			return
		}
		respondOK(c, gin.H{"ok": true})
	}
}

func handleClusterFirewallActionSave(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	var req struct {
		Id         int64  `json:"id"`
		Name       string `json:"name"`
		EventLevel string `json:"eventLevel"`
		Type       string `json:"type"`
		Params     any    `json:"params"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入动作名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	paramsJSON := jsonBytes(req.Params, map[string]any{})
	if req.Id > 0 {
		_, err := rpcClient.NodeClusterFirewallActionRPC().UpdateNodeClusterFirewallAction(ctx, &pb.UpdateNodeClusterFirewallActionRequest{
			NodeClusterFirewallActionId: req.Id, Name: strings.TrimSpace(req.Name), EventLevel: req.EventLevel, Type: req.Type, ParamsJSON: paramsJSON,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		respondOK(c, gin.H{"id": req.Id})
		return
	}
	resp, err := rpcClient.NodeClusterFirewallActionRPC().CreateNodeClusterFirewallAction(ctx, &pb.CreateNodeClusterFirewallActionRequest{
		NodeClusterId: clusterId, Name: strings.TrimSpace(req.Name), EventLevel: req.EventLevel, Type: req.Type, ParamsJSON: paramsJSON,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": resp.NodeClusterFirewallActionId})
}

func handleClusterFirewallActionDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	actionId, ok := parseInt64Param(c, "actionId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.NodeClusterFirewallActionRPC().DeleteNodeClusterFirewallAction(adminRPCContext(c, rpcClient), &pb.DeleteNodeClusterFirewallActionRequest{NodeClusterFirewallActionId: actionId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleClusterDDoSStatus(c *gin.Context) {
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
	ctx := rpcClient.Context(currentAdminID(c))
	results, err := nodeutils.SendMessageToCluster(ctx, clusterId, messageconfigs.MessageCodeCheckLocalFirewall, &messageconfigs.CheckLocalFirewallMessage{Name: "nftables"}, 10, false)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, result := range results {
		item := gin.H{
			"nodeId": result.NodeId, "nodeName": result.NodeName, "isOk": result.IsOK, "message": result.Message, "isPrior": false,
		}
		if nodeResp, e := rpcClient.NodeRPC().FindNodeDDoSProtection(adminRPCContext(c, rpcClient), &pb.FindNodeDDoSProtectionRequest{NodeId: result.NodeId}); e == nil && nodeResp != nil && len(nodeResp.DdosProtectionJSON) > 0 {
			cfg := parseJSONMap(nodeResp.DdosProtectionJSON)
			if tcp, ok := cfg["tcp"].(map[string]any); ok {
				item["isPrior"] = boolValue(tcp["isPrior"])
			}
		}
		items = append(items, item)
	}
	respondOK(c, gin.H{"isAllOk": func() bool {
		for _, item := range items {
			if ok, _ := item["isOk"].(bool); !ok {
				return false
			}
		}
		return true
	}(), "results": items})
}

func handleClusterServiceStatus(c *gin.Context) {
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
	ctx := rpcClient.Context(currentAdminID(c))
	results, err := nodeutils.SendMessageToCluster(ctx, clusterId, messageconfigs.MessageCodeCheckSystemdService, &messageconfigs.CheckSystemdServiceMessage{}, 10, false)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	isAllOk := true
	for _, result := range results {
		if !result.IsOK {
			isAllOk = false
			break
		}
	}
	respondOK(c, gin.H{"isAllOk": isAllOk, "results": results})
}

func handleClusterHealthRun(c *gin.Context) {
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
	resp, err := rpcClient.NodeClusterRPC().ExecuteNodeClusterHealthCheck(adminRPCContext(c, rpcClient), &pb.ExecuteNodeClusterHealthCheckRequest{NodeClusterId: clusterId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	results := []gin.H{}
	for _, result := range resp.Results {
		var nodeId int64
		var nodeName = ""
		if result.Node != nil {
			nodeId = result.Node.Id
			nodeName = result.Node.Name
		}
		results = append(results, gin.H{
			"nodeId": nodeId,
			"nodeName": nodeName,
			"nodeAddr": result.NodeAddr,
			"isOk": result.IsOk,
			"error": result.Error,
			"costMs": result.CostMs,
		})
	}
	respondOK(c, gin.H{"count": len(resp.Results), "results": results})
}

func handleClusterHealthCheckDomain(c *gin.Context) {
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	var host = strings.TrimSpace(stringValue(body["host"]))
	if host == "" || strings.Contains(host, "{") {
		respondOK(c, gin.H{"isOk": true})
		return
	}
	if h, _, err := net.SplitHostPort(host); err == nil && h != "" {
		host = h
	}
	if net.ParseIP(host) != nil {
		respondOK(c, gin.H{"isOk": true})
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.ServerRPC().CheckServerNameDuplicationInNodeCluster(adminRPCContext(c, rpcClient), &pb.CheckServerNameDuplicationInNodeClusterRequest{
		NodeClusterId:   clusterId,
		ServerNames:     []string{strings.ToLower(host)},
		SupportWildcard: true,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"isOk": len(resp.DuplicatedServerNames) > 0})
}

// ==================== Node Settings ====================

func handleNodeSettingsGet(c *gin.Context) {
	clusterId, ok := parseInt64Param(c, "clusterId")
	if !ok {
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
	section := strings.TrimSpace(c.Param("section"))
	switch section {
	case "cache":
		resp, err := rpcClient.NodeRPC().FindEnabledNode(ctx, &pb.FindEnabledNodeRequest{NodeId: nodeId})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		if resp.Node == nil {
			respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到节点")
			return
		}
		var disk = map[string]any{"count": 0, "unit": "gb"}
		var mem = map[string]any{"count": 0, "unit": "gb"}
		if resp.Node.MaxCacheDiskCapacity != nil {
			disk = map[string]any{"count": resp.Node.MaxCacheDiskCapacity.Count, "unit": resp.Node.MaxCacheDiskCapacity.Unit}
		}
		if resp.Node.MaxCacheMemoryCapacity != nil {
			mem = map[string]any{"count": resp.Node.MaxCacheMemoryCapacity.Count, "unit": resp.Node.MaxCacheMemoryCapacity.Unit}
		}
		respondOK(c, gin.H{"section": section, "maxCacheDiskCapacity": disk, "maxCacheMemoryCapacity": mem, "cacheDiskDir": resp.Node.CacheDiskDir, "cacheDiskSubDirs": parseJSONList(resp.Node.CacheDiskSubDirsJSON)})
	case "dns":
		resp, err := rpcClient.NodeRPC().FindEnabledNodeDNS(ctx, &pb.FindEnabledNodeDNSRequest{NodeId: nodeId, NodeClusterId: clusterId})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		var info = gin.H{"nodeId": nodeId, "ipAddr": "", "dnsDomainId": 0, "dnsDomainName": "", "routes": []gin.H{}, "routesAll": []gin.H{}}
		if resp.Node != nil {
			routes := []gin.H{}
			for _, r := range resp.Node.Routes {
				routes = append(routes, gin.H{"code": r.Code, "name": r.Name})
			}
			info["ipAddr"] = resp.Node.IpAddr
			info["nodeIPAddressId"] = resp.Node.NodeIPAddressId
			info["dnsDomainId"] = resp.Node.DnsDomainId
			info["dnsDomainName"] = resp.Node.DnsDomainName
			info["routes"] = routes
			if resp.Node.DnsDomainId > 0 {
				if routesResp, err := rpcClient.DNSDomainRPC().FindAllDNSDomainRoutes(ctx, &pb.FindAllDNSDomainRoutesRequest{DnsDomainId: resp.Node.DnsDomainId}); err == nil && routesResp != nil {
					allRoutes := []gin.H{}
					for _, r := range routesResp.Routes {
						allRoutes = append(allRoutes, gin.H{"code": r.Code, "name": r.Name})
					}
					info["routesAll"] = allRoutes
				}
			}
		}
		respondOK(c, info)
	case "ddosProtection":
		resp, err := rpcClient.NodeRPC().FindNodeDDoSProtection(ctx, &pb.FindNodeDDoSProtectionRequest{NodeId: nodeId})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		cfg := parseJSONMap(resp.DdosProtectionJSON)
		if len(cfg) == 0 {
			data, _ := json.Marshal(ddosconfigs.DefaultProtectionConfig())
			cfg = parseJSONMap(data)
		}
		respondOK(c, gin.H{"section": section, "config": cfg})
	case "system":
		nodeResp, err := rpcClient.NodeRPC().FindEnabledNode(ctx, &pb.FindEnabledNodeRequest{NodeId: nodeId})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		if nodeResp.Node == nil {
			respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到节点")
			return
		}
		resolverResp, _ := rpcClient.NodeRPC().FindNodeDNSResolver(ctx, &pb.FindNodeDNSResolverRequest{NodeId: nodeId})
		apiResp, _ := rpcClient.NodeRPC().FindNodeAPIConfig(ctx, &pb.FindNodeAPIConfigRequest{NodeId: nodeId})
		respondOK(c, gin.H{
			"section":      section,
			"maxCPU":       nodeResp.Node.MaxCPU,
			"bypassMobile": nodeResp.Node.BypassMobile,
			"dnsResolver":  parseJSONMap(resolverResp.GetDnsResolverJSON()),
			"apiNodeAddrs": parseJSONList(apiResp.GetApiNodeAddrsJSON()),
		})
	default:
		respondError(c, http.StatusNotFound, errorCodeNotFound, "未知的节点设置项: "+section)
	}
}

func parseJSONList(data []byte) []any {
	var list = []any{}
	if len(data) > 0 {
		_ = json.Unmarshal(data, &list)
	}
	return list
}

func handleNodeSettingsUpdate(c *gin.Context) {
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
	_ = clusterId
	section := strings.TrimSpace(c.Param("section"))
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	var err error
	switch section {
	case "cache":
		disk := &pb.SizeCapacity{Unit: "gb"}
		if m, ok := body["maxCacheDiskCapacity"].(map[string]any); ok {
			disk.Count = int64Number(m["count"])
			disk.Unit = stringValue(m["unit"])
			if disk.Unit == "" {
				disk.Unit = "gb"
			}
		}
		mem := &pb.SizeCapacity{Unit: "gb"}
		if m, ok := body["maxCacheMemoryCapacity"].(map[string]any); ok {
			mem.Count = int64Number(m["count"])
			mem.Unit = stringValue(m["unit"])
			if mem.Unit == "" {
				mem.Unit = "gb"
			}
		}
		_, err = rpcClient.NodeRPC().UpdateNodeCache(ctx, &pb.UpdateNodeCacheRequest{
			NodeId:                 nodeId,
			MaxCacheDiskCapacity:   disk,
			MaxCacheMemoryCapacity: mem,
			CacheDiskDir:           strings.TrimSpace(stringValue(body["cacheDiskDir"])),
			CacheDiskSubDirsJSON:   jsonBytes(body["cacheDiskSubDirs"], []any{}),
		})
	case "dns":
		_, err = rpcClient.NodeRPC().UpdateNodeDNS(ctx, &pb.UpdateNodeDNSRequest{
			NodeId:          nodeId,
			IpAddr:          strings.TrimSpace(stringValue(body["ipAddr"])),
			NodeIPAddressId: int64Number(body["nodeIPAddressId"]),
			DnsDomainId:     int64Number(body["dnsDomainId"]),
			Routes:          stringSlice(body["routes"]),
		})
	case "ddosProtection":
		val := body["config"]
		if val == nil {
			val = body
		}
		_, err = rpcClient.NodeRPC().UpdateNodeDDoSProtection(ctx, &pb.UpdateNodeDDoSProtectionRequest{NodeId: nodeId, DdosProtectionJSON: jsonBytes(val, nil)})
	case "system":
		_, err = rpcClient.NodeRPC().UpdateNodeSystem(ctx, &pb.UpdateNodeSystemRequest{NodeId: nodeId, MaxCPU: int32(int64Number(body["maxCPU"]))})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		_, err = rpcClient.NodeRPC().UpdateNodeBypassMobile(ctx, &pb.UpdateNodeBypassMobile{NodeId: nodeId, BypassMobile: int32(int64Number(body["bypassMobile"]))})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		if _, ok := body["dnsResolver"]; ok {
			_, err = rpcClient.NodeRPC().UpdateNodeDNSResolver(ctx, &pb.UpdateNodeDNSResolverRequest{NodeId: nodeId, DnsResolverJSON: jsonBytes(body["dnsResolver"], nil)})
			if err != nil {
				respondRPCError(c, err)
				return
			}
		}
		if _, ok := body["apiNodeAddrs"]; ok {
			_, err = rpcClient.NodeRPC().UpdateNodeAPIConfig(ctx, &pb.UpdateNodeAPIConfigRequest{NodeId: nodeId, ApiNodeAddrsJSON: jsonBytes(body["apiNodeAddrs"], nil)})
		}
	default:
		respondError(c, http.StatusNotFound, errorCodeNotFound, "未知的节点设置项: "+section)
		return
	}
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改节点设置("+strconv.FormatInt(nodeId, 10)+"/"+section+")")
	respondOK(c, gin.H{"ok": true})
}

func handleNodeIPUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	addressId, ok := parseInt64Param(c, "addressId")
	if !ok {
		return
	}
	var req struct {
		Ip             string  `json:"ip"`
		Name           string  `json:"name"`
		Description    string  `json:"description"`
		CanAccess      bool    `json:"canAccess"`
		IsOn           bool    `json:"isOn"`
		IsUp           bool    `json:"isUp"`
		NodeClusterIds []int64 `json:"nodeClusterIds"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Ip) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 IP 地址")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.NodeIPAddressRPC().UpdateNodeIPAddress(adminRPCContext(c, rpcClient), &pb.UpdateNodeIPAddressRequest{
		NodeIPAddressId: addressId, Ip: strings.TrimSpace(req.Ip), Name: strings.TrimSpace(req.Name),
		CanAccess: req.CanAccess, IsOn: req.IsOn, IsUp: req.IsUp, ClusterIds: req.NodeClusterIds,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== Regions / Grants / Tasks ====================

func handleRegionNodesList(c *gin.Context) {
	regionId, ok := parseInt64Param(c, "regionId")
	if !ok {
		regionId = parseInt64Query(c, "regionId")
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	page, size, offset := parsePagination(c, 50)
	ctx := adminRPCContext(c, rpcClient)
	countResp, err := rpcClient.NodeRPC().CountAllNodeRegionInfo(ctx, &pb.CountAllNodeRegionInfoRequest{NodeRegionId: regionId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	if countResp.Count > 0 {
		resp, err := rpcClient.NodeRPC().ListNodeRegionInfo(ctx, &pb.ListNodeRegionInfoRequest{NodeRegionId: regionId, Offset: offset, Size: size})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, n := range resp.InfoList {
			clusterId := int64(0)
			clusterName := ""
			if n.NodeCluster != nil {
				clusterId = n.NodeCluster.Id
				clusterName = n.NodeCluster.Name
			}
			regionName := ""
			if n.NodeRegion != nil {
				regionName = n.NodeRegion.Name
			}
			items = append(items, gin.H{"id": n.Id, "name": n.Name, "clusterId": clusterId, "clusterName": clusterName, "regionId": n.NodeRegion.GetId(), "regionName": regionName})
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleNodeRegionUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	nodeId, ok := parseInt64Param(c, "nodeId")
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
	_, err := rpcClient.NodeRPC().UpdateNodeRegionInfo(adminRPCContext(c, rpcClient), &pb.UpdateNodeRegionInfoRequest{NodeId: nodeId, NodeRegionId: int64Number(body["regionId"])})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleGrantDetail(c *gin.Context) {
	grantId, ok := parseInt64Param(c, "grantId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.NodeGrantRPC().FindEnabledNodeGrant(ctx, &pb.FindEnabledNodeGrantRequest{NodeGrantId: grantId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.NodeGrant == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到 SSH 认证")
		return
	}
	g := resp.NodeGrant
	clusters := []gin.H{}
	if cResp, err := rpcClient.NodeClusterRPC().FindAllEnabledNodeClustersWithNodeGrantId(ctx, &pb.FindAllEnabledNodeClustersWithNodeGrantIdRequest{NodeGrantId: grantId}); err == nil && cResp != nil {
		for _, cluster := range cResp.NodeClusters {
			clusters = append(clusters, gin.H{"id": cluster.Id, "name": cluster.Name})
		}
	}
	nodes := []gin.H{}
	if nResp, err := rpcClient.NodeRPC().FindAllEnabledNodesWithNodeGrantId(ctx, &pb.FindAllEnabledNodesWithNodeGrantIdRequest{NodeGrantId: grantId}); err == nil && nResp != nil {
		for _, node := range nResp.Nodes {
			if node.NodeCluster == nil {
				continue
			}
			nodes = append(nodes, gin.H{"id": node.Id, "name": node.Name, "isOn": node.IsOn, "clusterId": node.NodeCluster.Id, "clusterName": node.NodeCluster.Name})
		}
	}
	var mask = func(s string) string {
		if len(s) > 0 {
			return strings.Repeat("*", len(s))
		}
		return ""
	}
	respondOK(c, gin.H{
		"id": g.Id, "name": g.Name, "method": g.Method, "username": g.Username,
		"password": mask(g.Password), "privateKey": mask(g.PrivateKey), "passphrase": mask(g.Passphrase),
		"description": g.Description, "su": g.Su, "clusters": clusters, "nodes": nodes,
	})
}

func handleGrantTest(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	grantId, ok := parseInt64Param(c, "grantId")
	if !ok {
		return
	}
	var req struct {
		Host string `json:"host"`
		Port int32  `json:"port"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Host) == "" || req.Port <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入有效的主机地址与端口")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeGrantRPC().TestNodeGrant(adminRPCContext(c, rpcClient), &pb.TestNodeGrantRequest{NodeGrantId: grantId, Host: strings.TrimSpace(req.Host), Port: req.Port})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"isOk": resp.IsOk, "error": resp.Error})
}

func handleNodeTaskDetail(c *gin.Context) {
	taskId, ok := parseInt64Param(c, "taskId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeTaskRPC().FindNodeClusterTasks(adminRPCContext(c, rpcClient), &pb.FindNodeClusterTasksRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	for _, cluster := range resp.ClusterTasks {
		for _, task := range cluster.NodeTasks {
			if task.Id == taskId {
				nodeName := ""
				if task.Node != nil {
					nodeName = task.Node.Name
				}
				respondOK(c, gin.H{
					"id": task.Id, "type": task.Type, "isOk": task.IsOk, "isDone": task.IsDone,
					"error": task.Error, "clusterId": cluster.ClusterId, "clusterName": cluster.ClusterName, "nodeName": nodeName,
				})
				return
			}
		}
	}
	respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到任务")
}
