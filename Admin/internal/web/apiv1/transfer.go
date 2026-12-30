// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"bytes"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/configs"
	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeCommon/pkg/configutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/messageconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

func newTransferRPCClient(protocol string, host string, port string) (*rpc.RPCClient, error) {
	config, err := configs.LoadAPIConfig()
	if err != nil {
		return nil, err
	}
	config.RPCEndpoints = []string{strings.TrimSpace(protocol) + "://" + configutils.QuoteIP(strings.TrimSpace(host)) + ":" + strings.TrimSpace(port)}
	return rpc.NewRPCClient(config, false)
}

func handleTransferValidateAPI(c *gin.Context) {
	if denyDemoMode(c) {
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
	if host == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入新的 API 节点 IP 或域名")
		return
	}
	if port == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入新的 API 节点端口")
		return
	}
	if !regexp.MustCompile(`^\d{1,5}$`).MatchString(port) {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入正确的端口")
		return
	}
	client, err := newTransferRPCClient(protocol, host, port)
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "检查 API 节点地址出错: "+err.Error())
		return
	}
	defer func() {
		_ = client.Close()
	}()
	ctx := client.Context(0)
	if _, err = client.AdminRPC().FindAdminFullname(ctx, &pb.FindAdminFullnameRequest{AdminId: currentAdminID(c)}); err != nil {
		message := "测试新 API 节点失败: " + err.Error()
		if statusErr, ok := status.FromError(err); ok && statusErr.Code() == codes.Unavailable {
			message = "无法连接新的 API 节点, 请检查 API 节点地址和端口是否正确, 防火墙或安全策略是否已正确设置. 详细原因: " + err.Error()
		}
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, message)
		return
	}
	apiNodesResp, err := client.APINodeRPC().FindAllEnabledAPINodes(ctx, &pb.FindAllEnabledAPINodesRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	hosts, err := collectAPINodeHosts(apiNodesResp.ApiNodes)
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, err.Error())
		return
	}
	respondOK(c, gin.H{"hosts": hosts})
}

func collectAPINodeHosts(apiNodes []*pb.APINode) ([]string, error) {
	hosts := []string{}
	addHost := func(h string) {
		if h == "" {
			return
		}
		for _, existing := range hosts {
			if existing == h {
				return
			}
		}
		hosts = append(hosts, h)
	}
	for _, node := range apiNodes {
		if !node.IsOn {
			continue
		}
		if len(node.HttpJSON) > 0 {
			var cfg = &serverconfigs.HTTPProtocolConfig{}
			if err := json.Unmarshal(node.HttpJSON, cfg); err != nil {
				return nil, errors.New("读取节点 HTTP 信息失败: " + err.Error())
			}
			for _, listen := range cfg.Listen {
				addHost(listen.Host)
			}
		}
		if len(node.HttpsJSON) > 0 {
			var cfg = &serverconfigs.HTTPSProtocolConfig{}
			if err := json.Unmarshal(node.HttpsJSON, cfg); err != nil {
				return nil, errors.New("读取节点 HTTPS 信息失败: " + err.Error())
			}
			for _, listen := range cfg.Listen {
				addHost(listen.Host)
			}
		}
		if len(node.RestHTTPJSON) > 0 {
			var cfg = &serverconfigs.HTTPProtocolConfig{}
			if err := json.Unmarshal(node.RestHTTPJSON, cfg); err != nil {
				return nil, errors.New("读取节点 REST HTTP 信息失败: " + err.Error())
			}
			for _, listen := range cfg.Listen {
				addHost(listen.Host)
			}
		}
		if len(node.RestHTTPSJSON) > 0 {
			var cfg = &serverconfigs.HTTPSProtocolConfig{}
			if err := json.Unmarshal(node.RestHTTPSJSON, cfg); err != nil {
				return nil, errors.New("读取节点 REST HTTPS 信息失败: " + err.Error())
			}
			for _, listen := range cfg.Listen {
				addHost(listen.Host)
			}
		}
		if len(node.AccessAddrsJSON) > 0 {
			var addrs []*serverconfigs.NetworkAddressConfig
			if err := json.Unmarshal(node.AccessAddrsJSON, &addrs); err != nil {
				return nil, errors.New("读取节点访问地址失败: " + err.Error())
			}
			for _, addr := range addrs {
				addHost(addr.Host)
			}
		}
	}
	return hosts, nil
}

func replaceHostJSON(data []byte, oldHosts []string, newHosts []string) []byte {
	if len(data) == 0 {
		return data
	}
	for index, oldHost := range oldHosts {
		if oldHost == "" || index >= len(newHosts) || newHosts[index] == "" {
			continue
		}
		data = bytes.ReplaceAll(data, []byte(`"`+oldHost+`"`), []byte(`"`+newHosts[index]+`"`))
	}
	return data
}

func handleTransferUpdateHosts(c *gin.Context) {
	if denyDemoMode(c) {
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
	oldHosts := stringSlice(body["oldHosts"])
	newHosts := stringSlice(body["newHosts"])
	if len(oldHosts) != len(newHosts) {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "参数配置错误, 请刷新页面后重试")
		return
	}
	client, err := newTransferRPCClient(protocol, host, port)
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "检查 API 节点地址出错: "+err.Error())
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
	nodesResp, err := client.APINodeRPC().FindAllEnabledAPINodes(ctx, &pb.FindAllEnabledAPINodesRequest{})
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "获取 API 节点列表失败: "+err.Error())
		return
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
				_ = addr.Init()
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
	respondOK(c, gin.H{"ok": true})
}

func handleTransferStatNodes(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeRPC().CountAllEnabledNodesMatch(adminRPCContext(c, rpcClient), &pb.CountAllEnabledNodesMatchRequest{ActiveState: 1})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"countNodes": resp.Count})
}

func handleTransferUpgradeNodes(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	protocol := stringValue(body["apiNodeProtocol"])
	if protocol == "" {
		protocol = "http"
	}
	host := strings.TrimSpace(stringValue(body["apiNodeHost"]))
	port := strings.TrimSpace(stringValue(body["apiNodePort"]))
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.NodeRPC().ListEnabledNodesMatch(ctx, &pb.ListEnabledNodesMatchRequest{ActiveState: 1, Size: 100})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	nodes := resp.Nodes
	if len(nodes) > 0 {
		messageJSON, err := json.Marshal(&messageconfigs.ChangeAPINodeMessage{
			Addr: protocol + "://" + configutils.QuoteIP(host) + ":" + port,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, node := range nodes {
			result, err := rpcClient.NodeRPC().SendCommandToNode(ctx, &pb.NodeStreamMessage{
				NodeId:         node.Id,
				TimeoutSeconds: 3,
				Code:           messageconfigs.MessageCodeChangeAPINode,
				DataJSON:       messageJSON,
			})
			if err != nil {
				respondRPCError(c, err)
				return
			}
			if !result.IsOk {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, result.Message)
				return
			}
		}
	}
	respondOK(c, gin.H{"hasNext": len(nodes) > 0, "count": len(nodes)})
}
