// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/nodes/nodeutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/messageconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/dao"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/firewallconfigs"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
)

// ==================== Cache Policy Detail / Update ====================

func handleCachePolicyDetail(c *gin.Context) {
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.HTTPCachePolicyRPC().FindEnabledHTTPCachePolicyConfig(ctx, &pb.FindEnabledHTTPCachePolicyConfigRequest{HttpCachePolicyId: policyId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	cfg := parseJSONMap(resp.HttpCachePolicyJSON)
	if len(cfg) == 0 {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到缓存策略")
		return
	}
	clusters := []gin.H{}
	if cResp, err := rpcClient.NodeClusterRPC().FindAllEnabledNodeClustersWithHTTPCachePolicyId(ctx, &pb.FindAllEnabledNodeClustersWithHTTPCachePolicyIdRequest{HttpCachePolicyId: policyId}); err == nil && cResp != nil {
		for _, cluster := range cResp.NodeClusters {
			clusters = append(clusters, gin.H{"id": cluster.Id, "name": cluster.Name})
		}
	}
	respondOK(c, gin.H{"id": policyId, "config": cfg, "clusters": clusters})
}

func handleCachePolicyUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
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
	existingResp, err := rpcClient.HTTPCachePolicyRPC().FindEnabledHTTPCachePolicyConfig(ctx, &pb.FindEnabledHTTPCachePolicyConfigRequest{HttpCachePolicyId: policyId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	cfg := parseJSONMap(existingResp.HttpCachePolicyJSON)
	for k, v := range body {
		cfg[k] = v
	}
	name := strings.TrimSpace(stringValue(cfg["name"]))
	if name == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入缓存策略名称")
		return
	}
	var policyType = stringValue(cfg["type"])
	if policyType == "" {
		policyType = "file"
	}
	_, err = rpcClient.HTTPCachePolicyRPC().UpdateHTTPCachePolicy(ctx, &pb.UpdateHTTPCachePolicyRequest{
		HttpCachePolicyId:    policyId,
		IsOn:                 boolValue(cfg["isOn"]),
		Name:                 name,
		Description:          stringValue(cfg["description"]),
		CapacityJSON:         jsonBytes(cfg["capacity"], nil),
		MaxSizeJSON:          jsonBytes(cfg["maxSize"], nil),
		Type:                 policyType,
		OptionsJSON:          jsonBytes(cfg["options"], map[string]any{}),
		SyncCompressionCache: boolValue(cfg["syncCompressionCache"]),
		FetchTimeoutJSON:     jsonBytes(cfg["fetchTimeout"], nil),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if refs, ok := cfg["cacheRefs"]; ok {
		if _, err = rpcClient.HTTPCachePolicyRPC().UpdateHTTPCachePolicyRefs(ctx, &pb.UpdateHTTPCachePolicyRefsRequest{
			HttpCachePolicyId: policyId,
			RefsJSON:          jsonBytes(refs, []any{}),
		}); err != nil {
			respondRPCError(c, err)
			return
		}
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改缓存策略 "+name)
	respondOK(c, gin.H{"ok": true})
}

func sendCachePolicyMessage(c *gin.Context, policyId int64, clusterId int64, code string, buildMessage func(policyJSON []byte) any, timeoutSeconds int32) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.HTTPCachePolicyRPC().FindEnabledHTTPCachePolicyConfig(ctx, &pb.FindEnabledHTTPCachePolicyConfigRequest{HttpCachePolicyId: policyId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if len(resp.HttpCachePolicyJSON) == 0 {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到要操作的缓存策略")
		return
	}
	results, err := nodeutils.SendMessageToCluster(rpcClient.Context(currentAdminID(c)), clusterId, code, buildMessage(resp.HttpCachePolicyJSON), timeoutSeconds, false)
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

func handleCachePolicyTestWrite(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	clusterId := int64Number(body["clusterId"])
	if clusterId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择集群")
		return
	}
	key := strings.TrimSpace(stringValue(body["key"]))
	if key == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 Key")
		return
	}
	sendCachePolicyMessage(c, policyId, clusterId, messageconfigs.MessageCodeWriteCache, func(policyJSON []byte) any {
		return &messageconfigs.WriteCacheMessage{
			CachePolicyJSON: policyJSON,
			Key:             key,
			Value:           []byte(stringValue(body["value"])),
			LifeSeconds:     3600,
		}
	}, 10)
}

func handleCachePolicyTestRead(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	clusterId := int64Number(body["clusterId"])
	if clusterId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择集群")
		return
	}
	key := strings.TrimSpace(stringValue(body["key"]))
	if key == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 Key")
		return
	}
	sendCachePolicyMessage(c, policyId, clusterId, messageconfigs.MessageCodeReadCache, func(policyJSON []byte) any {
		return &messageconfigs.ReadCacheMessage{CachePolicyJSON: policyJSON, Key: key}
	}, 10)
}

func handleCachePolicyStat(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	clusterId := int64Number(body["clusterId"])
	if clusterId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择集群")
		return
	}
	sendCachePolicyMessage(c, policyId, clusterId, messageconfigs.MessageCodeStatCache, func(policyJSON []byte) any {
		return &messageconfigs.StatCacheMessage{CachePolicyJSON: policyJSON}
	}, 10)
}

func handleCachePolicyClean(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	clusterId := int64Number(body["clusterId"])
	if clusterId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择集群")
		return
	}
	sendCachePolicyMessage(c, policyId, clusterId, messageconfigs.MessageCodeCleanCache, func(policyJSON []byte) any {
		return &messageconfigs.CleanCacheMessage{CachePolicyJSON: policyJSON}
	}, 60)
}

func uniqueNonEmptyStrings(items []string) []string {
	result := make([]string, 0, len(items))
	seen := map[string]bool{}
	for _, item := range items {
		item = strings.TrimSpace(item)
		if item == "" || seen[item] {
			continue
		}
		seen[item] = true
		result = append(result, item)
	}
	return result
}

func handleCachePolicyTask(c *gin.Context, taskType string) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	keys := uniqueNonEmptyStrings(stringSlice(body["keys"]))
	if len(keys) == 0 {
		if taskType == "fetch" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入要预热的 URL 列表")
		} else {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入要刷新的 URL 列表")
		}
		return
	}
	keyType := "key"
	if taskType == "purge" && stringValue(body["keyType"]) == "prefix" {
		keyType = "prefix"
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	if resp, err := rpcClient.HTTPCacheTaskKeyRPC().ValidateHTTPCacheTaskKeys(ctx, &pb.ValidateHTTPCacheTaskKeysRequest{Keys: keys}); err == nil && resp != nil && len(resp.FailKeys) > 0 {
		failKeys := []gin.H{}
		for _, key := range resp.FailKeys {
			failKeys = append(failKeys, gin.H{"key": key.Key, "reason": key.ReasonCode})
		}
		respondOK(c, gin.H{"submitted": false, "failKeys": failKeys})
		return
	}
	resp, err := rpcClient.HTTPCacheTaskRPC().CreateHTTPCacheTask(ctx, &pb.CreateHTTPCacheTaskRequest{
		Type:    taskType,
		KeyType: keyType,
		Keys:    keys,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "缓存策略任务 #"+strconv.FormatInt(policyId, 10)+" ("+taskType+")")
	respondOK(c, gin.H{"submitted": true, "taskId": resp.HttpCacheTaskId})
}

func handleCachePolicyPurge(c *gin.Context) {
	handleCachePolicyTask(c, "purge")
}

func handleCachePolicyFetch(c *gin.Context) {
	handleCachePolicyTask(c, "fetch")
}

func handleCacheTaskDetail(c *gin.Context) {
	taskId, ok := parseInt64Param(c, "taskId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.HTTPCacheTaskRPC().FindEnabledHTTPCacheTask(adminRPCContext(c, rpcClient), &pb.FindEnabledHTTPCacheTaskRequest{HttpCacheTaskId: taskId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	task := resp.HttpCacheTask
	if task == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到缓存任务")
		return
	}
	keys := []gin.H{}
	for _, key := range task.HttpCacheTaskKeys {
		errors := map[string]string{}
		if len(key.ErrorsJSON) > 0 {
			_ = json.Unmarshal(key.ErrorsJSON, &errors)
		}
		clusterId := key.NodeClusterId
		clusterName := ""
		if key.NodeCluster != nil {
			clusterId = key.NodeCluster.Id
			clusterName = key.NodeCluster.Name
		}
		keys = append(keys, gin.H{
			"id": key.Id, "key": key.Key, "isDone": key.IsDone, "isDoing": key.IsDoing, "errors": errors,
			"clusterId": clusterId, "clusterName": clusterName,
		})
	}
	respondOK(c, gin.H{
		"id": task.Id, "type": task.Type, "keyType": task.KeyType, "description": task.Description,
		"isDone": task.IsDone, "isOk": task.IsOk, "createdTime": timeutil.FormatTime("Y-m-d H:i:s", task.CreatedAt),
		"doneTime": timeutil.FormatTime("Y-m-d H:i:s", task.DoneAt), "keys": keys,
	})
}

func handleCacheTaskReset(c *gin.Context) {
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
	_, err := rpcClient.HTTPCacheTaskRPC().ResetHTTPCacheTask(adminRPCContext(c, rpcClient), &pb.ResetHTTPCacheTaskRequest{HttpCacheTaskId: taskId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== WAF Policy Detail / Update / Groups ====================

func getFirewallPolicyConfigMap(rpcClient *rpc.RPCClient, c *gin.Context, policyId int64) (map[string]any, error) {
	resp, err := rpcClient.HTTPFirewallPolicyRPC().FindEnabledHTTPFirewallPolicyConfig(adminRPCContext(c, rpcClient), &pb.FindEnabledHTTPFirewallPolicyConfigRequest{HttpFirewallPolicyId: policyId})
	if err != nil {
		return nil, err
	}
	return parseJSONMap(resp.HttpFirewallPolicyJSON), nil
}

func updateFirewallPolicyGroups(rpcClient *rpc.RPCClient, c *gin.Context, policyId int64, configMap map[string]any) error {
	var inbound = map[string]any{"isOn": true, "groupRefs": []any{}, "groups": []any{}}
	var outbound = map[string]any{"isOn": true, "groupRefs": []any{}, "groups": []any{}}
	if m, ok := configMap["inbound"].(map[string]any); ok {
		inbound = m
	}
	if m, ok := configMap["outbound"].(map[string]any); ok {
		outbound = m
	}
	_, err := rpcClient.HTTPFirewallPolicyRPC().UpdateHTTPFirewallPolicyGroups(adminRPCContext(c, rpcClient), &pb.UpdateHTTPFirewallPolicyGroupsRequest{
		HttpFirewallPolicyId: policyId,
		InboundJSON:          jsonBytes(inbound, map[string]any{}),
		OutboundJSON:         jsonBytes(outbound, map[string]any{}),
	})
	return err
}

func handleWAFPolicyDetail(c *gin.Context) {
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.HTTPFirewallPolicyRPC().FindEnabledHTTPFirewallPolicy(ctx, &pb.FindEnabledHTTPFirewallPolicyRequest{HttpFirewallPolicyId: policyId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.HttpFirewallPolicy == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到 WAF 策略")
		return
	}
	cfg, err := getFirewallPolicyConfigMap(rpcClient, c, policyId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	clusters := []gin.H{}
	if cResp, err := rpcClient.NodeClusterRPC().FindAllEnabledNodeClustersWithHTTPFirewallPolicyId(ctx, &pb.FindAllEnabledNodeClustersWithHTTPFirewallPolicyIdRequest{HttpFirewallPolicyId: policyId}); err == nil && cResp != nil {
		for _, cluster := range cResp.NodeClusters {
			clusters = append(clusters, gin.H{"id": cluster.Id, "name": cluster.Name})
		}
	}
	p := resp.HttpFirewallPolicy
	var templateGroups = []gin.H{}
	templatePolicy := firewallconfigs.HTTPFirewallTemplate()
	for _, group := range templatePolicy.AllRuleGroups() {
		templateGroups = append(templateGroups, gin.H{
			"code": group.Code, "name": group.Name, "description": group.Description, "isOn": group.IsOn,
		})
	}
	var upgradeItems = []gin.H{}
	if templatePolicy.Inbound != nil {
		for _, group := range templatePolicy.Inbound.Groups {
			if len(group.Code) == 0 {
				continue
			}
			oldGroup := templatePolicy.FindRuleGroupWithCode(group.Code)
			_ = oldGroup
			exists := false
			for _, raw := range cfgGroups(cfg, "inbound") {
				if stringValue(raw["code"]) == group.Code {
					exists = true
					existing := raw
					for _, set := range group.Sets {
						if len(set.Code) == 0 {
							continue
						}
						foundSet := false
						if sets, ok := existing["sets"].([]any); ok {
							for _, rawSet := range sets {
								if m, ok := rawSet.(map[string]any); ok && stringValue(m["code"]) == set.Code {
									foundSet = true
									break
								}
							}
						}
						if !foundSet {
							upgradeItems = append(upgradeItems, gin.H{"name": group.Name + " -- " + set.Name, "isOn": set.IsOn})
						}
					}
					break
				}
			}
			if !exists {
				upgradeItems = append(upgradeItems, gin.H{"name": group.Name, "isOn": group.IsOn})
			}
		}
	}
	var modes = []gin.H{}
	for _, mode := range firewallconfigs.FindAllFirewallModes() {
		modes = append(modes, gin.H{"code": mode.Code, "name": mode.Name, "description": mode.Description})
	}
	var captchaTypes = []gin.H{}
	for _, t := range firewallconfigs.FindAllCaptchaTypes() {
		captchaTypes = append(captchaTypes, gin.H{"code": t.Code, "name": t.Name, "description": t.Description})
	}
	respondOK(c, gin.H{
		"policy": gin.H{
			"id": p.Id, "name": p.Name, "description": p.Description, "isOn": p.IsOn, "mode": p.Mode,
			"useLocalFirewall": p.UseLocalFirewall,
			"maxRequestBodySize": int64Number(cfg["maxRequestBodySize"]),
			"denyCountryHTML": stringValue(cfg["denyCountryHTML"]), "denyProvinceHTML": stringValue(cfg["denyProvinceHTML"]),
		},
		"config": cfg, "clusters": clusters, "templateGroups": templateGroups,
		"upgradeItems": upgradeItems, "modes": modes, "captchaTypes": captchaTypes,
	})
}

func cfgGroups(cfg map[string]any, kind string) []map[string]any {
	result := []map[string]any{}
	section, _ := cfg[kind].(map[string]any)
	if section == nil {
		return result
	}
	if groups, ok := section["groups"].([]any); ok {
		for _, raw := range groups {
			if m, ok := raw.(map[string]any); ok {
				result = append(result, m)
			}
		}
	}
	return result
}

func handleWAFTemplateGroups(c *gin.Context) {
	templatePolicy := firewallconfigs.HTTPFirewallTemplate()
	groups := []gin.H{}
	for _, group := range templatePolicy.AllRuleGroups() {
		groups = append(groups, gin.H{
			"code": group.Code, "name": group.Name, "description": group.Description, "isOn": group.IsOn,
		})
	}
	modes := []gin.H{}
	for _, mode := range firewallconfigs.FindAllFirewallModes() {
		modes = append(modes, gin.H{"code": mode.Code, "name": mode.Name, "description": mode.Description})
	}
	respondOK(c, gin.H{"groups": groups, "modes": modes})
}

func handleWAFPolicyUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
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
	existingResp, err := rpcClient.HTTPFirewallPolicyRPC().FindEnabledHTTPFirewallPolicy(ctx, &pb.FindEnabledHTTPFirewallPolicyRequest{HttpFirewallPolicyId: policyId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if existingResp.HttpFirewallPolicy == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到 WAF 策略")
		return
	}
	existing := existingResp.HttpFirewallPolicy
	cfg, _ := getFirewallPolicyConfigMap(rpcClient, c, policyId)
	var val = func(key string, fallback any) any {
		if v, ok := body[key]; ok {
			return v
		}
		if v, ok := cfg[key]; ok {
			return v
		}
		return fallback
	}
	name := strings.TrimSpace(stringValue(val("name", existing.Name)))
	if name == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 WAF 策略名称")
		return
	}
	var mode = stringValue(val("mode", existing.Mode))
	var useLocal = boolValue(val("useLocalFirewall", existing.UseLocalFirewall))
	var maxBody = int64Number(val("maxRequestBodySize", 0))
	var groupCodes = []string{}
	if v, ok := body["groupCodes"]; ok {
		groupCodes = stringSlice(v)
	} else if v, ok := body["firewallGroupCodes"]; ok {
		groupCodes = stringSlice(v)
	} else {
		for _, kind := range []string{"inbound", "outbound"} {
			section, _ := cfg[kind].(map[string]any)
			if section == nil {
				continue
			}
			groups, _ := section["groups"].([]any)
			for _, raw := range groups {
				group, _ := raw.(map[string]any)
				if group != nil && boolValue(group["isOn"]) && stringValue(group["code"]) != "" {
					groupCodes = append(groupCodes, stringValue(group["code"]))
				}
			}
		}
	}
	_, err = rpcClient.HTTPFirewallPolicyRPC().UpdateHTTPFirewallPolicy(ctx, &pb.UpdateHTTPFirewallPolicyRequest{
		HttpFirewallPolicyId: policyId,
		IsOn:                 boolValue(val("isOn", existing.IsOn)),
		Name:                 name,
		Description:          stringValue(val("description", existing.Description)),
		FirewallGroupCodes:   groupCodes,
		BlockOptionsJSON:     jsonBytes(val("blockOptions", nil), nil),
		PageOptionsJSON:      jsonBytes(val("pageOptions", nil), nil),
		CaptchaOptionsJSON:   jsonBytes(val("captchaOptions", nil), nil),
		JsCookieOptionsJSON:  jsonBytes(val("jsCookieOptions", nil), nil),
		Mode:                 mode,
		UseLocalFirewall:     useLocal,
		SynFloodJSON:         jsonBytes(val("synFlood", nil), nil),
		LogJSON:              jsonBytes(val("log", nil), nil),
		MaxRequestBodySize:   maxBody,
		DenyCountryHTML:      stringValue(val("denyCountryHTML", "")),
		DenyProvinceHTML:     stringValue(val("denyProvinceHTML", "")),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改WAF策略 "+name)
	respondOK(c, gin.H{"ok": true})
}

func handleWAFPolicyGroups(c *gin.Context) {
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	cfg, err := getFirewallPolicyConfigMap(rpcClient, c, policyId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, kind := range []string{"inbound", "outbound"} {
		section, _ := cfg[kind].(map[string]any)
		if section == nil {
			continue
		}
		groups, _ := section["groups"].([]any)
		for _, raw := range groups {
			g, _ := raw.(map[string]any)
			if g == nil {
				continue
			}
			sets, _ := g["sets"].([]any)
			items = append(items, gin.H{
				"type": kind, "id": int64Number(g["id"]), "name": stringValue(g["name"]), "code": stringValue(g["code"]),
				"description": stringValue(g["description"]), "isOn": boolValue(g["isOn"]), "isTemplate": boolValue(g["isTemplate"]),
				"countSets": len(sets),
			})
		}
	}
	respondOK(c, gin.H{"items": items})
}

func handleWAFPolicyGroupCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	var req struct {
		Type        string `json:"type"`
		Name        string `json:"name"`
		Code        string `json:"code"`
		Description string `json:"description"`
		IsOn        bool   `json:"isOn"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入分组名称")
		return
	}
	if req.Type != "outbound" {
		req.Type = "inbound"
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	createResp, err := rpcClient.HTTPFirewallRuleGroupRPC().CreateHTTPFirewallRuleGroup(ctx, &pb.CreateHTTPFirewallRuleGroupRequest{
		IsOn: req.IsOn, Name: strings.TrimSpace(req.Name), Code: strings.TrimSpace(req.Code), Description: strings.TrimSpace(req.Description),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	cfg, err := getFirewallPolicyConfigMap(rpcClient, c, policyId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	section, _ := cfg[req.Type].(map[string]any)
	if section == nil {
		section = map[string]any{"isOn": true, "groupRefs": []any{}, "groups": []any{}}
		cfg[req.Type] = section
	}
	refs, _ := section["groupRefs"].([]any)
	refs = append(refs, map[string]any{"isOn": true, "groupId": createResp.FirewallRuleGroupId})
	section["groupRefs"] = refs
	groups, _ := section["groups"].([]any)
	groups = append(groups, map[string]any{
		"id": createResp.FirewallRuleGroupId, "isOn": req.IsOn, "name": strings.TrimSpace(req.Name),
		"code": strings.TrimSpace(req.Code), "description": strings.TrimSpace(req.Description), "setRefs": []any{}, "sets": []any{},
	})
	section["groups"] = groups
	if err := updateFirewallPolicyGroups(rpcClient, c, policyId, cfg); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": createResp.FirewallRuleGroupId})
}

func handleWAFPolicyGroupDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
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
	cfg, err := getFirewallPolicyConfigMap(rpcClient, c, policyId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	for _, kind := range []string{"inbound", "outbound"} {
		section, _ := cfg[kind].(map[string]any)
		if section == nil {
			continue
		}
		if refs, ok := section["groupRefs"].([]any); ok {
			var result = []any{}
			for _, raw := range refs {
				if m, ok := raw.(map[string]any); ok && int64Number(m["groupId"]) == groupId {
					continue
				}
				result = append(result, raw)
			}
			section["groupRefs"] = result
		}
		if groups, ok := section["groups"].([]any); ok {
			var result = []any{}
			for _, raw := range groups {
				if m, ok := raw.(map[string]any); ok && int64Number(m["id"]) == groupId {
					continue
				}
				result = append(result, raw)
			}
			section["groups"] = result
		}
	}
	if err := updateFirewallPolicyGroups(rpcClient, c, policyId, cfg); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleWAFGroupDetail(c *gin.Context) {
	groupId, ok := parseInt64Param(c, "groupId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.HTTPFirewallRuleGroupRPC().FindEnabledHTTPFirewallRuleGroupConfig(ctx, &pb.FindEnabledHTTPFirewallRuleGroupConfigRequest{FirewallRuleGroupId: groupId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	groupCfg := parseJSONMap(resp.FirewallRuleGroupJSON)
	if len(groupCfg) == 0 {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到规则分组")
		return
	}
	var sets = []gin.H{}
	if rawRefs, ok := groupCfg["setRefs"].([]any); ok {
		for _, raw := range rawRefs {
			ref, _ := raw.(map[string]any)
			setId := int64Number(ref["setId"])
			if setId <= 0 {
				continue
			}
			setResp, err := rpcClient.HTTPFirewallRuleSetRPC().FindEnabledHTTPFirewallRuleSetConfig(ctx, &pb.FindEnabledHTTPFirewallRuleSetConfigRequest{FirewallRuleSetId: setId})
			if err != nil {
				continue
			}
			setCfg := parseJSONMap(setResp.FirewallRuleSetJSON)
			sets = append(sets, gin.H{"id": setId, "isOn": boolValue(ref["isOn"]), "config": setCfg})
		}
	}
	respondOK(c, gin.H{"group": groupCfg, "sets": sets})
}

func handleWAFGroupOn(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	groupId, ok := parseInt64Param(c, "groupId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	isOn := boolValue(body["isOn"])
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	if _, err := rpcClient.HTTPFirewallRuleGroupRPC().UpdateHTTPFirewallRuleGroupIsOn(adminRPCContext(c, rpcClient), &pb.UpdateHTTPFirewallRuleGroupIsOnRequest{FirewallRuleGroupId: groupId, IsOn: isOn}); err != nil {
		respondRPCError(c, err)
		return
	}
	if cfg, err := getFirewallPolicyConfigMap(rpcClient, c, policyId); err == nil {
		for _, kind := range []string{"inbound", "outbound"} {
			section, _ := cfg[kind].(map[string]any)
			if section == nil {
				continue
			}
			if groups, ok := section["groups"].([]any); ok {
				for _, raw := range groups {
					if g, ok := raw.(map[string]any); ok && int64Number(g["id"]) == groupId {
						g["isOn"] = isOn
					}
				}
			}
		}
		_ = updateFirewallPolicyGroups(rpcClient, c, policyId, cfg)
	}
	respondOK(c, gin.H{"ok": true})
}

func handleWAFGroupSetSave(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	groupId, ok := parseInt64Param(c, "groupId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	val := body["config"]
	if val == nil {
		val = body
	}
	// 确保规则集名称存在
	if m, ok := val.(map[string]any); ok {
		if strings.TrimSpace(stringValue(m["name"])) == "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入规则集名称")
			return
		}
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.HTTPFirewallRuleSetRPC().CreateOrUpdateHTTPFirewallRuleSetFromConfig(ctx, &pb.CreateOrUpdateHTTPFirewallRuleSetFromConfigRequest{
		FirewallRuleSetConfigJSON: jsonBytes(val, nil),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	setId := resp.FirewallRuleSetId
	groupResp, err := rpcClient.HTTPFirewallRuleGroupRPC().FindEnabledHTTPFirewallRuleGroupConfig(ctx, &pb.FindEnabledHTTPFirewallRuleGroupConfigRequest{FirewallRuleGroupId: groupId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	groupCfg := parseJSONMap(groupResp.FirewallRuleGroupJSON)
	refs, _ := groupCfg["setRefs"].([]any)
	found := false
	var isOn = true
	if cfgMap, ok := val.(map[string]any); ok && cfgMap["isOn"] != nil {
		isOn = boolValue(cfgMap["isOn"])
	}
	for _, raw := range refs {
		if m, ok := raw.(map[string]any); ok && int64Number(m["setId"]) == setId {
			m["isOn"] = isOn
			found = true
		}
	}
	if !found {
		refs = append(refs, map[string]any{"isOn": isOn, "setId": setId})
	}
	_, err = rpcClient.HTTPFirewallRuleGroupRPC().UpdateHTTPFirewallRuleGroupSets(ctx, &pb.UpdateHTTPFirewallRuleGroupSetsRequest{
		FirewallRuleGroupId: groupId, FirewallRuleSetsJSON: jsonBytes(refs, []any{}),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": setId})
}

func handleWAFGroupSetDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	groupId, ok := parseInt64Param(c, "groupId")
	if !ok {
		return
	}
	setId, ok := parseInt64Param(c, "setId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	groupResp, err := rpcClient.HTTPFirewallRuleGroupRPC().FindEnabledHTTPFirewallRuleGroupConfig(ctx, &pb.FindEnabledHTTPFirewallRuleGroupConfigRequest{FirewallRuleGroupId: groupId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	groupCfg := parseJSONMap(groupResp.FirewallRuleGroupJSON)
	refs, _ := groupCfg["setRefs"].([]any)
	var remaining = []any{}
	for _, raw := range refs {
		if m, ok := raw.(map[string]any); ok && int64Number(m["setId"]) == setId {
			continue
		}
		remaining = append(remaining, raw)
	}
	_, err = rpcClient.HTTPFirewallRuleGroupRPC().UpdateHTTPFirewallRuleGroupSets(ctx, &pb.UpdateHTTPFirewallRuleGroupSetsRequest{
		FirewallRuleGroupId: groupId, FirewallRuleSetsJSON: jsonBytes(remaining, []any{}),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleWAFGroupSetOn(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	groupId, ok := parseInt64Param(c, "groupId")
	if !ok {
		return
	}
	setId, ok := parseInt64Param(c, "setId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	isOn := boolValue(body["isOn"])
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	if _, err := rpcClient.HTTPFirewallRuleSetRPC().UpdateHTTPFirewallRuleSetIsOn(ctx, &pb.UpdateHTTPFirewallRuleSetIsOnRequest{FirewallRuleSetId: setId, IsOn: isOn}); err != nil {
		respondRPCError(c, err)
		return
	}
	if groupResp, err := rpcClient.HTTPFirewallRuleGroupRPC().FindEnabledHTTPFirewallRuleGroupConfig(ctx, &pb.FindEnabledHTTPFirewallRuleGroupConfigRequest{FirewallRuleGroupId: groupId}); err == nil && groupResp != nil {
		groupCfg := parseJSONMap(groupResp.FirewallRuleGroupJSON)
		refs, _ := groupCfg["setRefs"].([]any)
		for _, raw := range refs {
			if m, ok := raw.(map[string]any); ok && int64Number(m["setId"]) == setId {
				m["isOn"] = isOn
			}
		}
		_, _ = rpcClient.HTTPFirewallRuleGroupRPC().UpdateHTTPFirewallRuleGroupSets(ctx, &pb.UpdateHTTPFirewallRuleGroupSetsRequest{
			FirewallRuleGroupId: groupId, FirewallRuleSetsJSON: jsonBytes(refs, []any{}),
		})
	}
	respondOK(c, gin.H{"ok": true})
}

func handleWAFIPAdminGet(c *gin.Context) {
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	cfg, err := getFirewallPolicyConfigMap(rpcClient, c, policyId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"inbound": cfg["inbound"], "policyId": policyId})
}

func handleWAFIPAdminUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	val := body["inbound"]
	if val == nil {
		val = body
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.HTTPFirewallPolicyRPC().UpdateHTTPFirewallInboundConfig(adminRPCContext(c, rpcClient), &pb.UpdateHTTPFirewallInboundConfigRequest{
		HttpFirewallPolicyId: policyId, InboundJSON: jsonBytes(val, map[string]any{}),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleWAFIPAdminPrivateList(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	listType := strings.TrimSpace(c.Param("listType"))
	if listType != "white" && listType != "black" && listType != "grey" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "不支持的名单类型")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	listId, err := dao.SharedHTTPFirewallPolicyDAO.FindEnabledPolicyIPListIdWithType(ctx, policyId, listType)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	countResp, err := rpcClient.IPItemRPC().CountIPItemsWithListId(ctx, &pb.CountIPItemsWithListIdRequest{IpListId: listId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"listId": listId, "type": listType, "countItems": countResp.Count})
}

func handleWAFIPAdminTest(c *gin.Context) {
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	var req struct {
		Ip string `json:"ip"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Ip) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 IP 地址")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.HTTPFirewallPolicyRPC().CheckHTTPFirewallPolicyIPStatus(adminRPCContext(c, rpcClient), &pb.CheckHTTPFirewallPolicyIPStatusRequest{
		HttpFirewallPolicyId: policyId, Ip: strings.TrimSpace(req.Ip),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	data := gin.H{"isOk": resp.IsOk, "error": resp.Error, "isFound": resp.IsFound, "isAllowed": resp.IsAllowed}
	if resp.IpList != nil {
		data["ipList"] = gin.H{"id": resp.IpList.Id, "name": resp.IpList.Name, "type": resp.IpList.Type}
	}
	if resp.IpItem != nil {
		data["ipItem"] = gin.H{
			"id": resp.IpItem.Id, "value": resp.IpItem.Value, "ipFrom": resp.IpItem.IpFrom, "ipTo": resp.IpItem.IpTo,
			"reason": resp.IpItem.Reason, "expiredAt": resp.IpItem.ExpiredAt, "eventLevel": resp.IpItem.EventLevel,
			"listId": resp.IpItem.ListId,
		}
	}
	if resp.RegionCountry != nil {
		data["regionCountry"] = resp.RegionCountry.DisplayName
	}
	if resp.RegionProvince != nil {
		data["regionProvince"] = resp.RegionProvince.DisplayName
	}
	respondOK(c, data)
}

func handleWAFPolicyExport(c *gin.Context) {
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.HTTPFirewallPolicyRPC().FindEnabledHTTPFirewallPolicyConfig(adminRPCContext(c, rpcClient), &pb.FindEnabledHTTPFirewallPolicyConfigRequest{HttpFirewallPolicyId: policyId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"config": parseJSONMap(resp.HttpFirewallPolicyJSON)})
}

func handleWAFPolicyImport(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	val := body["config"]
	if val == nil {
		val = body
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.HTTPFirewallPolicyRPC().ImportHTTPFirewallPolicy(adminRPCContext(c, rpcClient), &pb.ImportHTTPFirewallPolicyRequest{
		HttpFirewallPolicyId: policyId, HttpFirewallPolicyJSON: jsonBytes(val, nil),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== IP Lists ====================

func handleIPListDetail(c *gin.Context) {
	listId, ok := parseInt64Param(c, "listId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.IPListRPC().FindEnabledIPList(ctx, &pb.FindEnabledIPListRequest{IpListId: listId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.IpList == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到 IP 名单")
		return
	}
	l := resp.IpList
	var countItems int64
	if cResp, err := rpcClient.IPItemRPC().CountIPItemsWithListId(ctx, &pb.CountIPItemsWithListIdRequest{IpListId: listId}); err == nil && cResp != nil {
		countItems = cResp.Count
	}
	respondOK(c, gin.H{
		"id": l.Id, "isOn": l.IsOn, "type": l.Type, "name": l.Name, "code": l.Code,
		"description": l.Description, "isGlobal": l.IsGlobal, "isPublic": l.IsPublic, "countItems": countItems,
	})
}

func handleIPListUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	listId, ok := parseInt64Param(c, "listId")
	if !ok {
		return
	}
	var req struct {
		Name        string `json:"name"`
		Code        string `json:"code"`
		Description string `json:"description"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入名单名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.IPListRPC().UpdateIPList(adminRPCContext(c, rpcClient), &pb.UpdateIPListRequest{
		IpListId: listId, Name: strings.TrimSpace(req.Name), Code: strings.TrimSpace(req.Code), Description: strings.TrimSpace(req.Description),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleIPListItemUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	itemId, ok := parseInt64Param(c, "itemId")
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
	itemResp, err := rpcClient.IPItemRPC().FindEnabledIPItem(ctx, &pb.FindEnabledIPItemRequest{IpItemId: itemId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if itemResp.IpItem == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到 IP 条目")
		return
	}
	item := itemResp.IpItem
	var value = stringValue(body["value"])
	if value == "" {
		value = item.Value
	}
	ipFrom := stringValue(body["ipFrom"])
	if ipFrom == "" {
		ipFrom = item.IpFrom
	}
	ipTo := stringValue(body["ipTo"])
	if _, ok := body["ipTo"]; !ok {
		ipTo = item.IpTo
	}
	expiredAt := item.ExpiredAt
	if v, ok := body["expiredAt"]; ok {
		expiredAt = int64Number(v)
	}
	reason := item.Reason
	if v, ok := body["reason"]; ok {
		reason = stringValue(v)
	}
	itemType := stringValue(body["type"])
	if itemType == "" || itemType == "ip" {
		itemType = item.Type
	}
	eventLevel := stringValue(body["eventLevel"])
	if eventLevel == "" {
		eventLevel = item.EventLevel
	}
	_, err = rpcClient.IPItemRPC().UpdateIPItem(ctx, &pb.UpdateIPItemRequest{
		IpItemId:   itemId,
		Value:      value,
		IpFrom:     ipFrom,
		IpTo:       ipTo,
		ExpiredAt:  expiredAt,
		Reason:     reason,
		Type:       itemType,
		EventLevel: eventLevel,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleIPListImport(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	listId, ok := parseInt64Param(c, "listId")
	if !ok {
		return
	}
	var req struct {
		Text       string   `json:"text"`
		Values     []string `json:"values"`
		Reason     string   `json:"reason"`
		Type       string   `json:"type"`
		EventLevel string   `json:"eventLevel"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	var lines = req.Values
	if len(lines) == 0 {
		for _, line := range strings.Split(req.Text, "\n") {
			line = strings.TrimSpace(line)
			if len(line) > 0 && !strings.HasPrefix(line, "#") {
				lines = append(lines, line)
			}
		}
	}
	if len(lines) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请填写要导入的 IP 列表")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	var count = 0
	for _, line := range lines {
		var parts = strings.Split(line, ",")
		var value = strings.TrimSpace(parts[0])
		if value == "" {
			continue
		}
		var reason = strings.TrimSpace(req.Reason)
		if len(parts) > 1 && strings.TrimSpace(parts[1]) != "" {
			reason = strings.TrimSpace(parts[1])
		}
		if _, err := rpcClient.IPItemRPC().CreateIPItem(ctx, &pb.CreateIPItemRequest{
			IpListId: listId, Value: value, Reason: reason, Type: req.Type, EventLevel: req.EventLevel,
		}); err != nil {
			respondRPCError(c, err)
			return
		}
		count++
	}
	respondOK(c, gin.H{"count": count})
}

func handleIPListExport(c *gin.Context) {
	listId, ok := parseInt64Param(c, "listId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	var lines = []string{}
	var offset int64 = 0
	for {
		resp, err := rpcClient.IPItemRPC().ListIPItemsWithListId(ctx, &pb.ListIPItemsWithListIdRequest{IpListId: listId, Offset: offset, Size: 200})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, item := range resp.IpItems {
			var value = item.Value
			if value == "" {
				value = item.IpFrom
				if item.IpTo != "" && item.IpTo != item.IpFrom {
					value += "," + item.IpTo
				}
			}
			lines = append(lines, value+"\t"+item.Reason)
		}
		if len(resp.IpItems) < 200 {
			break
		}
		offset += 200
	}
	respondOK(c, gin.H{"text": strings.Join(lines, "\n")})
}

func handleIPListTest(c *gin.Context) {
	listId, ok := parseInt64Param(c, "listId")
	if !ok {
		return
	}
	var req struct {
		Ip string `json:"ip"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Ip) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 IP 地址")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.IPItemRPC().CheckIPItemStatus(adminRPCContext(c, rpcClient), &pb.CheckIPItemStatusRequest{IpListId: listId, Ip: strings.TrimSpace(req.Ip)})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	data := gin.H{"isOk": resp.IsOk, "error": resp.Error, "isFound": resp.IsFound, "isAllowed": resp.IsAllowed}
	if resp.IpItem != nil {
		data["ipItem"] = gin.H{"id": resp.IpItem.Id, "ipFrom": resp.IpItem.IpFrom, "ipTo": resp.IpItem.IpTo, "reason": resp.IpItem.Reason}
	}
	respondOK(c, data)
}

// ==================== Metrics ====================

func handleMetricCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Name          string   `json:"name"`
		Category      string   `json:"category"`
		Keys          []string `json:"keys"`
		Period        int32    `json:"period"`
		PeriodUnit    string   `json:"periodUnit"`
		ExpiresPeriod int32    `json:"expiresPeriod"`
		Value         string   `json:"value"`
		IsPublic      bool     `json:"isPublic"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" || len(req.Keys) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入指标名称并选择统计对象")
		return
	}
	if req.Category == "" {
		req.Category = "http"
	}
	if req.Period <= 0 {
		req.Period = 30
	}
	if req.PeriodUnit == "" {
		req.PeriodUnit = "day"
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.MetricItemRPC().CreateMetricItem(adminRPCContext(c, rpcClient), &pb.CreateMetricItemRequest{
		Category: req.Category, Name: strings.TrimSpace(req.Name), Keys: req.Keys, Period: req.Period,
		PeriodUnit: req.PeriodUnit, ExpiresPeriod: req.ExpiresPeriod, Value: req.Value, IsPublic: req.IsPublic,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建统计指标 "+req.Name)
	respondOK(c, gin.H{"id": resp.MetricItemId})
}

func handleMetricDetail(c *gin.Context) {
	itemId, ok := parseInt64Param(c, "itemId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.MetricItemRPC().FindEnabledMetricItem(ctx, &pb.FindEnabledMetricItemRequest{MetricItemId: itemId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.MetricItem == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到统计指标")
		return
	}
	clusters := []gin.H{}
	if cResp, err := rpcClient.NodeClusterMetricItemRPC().FindAllNodeClustersWithMetricItemId(ctx, &pb.FindAllNodeClustersWithMetricItemIdRequest{MetricItemId: itemId}); err == nil && cResp != nil {
		for _, cluster := range cResp.NodeClusters {
			clusters = append(clusters, gin.H{"id": cluster.Id, "name": cluster.Name})
		}
	}
	m := resp.MetricItem
	respondOK(c, gin.H{
		"id": m.Id, "isOn": m.IsOn, "code": m.Code, "category": m.Category, "name": m.Name, "keys": m.Keys,
		"period": m.Period, "periodUnit": m.PeriodUnit, "expiresPeriod": m.ExpiresPeriod, "value": m.Value,
		"isPublic": m.IsPublic, "clusters": clusters,
	})
}

func handleMetricUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	itemId, ok := parseInt64Param(c, "itemId")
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
	resp, err := rpcClient.MetricItemRPC().FindEnabledMetricItem(ctx, &pb.FindEnabledMetricItemRequest{MetricItemId: itemId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.MetricItem == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到统计指标")
		return
	}
	item := resp.MetricItem
	name := stringValue(body["name"])
	if name == "" {
		name = item.Name
	}
	keys := stringSlice(body["keys"])
	if len(keys) == 0 {
		keys = item.Keys
	}
	period := int32(int64Number(body["period"]))
	if period <= 0 {
		period = item.Period
	}
	periodUnit := stringValue(body["periodUnit"])
	if periodUnit == "" {
		periodUnit = item.PeriodUnit
	}
	value := stringValue(body["value"])
	if value == "" {
		value = item.Value
	}
	isOn := item.IsOn
	if _, ok := body["isOn"]; ok {
		isOn = boolValue(body["isOn"])
	}
	expiresPeriod := item.ExpiresPeriod
	if _, ok := body["expiresPeriod"]; ok {
		expiresPeriod = int32(int64Number(body["expiresPeriod"]))
		if expiresPeriod < 0 {
			expiresPeriod = 0
		}
	}
	isPublic := item.IsPublic
	if _, ok := body["isPublic"]; ok {
		isPublic = boolValue(body["isPublic"])
	}
	_, err = rpcClient.MetricItemRPC().UpdateMetricItem(ctx, &pb.UpdateMetricItemRequest{
		MetricItemId: itemId, Name: name, Keys: keys, Period: period, PeriodUnit: periodUnit,
		ExpiresPeriod: expiresPeriod, Value: value, IsOn: isOn,
		IsPublic: isPublic,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleMetricChartsList(c *gin.Context) {
	itemId, ok := parseInt64Param(c, "itemId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 20)
	countResp, err := rpcClient.MetricChartRPC().CountEnabledMetricCharts(ctx, &pb.CountEnabledMetricChartsRequest{MetricItemId: itemId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	if countResp.Count > 0 {
		resp, err := rpcClient.MetricChartRPC().ListEnabledMetricCharts(ctx, &pb.ListEnabledMetricChartsRequest{MetricItemId: itemId, Offset: offset, Size: size})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, ch := range resp.MetricCharts {
			items = append(items, gin.H{
				"id": ch.Id, "name": ch.Name, "type": ch.Type, "widthDiv": ch.WidthDiv, "isOn": ch.IsOn,
				"maxItems": ch.MaxItems, "ignoreEmptyKeys": ch.IgnoreEmptyKeys, "ignoredKeys": ch.IgnoredKeys,
				"params": parseJSONMap(ch.ParamsJSON),
			})
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleMetricChartDetail(c *gin.Context) {
	itemId, ok := parseInt64Param(c, "itemId")
	if !ok {
		return
	}
	chartId, ok := parseInt64Param(c, "chartId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.MetricChartRPC().FindEnabledMetricChart(ctx, &pb.FindEnabledMetricChartRequest{MetricChartId: chartId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.MetricChart == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到图表")
		return
	}
	itemResp, err := rpcClient.MetricItemRPC().FindEnabledMetricItem(ctx, &pb.FindEnabledMetricItemRequest{MetricItemId: itemId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if itemResp.MetricItem == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到统计指标")
		return
	}
	ch := resp.MetricChart
	item := itemResp.MetricItem
	respondOK(c, gin.H{
		"id": ch.Id, "name": ch.Name, "type": ch.Type, "widthDiv": ch.WidthDiv, "isOn": ch.IsOn,
		"maxItems": ch.MaxItems, "ignoreEmptyKeys": ch.IgnoreEmptyKeys, "ignoredKeys": ch.IgnoredKeys,
		"params": parseJSONMap(ch.ParamsJSON),
		"item": gin.H{
			"id": item.Id, "name": item.Name, "category": item.Category, "value": item.Value,
			"period": item.Period, "periodUnit": item.PeriodUnit,
		},
	})
}

func handleMetricChartSave(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	itemId, ok := parseInt64Param(c, "itemId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	name := strings.TrimSpace(stringValue(body["name"]))
	if name == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入图表名称")
		return
	}
	chartType := stringValue(body["type"])
	if chartType == "" {
		chartType = "bar"
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	var chartId = int64Number(body["id"])
	if chartId > 0 {
		_, err := rpcClient.MetricChartRPC().UpdateMetricChart(ctx, &pb.UpdateMetricChartRequest{
			MetricChartId: chartId, Name: name, Type: chartType, WidthDiv: int32(int64Number(body["widthDiv"])),
			ParamsJSON: jsonBytes(body["params"], nil), IsOn: boolValue(body["isOn"]), MaxItems: int32(int64Number(body["maxItems"])),
			IgnoreEmptyKeys: boolValue(body["ignoreEmptyKeys"]), IgnoredKeys: stringSlice(body["ignoredKeys"]),
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		respondOK(c, gin.H{"id": chartId})
		return
	}
	resp, err := rpcClient.MetricChartRPC().CreateMetricChart(ctx, &pb.CreateMetricChartRequest{
		MetricItemId: itemId, Name: name, Type: chartType, WidthDiv: int32(int64Number(body["widthDiv"])),
		ParamsJSON: jsonBytes(body["params"], nil), MaxItems: int32(int64Number(body["maxItems"])),
		IgnoreEmptyKeys: boolValue(body["ignoreEmptyKeys"]), IgnoredKeys: stringSlice(body["ignoredKeys"]),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": resp.MetricChartId})
}

func handleMetricChartDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	chartId, ok := parseInt64Param(c, "chartId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.MetricChartRPC().DeleteMetricChart(adminRPCContext(c, rpcClient), &pb.DeleteMetricChartRequest{MetricChartId: chartId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleMetricStats(c *gin.Context) {
	itemId, ok := parseInt64Param(c, "itemId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 20)
	countResp, err := rpcClient.MetricStatRPC().CountMetricStats(ctx, &pb.CountMetricStatsRequest{MetricItemId: itemId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	if countResp.Count > 0 {
		resp, err := rpcClient.MetricStatRPC().ListMetricStats(ctx, &pb.ListMetricStatsRequest{MetricItemId: itemId, Offset: offset, Size: size})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, stat := range resp.MetricStats {
			clusterName := ""
			nodeName := ""
			serverName := ""
			if stat.NodeCluster != nil {
				clusterName = stat.NodeCluster.Name
			}
			if stat.Node != nil {
				nodeName = stat.Node.Name
			}
			if stat.Server != nil {
				serverName = stat.Server.Name
			}
			ratio := float32(0)
			if stat.SumTotal > 0 {
				ratio = stat.Value * 100 / stat.SumTotal
			}
			items = append(items, gin.H{
				"id": stat.Id, "time": stat.Time, "keys": stat.Keys, "value": stat.Value,
				"clusterName": clusterName, "nodeName": nodeName, "serverName": serverName,
				"sumCount": stat.SumCount, "sumTotal": stat.SumTotal, "ratio": ratio,
			})
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

var _ = strconv.FormatInt
