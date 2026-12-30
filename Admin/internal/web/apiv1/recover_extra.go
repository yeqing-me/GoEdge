// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/configs"
	teaconst "github.com/TeaOSLab/EdgeAdmin/internal/const"
	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeCommon/pkg/configutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
	"github.com/gin-gonic/gin"
	"github.com/iwind/TeaGo/Tea"
)

func newRecoverRPCClient(protocol string, host string, port string, nodeId string, nodeSecret string) (*rpc.RPCClient, error) {
	return rpc.NewRPCClient(&configs.APIConfig{
		RPCEndpoints: []string{strings.TrimSpace(protocol) + "://" + configutils.QuoteIP(strings.TrimSpace(host)) + ":" + strings.TrimSpace(port)},
		NodeId:       nodeId,
		Secret:       nodeSecret,
	}, false)
}

func handleRecoverValidateAPI(c *gin.Context) {
	if !teaconst.IsRecoverMode {
		respondError(c, http.StatusForbidden, errorCodeForbidden, "当前系统未处于恢复模式")
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	protocol := stringValue(body["protocol"])
	if protocol == "" {
		protocol = "http"
	}
	host := strings.TrimSpace(stringValue(body["host"]))
	port := strings.TrimSpace(stringValue(body["port"]))
	nodeId := strings.Trim(stringValue(body["nodeId"]), "\"' ")
	nodeSecret := strings.Trim(stringValue(body["nodeSecret"]), "\"' ")
	if host == "" || port == "" || nodeId == "" || nodeSecret == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请完整填写节点协议, 主机地址, 服务端口, nodeId 和 secret")
		return
	}
	client, err := newRecoverRPCClient(protocol, host, port, nodeId, nodeSecret)
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "测试 API 节点失败: "+err.Error())
		return
	}
	defer func() {
		_ = client.Close()
	}()
	ctx := client.Context(0)
	if _, err = client.APINodeRPC().FindCurrentAPINodeVersion(client.APIContext(0), &pb.FindCurrentAPINodeVersionRequest{}); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "无法连接此 API 节点: "+err.Error())
		return
	}
	nodesResp, err := client.APINodeRPC().FindAllEnabledAPINodes(ctx, &pb.FindAllEnabledAPINodesRequest{})
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "获取 API 节点列表失败: "+err.Error())
		return
	}
	hosts, err := collectAPINodeHosts(nodesResp.ApiNodes)
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, err.Error())
		return
	}
	respondOK(c, gin.H{"apiNode": gin.H{
		"protocol": protocol, "host": host, "port": port,
		"nodeId": nodeId, "nodeSecret": nodeSecret, "hosts": hosts,
	}})
}

func handleRecoverUpdateHosts(c *gin.Context) {
	if !teaconst.IsRecoverMode {
		respondError(c, http.StatusForbidden, errorCodeForbidden, "当前系统未处于恢复模式")
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	protocol := stringValue(body["protocol"])
	if protocol == "" {
		protocol = "http"
	}
	host := strings.TrimSpace(stringValue(body["host"]))
	port := strings.TrimSpace(stringValue(body["port"]))
	nodeId := strings.Trim(stringValue(body["nodeId"]), "\"' ")
	nodeSecret := strings.Trim(stringValue(body["nodeSecret"]), "\"' ")
	oldHosts := stringSlice(body["oldHosts"])
	newHosts := stringSlice(body["newHosts"])
	if len(oldHosts) != len(newHosts) {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "参数配置错误, 请刷新页面后重试")
		return
	}
	client, err := newRecoverRPCClient(protocol, host, port, nodeId, nodeSecret)
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "测试 API 节点失败: "+err.Error())
		return
	}
	defer func() {
		_ = client.Close()
	}()
	ctx := client.Context(0)
	if _, err = client.APINodeRPC().FindCurrentAPINodeVersion(ctx, &pb.FindCurrentAPINodeVersionRequest{}); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "无法连接此 API 节点: "+err.Error())
		return
	}
	tokensResp, err := client.APITokenRPC().FindAllEnabledAPITokens(ctx, &pb.FindAllEnabledAPITokensRequest{Role: "admin"})
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "读取管理员令牌失败: "+err.Error())
		return
	}
	if len(tokensResp.ApiTokens) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "数据库中没有管理员令牌信息, 请确认数据是否完整")
		return
	}
	adminToken := tokensResp.ApiTokens[0]
	nodesResp, err := client.APINodeRPC().FindAllEnabledAPINodes(ctx, &pb.FindAllEnabledAPINodesRequest{})
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "获取 API 节点列表失败: "+err.Error())
		return
	}
	endpoints := []string{}
	addEndpoint := func(addr string) {
		if addr == "" {
			return
		}
		for _, existing := range endpoints {
			if existing == addr {
				return
			}
		}
		endpoints = append(endpoints, addr)
	}
	for _, node := range nodesResp.ApiNodes {
		if !node.IsOn {
			continue
		}
		httpJSON := replaceHostJSON(node.HttpJSON, oldHosts, newHosts)
		httpsJSON := replaceHostJSON(node.HttpsJSON, oldHosts, newHosts)
		restHTTPJSON := replaceHostJSON(node.RestHTTPJSON, oldHosts, newHosts)
		restHTTPSJSON := replaceHostJSON(node.RestHTTPSJSON, oldHosts, newHosts)
		accessAddrsJSON := replaceHostJSON(node.AccessAddrsJSON, oldHosts, newHosts)
		if len(accessAddrsJSON) > 0 {
			var addrs []*serverconfigs.NetworkAddressConfig
			if err = json.Unmarshal(accessAddrsJSON, &addrs); err != nil {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "读取节点访问地址失败: "+err.Error())
				return
			}
			for _, addr := range addrs {
				if err := addr.Init(); err != nil {
					continue
				}
				for _, fullAddr := range addr.FullAddresses() {
					addEndpoint(fullAddr)
				}
			}
		}
		if _, err = client.APINodeRPC().UpdateAPINode(ctx, &pb.UpdateAPINodeRequest{
			ApiNodeId:       node.Id,
			Name:            node.Name,
			Description:     node.Description,
			HttpJSON:        httpJSON,
			HttpsJSON:       httpsJSON,
			AccessAddrsJSON: accessAddrsJSON,
			IsOn:            node.IsOn,
			RestIsOn:        node.RestIsOn,
			RestHTTPJSON:    restHTTPJSON,
			RestHTTPSJSON:   restHTTPSJSON,
			IsPrimary:       node.IsPrimary,
		}); err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "保存 API 节点信息失败: "+err.Error())
			return
		}
	}
	if len(endpoints) == 0 {
		endpoints = append(endpoints, protocol+"://"+configutils.QuoteIP(host)+":"+port)
	}
	apiConfig := &configs.APIConfig{
		RPCEndpoints: endpoints,
		NodeId:       adminToken.NodeId,
		Secret:       adminToken.Secret,
	}
	if err := apiConfig.WriteFile(Tea.Root + "/configs/" + configs.ConfigFileName); err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "保存 configs/"+configs.ConfigFileName+" 失败: "+err.Error())
		return
	}
	if sharedClient, err := rpc.SharedRPC(); err == nil {
		if err := sharedClient.UpdateConfig(apiConfig); err != nil {
			respondError(c, http.StatusInternalServerError, errorCodeInternal, "修改 API 配置失败: "+err.Error())
			return
		}
	}
	teaconst.IsRecoverMode = false
	respondOK(c, gin.H{"ok": true})
}
