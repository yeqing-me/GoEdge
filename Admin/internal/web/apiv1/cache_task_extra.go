// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"net/http"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
)

func loadWebJSON(rpcClient *rpc.RPCClient, c *gin.Context, ownerKind string, ownerId int64) ([]byte, error) {
	ctx := adminRPCContext(c, rpcClient)
	switch ownerKind {
	case webOwnerServer:
		resp, err := rpcClient.ServerRPC().FindAndInitServerWebConfig(ctx, &pb.FindAndInitServerWebConfigRequest{ServerId: ownerId})
		if err != nil {
			return nil, err
		}
		return resp.WebJSON, nil
	case webOwnerGroup:
		resp, err := rpcClient.ServerGroupRPC().FindAndInitServerGroupWebConfig(ctx, &pb.FindAndInitServerGroupWebConfigRequest{ServerGroupId: ownerId})
		if err != nil {
			return nil, err
		}
		return resp.WebJSON, nil
	case webOwnerLocation:
		resp, err := rpcClient.HTTPLocationRPC().FindAndInitHTTPLocationWebConfig(ctx, &pb.FindAndInitHTTPLocationWebConfigRequest{LocationId: ownerId})
		if err != nil {
			return nil, err
		}
		return resp.WebJSON, nil
	}
	return nil, nil
}

func isWebCacheEnabled(rpcClient *rpc.RPCClient, c *gin.Context, ownerKind string, ownerId int64) (bool, error) {
	webJSON, err := loadWebJSON(rpcClient, c, ownerKind, ownerId)
	if err != nil {
		return false, err
	}
	cfg := parseJSONMap(webJSON)
	cacheMap, ok := cfg["cache"].(map[string]any)
	if !ok || len(cacheMap) == 0 {
		return false, nil
	}
	return boolValue(cacheMap["isOn"]), nil
}

func submitCacheTask(c *gin.Context, rpcClient *rpc.RPCClient, taskType string, keyType string, keys []string) {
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
		Type: taskType, KeyType: keyType, Keys: keys,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"submitted": true, "taskId": resp.HttpCacheTaskId})
}

func handleServerCacheTask(taskType string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		serverId, ok := parseInt64Param(c, "serverId")
		if !ok {
			return
		}
		body, ok := bindJSONMap(c)
		if !ok {
			return
		}
		keys := uniqueNonEmptyStrings(stringSlice(body["keys"]))
		if len(keys) == 0 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入要处理的 URL 列表")
			return
		}
		rpcClient, ok := getRPC(c)
		if !ok {
			return
		}
		resp, err := rpcClient.ServerRPC().FindEnabledServer(adminRPCContext(c, rpcClient), &pb.FindEnabledServerRequest{ServerId: serverId})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		if resp.Server == nil {
			respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到网站服务")
			return
		}
		cacheOn, err := isWebCacheEnabled(rpcClient, c, webOwnerServer, serverId)
		if err != nil {
			respondRPCError(c, err)
			return
		}
		if !cacheOn {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "当前没有开启缓存")
			return
		}
		keyType := "key"
		if taskType == "purge" && strings.TrimSpace(stringValue(body["keyType"])) == "prefix" {
			keyType = "prefix"
		}
		submitCacheTask(c, rpcClient, taskType, keyType, keys)
	}
}

func handleGroupCacheTask(taskType string) gin.HandlerFunc {
	return func(c *gin.Context) {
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
		keys := uniqueNonEmptyStrings(stringSlice(body["keys"]))
		if len(keys) == 0 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入要处理的 URL 列表")
			return
		}
		rpcClient, ok := getRPC(c)
		if !ok {
			return
		}
		resp, err := rpcClient.ServerGroupRPC().FindEnabledServerGroup(adminRPCContext(c, rpcClient), &pb.FindEnabledServerGroupRequest{ServerGroupId: groupId})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		if resp.ServerGroup == nil {
			respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到网站分组")
			return
		}
		cacheOn, err := isWebCacheEnabled(rpcClient, c, webOwnerGroup, groupId)
		if err != nil {
			respondRPCError(c, err)
			return
		}
		if !cacheOn {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "当前分组没有开启缓存")
			return
		}
		keyType := "key"
		if taskType == "purge" && strings.TrimSpace(stringValue(body["keyType"])) == "prefix" {
			keyType = "prefix"
		}
		submitCacheTask(c, rpcClient, taskType, keyType, keys)
	}
}
