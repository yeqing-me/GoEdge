// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/TeaOSLab/EdgeAdmin/internal/configloaders"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/helpers"
	"github.com/TeaOSLab/EdgeCommon/pkg/configutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/dao"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/firewallconfigs"
	"github.com/gin-gonic/gin"
)

// ==================== Cluster Node Actions ====================

func handleNodeStatus(c *gin.Context) {
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeRPC().FindEnabledNode(adminRPCContext(c, rpcClient), &pb.FindEnabledNodeRequest{NodeId: nodeId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.Node == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到要操作的节点")
		return
	}
	var installStatus any = nil
	if resp.Node.InstallStatus != nil {
		installStatus = gin.H{
			"isRunning":  resp.Node.InstallStatus.IsRunning,
			"isFinished": resp.Node.InstallStatus.IsFinished,
			"isOk":       resp.Node.InstallStatus.IsOk,
			"updatedAt":  resp.Node.InstallStatus.UpdatedAt,
			"error":      resp.Node.InstallStatus.Error,
			"errorCode":  resp.Node.InstallStatus.ErrorCode,
		}
	}
	respondOK(c, gin.H{"isInstalled": resp.Node.IsInstalled, "installStatus": installStatus})
}

func handleNodeUpdateIsOn(c *gin.Context) {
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
	isOn := boolValue(body["isOn"])
	if _, err := rpcClient.NodeRPC().UpdateNodeIsOn(adminRPCContext(c, rpcClient), &pb.UpdateNodeIsOnRequest{NodeId: nodeId, IsOn: isOn}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleNodeUp(c *gin.Context) {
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
	if _, err := rpcClient.NodeRPC().UpdateNodeUp(adminRPCContext(c, rpcClient), &pb.UpdateNodeUpRequest{NodeId: nodeId, IsUp: true}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleNodeUninstall(c *gin.Context) {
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
	resp, err := rpcClient.NodeRPC().UninstallNode(adminRPCContext(c, rpcClient), &pb.UninstallNodeRequest{NodeId: nodeId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if !resp.IsOk {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "执行失败: "+resp.Error)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleNodeUpdateInstalled(c *gin.Context) {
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
	if _, err := rpcClient.NodeRPC().UpdateNodeIsInstalled(adminRPCContext(c, rpcClient), &pb.UpdateNodeIsInstalledRequest{
		NodeId: nodeId, IsInstalled: boolValue(body["isInstalled"]),
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleNodeSyncDomain(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	domainId := int64Number(body["domainId"])
	if domainId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择要同步的 DNS 域名")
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

// ==================== Server Origin Actions ====================

func handleServerOriginUpdateIsOn(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	originId, ok := parseInt64Param(c, "originId")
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
	if _, err := rpcClient.OriginRPC().UpdateOriginIsOn(adminRPCContext(c, rpcClient), &pb.UpdateOriginIsOnRequest{
		OriginId: originId, IsOn: boolValue(body["isOn"]),
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleServerOriginDetectHTTPS(c *gin.Context) {
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	addr := strings.TrimSpace(stringValue(body["addr"]))
	if strings.HasPrefix(addr, "http://") || strings.HasPrefix(addr, "https://") {
		if u, err := url.Parse(addr); err == nil {
			addr = u.Host
		}
	}
	if addr == "" {
		respondOK(c, gin.H{"isOk": false, "addr": addr})
		return
	}
	realHost := addr
	if host, port, err := net.SplitHostPort(addr); err == nil {
		if port != "80" {
			respondOK(c, gin.H{"isOk": false, "addr": addr})
			return
		}
		realHost = host
	}
	conn, err := net.DialTimeout("tcp", configutils.QuoteIP(realHost)+":443", 3*time.Second)
	if err != nil {
		respondOK(c, gin.H{"isOk": false, "addr": addr})
		return
	}
	_ = conn.Close()
	respondOK(c, gin.H{"isOk": true, "addr": addr})
}

// ==================== Settings Language / XFF Prompt ====================

func handleSettingsLangSwitch(c *gin.Context) {
	adminId := currentAdminID(c)
	langCode := configloaders.FindAdminLang(adminId)
	if langCode == "" || langCode == "zh-cn" {
		langCode = "en-us"
	} else {
		langCode = "zh-cn"
	}
	configloaders.UpdateAdminLang(adminId, langCode)
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	if _, err := rpcClient.AdminRPC().UpdateAdminLang(adminRPCContext(c, rpcClient), &pb.UpdateAdminLangRequest{LangCode: langCode}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"langCode": langCode})
}

func handleSecurityDismissXFFPrompt(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	helpers.DisableXFFPrompt()
	respondOK(c, gin.H{"ok": true})
}

// ==================== WAF Upgrade Template ====================

func handleWAFUpgradeTemplate(c *gin.Context) {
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
	policy, err := dao.SharedHTTPFirewallPolicyDAO.FindEnabledHTTPFirewallPolicyConfig(ctx, policyId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if policy == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到 WAF 策略")
		return
	}
	templatePolicy := firewallconfigs.HTTPFirewallTemplate()
	if templatePolicy.Inbound != nil {
		for _, group := range templatePolicy.Inbound.Groups {
			if len(group.Code) == 0 {
				continue
			}
			oldGroup := policy.FindRuleGroupWithCode(group.Code)
			if oldGroup == nil {
				createGroupResp, err := rpcClient.HTTPFirewallRuleGroupRPC().CreateHTTPFirewallRuleGroup(ctx, &pb.CreateHTTPFirewallRuleGroupRequest{
					IsOn: true, Name: group.Name, Code: group.Code, Description: group.Description,
				})
				if err != nil {
					respondRPCError(c, err)
					return
				}
				groupId := createGroupResp.FirewallRuleGroupId
				policy.Inbound.GroupRefs = append(policy.Inbound.GroupRefs, &firewallconfigs.HTTPFirewallRuleGroupRef{
					IsOn: true, GroupId: groupId,
				})
				for _, set := range group.Sets {
					setJSON, err := json.Marshal(set)
					if err != nil {
						respondRPCError(c, err)
						return
					}
					if _, err = rpcClient.HTTPFirewallRuleGroupRPC().AddHTTPFirewallRuleGroupSet(ctx, &pb.AddHTTPFirewallRuleGroupSetRequest{
						FirewallRuleGroupId: groupId, FirewallRuleSetConfigJSON: setJSON,
					}); err != nil {
						respondRPCError(c, err)
						return
					}
				}
				continue
			}
			for _, set := range group.Sets {
				if len(set.Code) == 0 {
					continue
				}
				if oldGroup.FindRuleSetWithCode(set.Code) == nil {
					setJSON, err := json.Marshal(set)
					if err != nil {
						respondRPCError(c, err)
						return
					}
					if _, err = rpcClient.HTTPFirewallRuleGroupRPC().AddHTTPFirewallRuleGroupSet(ctx, &pb.AddHTTPFirewallRuleGroupSetRequest{
						FirewallRuleGroupId: oldGroup.Id, FirewallRuleSetConfigJSON: setJSON,
					}); err != nil {
						respondRPCError(c, err)
						return
					}
				}
			}
		}
	}
	inboundJSON, err := policy.InboundJSON()
	if err != nil {
		respondRPCError(c, err)
		return
	}
	outboundJSON, err := policy.OutboundJSON()
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if _, err = rpcClient.HTTPFirewallPolicyRPC().UpdateHTTPFirewallPolicyGroups(ctx, &pb.UpdateHTTPFirewallPolicyGroupsRequest{
		HttpFirewallPolicyId: policyId, InboundJSON: inboundJSON, OutboundJSON: outboundJSON,
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}
