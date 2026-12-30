// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
)

func handleServerGroupDetail(c *gin.Context) {
	groupId, ok := parseInt64Param(c, "groupId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	resp, err := rpcClient.ServerGroupRPC().FindEnabledServerGroup(ctx, &pb.FindEnabledServerGroupRequest{ServerGroupId: groupId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.ServerGroup == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到网站分组")
		return
	}
	var g = resp.ServerGroup
	var countServers int64
	if r, e := rpcClient.ServerRPC().CountAllEnabledServersWithServerGroupId(ctx, &pb.CountAllEnabledServersWithServerGroupIdRequest{ServerGroupId: groupId}); e == nil && r != nil {
		countServers = r.Count
	}
	var info gin.H = gin.H{}
	if r, e := rpcClient.ServerGroupRPC().FindEnabledServerGroupConfigInfo(ctx, &pb.FindEnabledServerGroupConfigInfoRequest{ServerGroupId: groupId}); e == nil && r != nil {
		info = gin.H{
			"hasHTTPReverseProxy":      r.HasHTTPReverseProxy,
			"hasTCPReverseProxy":       r.HasTCPReverseProxy,
			"hasUDPReverseProxy":       r.HasUDPReverseProxy,
			"hasRootConfig":            r.HasRootConfig,
			"hasWAFConfig":             r.HasWAFConfig,
			"hasCacheConfig":           r.HasCacheConfig,
			"hasCharsetConfig":         r.HasCharsetConfig,
			"hasStatConfig":            r.HasStatConfig,
			"hasCompressionConfig":     r.HasCompressionConfig,
			"hasRequestHeadersConfig":  r.HasRequestHeadersConfig,
			"hasResponseHeadersConfig": r.HasResponseHeadersConfig,
			"hasWebsocketConfig":       r.HasWebsocketConfig,
			"hasWebPConfig":            r.HasWebPConfig,
			"hasAccessLogConfig":       r.HasAccessLogConfig,
			"hasRemoteAddrConfig":      r.HasRemoteAddrConfig,
			"hasPagesConfig":           r.HasPagesConfig,
			"hasRequestLimitConfig":    r.HasRequestLimitConfig,
		}
	}
	respondOK(c, gin.H{
		"id":           g.Id,
		"name":         g.Name,
		"countServers": countServers,
		"configInfo":   info,
	})
}

func handleServerGroupReverseProxyGet(c *gin.Context) {
	groupId, ok := parseInt64Param(c, "groupId")
	if !ok {
		return
	}
	protocol := strings.TrimSpace(c.Param("protocol"))
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	var rpJSON, refJSON []byte
	var err error
	switch protocol {
	case "http":
		resp, e := rpcClient.ServerGroupRPC().FindAndInitServerGroupHTTPReverseProxyConfig(ctx, &pb.FindAndInitServerGroupHTTPReverseProxyConfigRequest{ServerGroupId: groupId})
		if e != nil {
			respondRPCError(c, e)
			return
		}
		rpJSON, refJSON = resp.ReverseProxyJSON, resp.ReverseProxyRefJSON
	case "tcp":
		resp, e := rpcClient.ServerGroupRPC().FindAndInitServerGroupTCPReverseProxyConfig(ctx, &pb.FindAndInitServerGroupTCPReverseProxyConfigRequest{ServerGroupId: groupId})
		if e != nil {
			respondRPCError(c, e)
			return
		}
		rpJSON, refJSON = resp.ReverseProxyJSON, resp.ReverseProxyRefJSON
	case "udp":
		resp, e := rpcClient.ServerGroupRPC().FindAndInitServerGroupUDPReverseProxyConfig(ctx, &pb.FindAndInitServerGroupUDPReverseProxyConfigRequest{ServerGroupId: groupId})
		if e != nil {
			respondRPCError(c, e)
			return
		}
		rpJSON, refJSON = resp.ReverseProxyJSON, resp.ReverseProxyRefJSON
	default:
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "无效的协议类型")
		return
	}
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{
		"protocol":        protocol,
		"reverseProxy":    parseJSONMap(rpJSON),
		"reverseProxyRef": parseJSONMap(refJSON),
	})
}

func handleServerGroupReverseProxyUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	groupId, ok := parseInt64Param(c, "groupId")
	if !ok {
		return
	}
	protocol := strings.TrimSpace(c.Param("protocol"))
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	var refJSON = jsonBytes(body["reverseProxyRef"], nil)
	var err error
	switch protocol {
	case "http":
		_, err = rpcClient.ServerGroupRPC().UpdateServerGroupHTTPReverseProxy(ctx, &pb.UpdateServerGroupHTTPReverseProxyRequest{ServerGroupId: groupId, ReverseProxyJSON: refJSON})
	case "tcp":
		_, err = rpcClient.ServerGroupRPC().UpdateServerGroupTCPReverseProxy(ctx, &pb.UpdateServerGroupTCPReverseProxyRequest{ServerGroupId: groupId, ReverseProxyJSON: refJSON})
	case "udp":
		_, err = rpcClient.ServerGroupRPC().UpdateServerGroupUDPReverseProxy(ctx, &pb.UpdateServerGroupUDPReverseProxyRequest{ServerGroupId: groupId, ReverseProxyJSON: refJSON})
	default:
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "无效的协议类型")
		return
	}
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if raw, ok := body["reverseProxy"]; ok {
		if rpMap, ok := raw.(map[string]any); ok {
			if rpId := int64Number(rpMap["id"]); rpId > 0 {
				if e := updateReverseProxySettings(rpcClient, c, rpId, rpMap); e != nil {
					respondRPCError(c, e)
					return
				}
			}
		}
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改网站分组反向代理 #"+strconv.FormatInt(groupId, 10))
	respondOK(c, gin.H{"ok": true})
}
