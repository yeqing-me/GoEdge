// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"net/http"
	"regexp"
	"strings"

	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/firewallconfigs"
	"github.com/gin-gonic/gin"
)

func handleWAFRuleOptions(c *gin.Context) {
	checkpoints := []gin.H{}
	for _, checkpoint := range firewallconfigs.AllCheckpoints {
		checkpoints = append(checkpoints, gin.H{
			"name": checkpoint.Name, "prefix": checkpoint.Prefix, "description": checkpoint.Description,
			"isRequest": checkpoint.IsRequest, "hasParams": checkpoint.HasParams, "params": checkpoint.Params,
			"isComposed": checkpoint.IsComposed, "dataType": checkpoint.DataType,
		})
	}
	operators := []gin.H{}
	for _, operator := range firewallconfigs.AllRuleOperators {
		operators = append(operators, gin.H{
			"name": operator.Name, "code": operator.Code, "description": operator.Description,
			"case": operator.CaseInsensitive, "dataType": operator.DataType,
		})
	}
	respondOK(c, gin.H{"checkpoints": checkpoints, "operators": operators})
}

func handleWAFTestRegexp(c *gin.Context) {
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	expression := stringValue(body["regexp"])
	content := stringValue(body["body"])
	if boolValue(body["isCaseInsensitive"]) && !strings.HasPrefix(expression, "(?i)") {
		expression = "(?i)" + expression
	}
	reg, err := regexp.Compile(expression)
	if err != nil {
		respondOK(c, gin.H{"result": gin.H{"isOk": false, "message": "解析正则出错: " + err.Error()}})
		return
	}
	if reg.MatchString(content) {
		respondOK(c, gin.H{"result": gin.H{"isOk": true, "message": "匹配成功"}})
		return
	}
	respondOK(c, gin.H{"result": gin.H{"isOk": false, "message": "匹配失败"}})
}

func handleWAFGroupUpdate(c *gin.Context) {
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
	name := strings.TrimSpace(stringValue(body["name"]))
	if name == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入分组名称")
		return
	}
	code := strings.TrimSpace(stringValue(body["code"]))
	description := strings.TrimSpace(stringValue(body["description"]))
	isOn := boolValue(body["isOn"])
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	if _, err := rpcClient.HTTPFirewallRuleGroupRPC().UpdateHTTPFirewallRuleGroup(ctx, &pb.UpdateHTTPFirewallRuleGroupRequest{
		FirewallRuleGroupId: groupId, IsOn: isOn, Name: name, Code: code, Description: description,
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	cfg, err := getFirewallPolicyConfigMap(rpcClient, c, policyId)
	if err == nil {
		for _, kind := range []string{"inbound", "outbound"} {
			section, _ := cfg[kind].(map[string]any)
			if section == nil {
				continue
			}
			if groups, ok := section["groups"].([]any); ok {
				for _, raw := range groups {
					if g, ok := raw.(map[string]any); ok && int64Number(g["id"]) == groupId {
						g["name"] = name
						g["code"] = code
						g["description"] = description
						g["isOn"] = isOn
					}
				}
			}
		}
		_ = updateFirewallPolicyGroups(rpcClient, c, policyId, cfg)
	}
	respondOK(c, gin.H{"ok": true})
}

func reorderRefs(rawRefs any, idKey string, ids []int64) []any {
	refs, _ := rawRefs.([]any)
	byId := map[int64]map[string]any{}
	order := []int64{}
	for _, raw := range refs {
		m, _ := raw.(map[string]any)
		if m == nil {
			continue
		}
		id := int64Number(m[idKey])
		if id <= 0 {
			continue
		}
		byId[id] = m
		order = append(order, id)
	}
	result := make([]any, 0, len(refs))
	seen := map[int64]bool{}
	for _, id := range ids {
		if m, ok := byId[id]; ok && !seen[id] {
			result = append(result, m)
			seen[id] = true
		}
	}
	for _, id := range order {
		if !seen[id] {
			result = append(result, byId[id])
			seen[id] = true
		}
	}
	return result
}

func handleWAFPolicyGroupsSort(c *gin.Context) {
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
	kind := stringValue(body["type"])
	if kind != "outbound" {
		kind = "inbound"
	}
	ids := int64SliceFromAny(body["groupIds"])
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	cfg, err := getFirewallPolicyConfigMap(rpcClient, c, policyId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	section, _ := cfg[kind].(map[string]any)
	if section == nil {
		section = map[string]any{"isOn": true, "groupRefs": []any{}, "groups": []any{}}
		cfg[kind] = section
	}
	section["groupRefs"] = reorderRefs(section["groupRefs"], "groupId", ids)
	section["groups"] = reorderRefs(section["groups"], "id", ids)
	if err := updateFirewallPolicyGroups(rpcClient, c, policyId, cfg); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleWAFGroupSetsSort(c *gin.Context) {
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
	ids := int64SliceFromAny(body["setIds"])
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
	refs := reorderRefs(groupCfg["setRefs"], "setId", ids)
	if _, err := rpcClient.HTTPFirewallRuleGroupRPC().UpdateHTTPFirewallRuleGroupSets(ctx, &pb.UpdateHTTPFirewallRuleGroupSetsRequest{
		FirewallRuleGroupId: groupId, FirewallRuleSetsJSON: jsonBytes(refs, []any{}),
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func int64SliceFromAny(v any) []int64 {
	ids := []int64{}
	switch list := v.(type) {
	case []any:
		for _, item := range list {
			if id := int64Number(item); id > 0 {
				ids = append(ids, id)
			}
		}
	case []int64:
		ids = append(ids, list...)
	case []string:
		for _, item := range list {
			if id := int64Number(item); id > 0 {
				ids = append(ids, id)
			}
		}
	}
	return ids
}
