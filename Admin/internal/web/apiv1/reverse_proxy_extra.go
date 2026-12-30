// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
	"github.com/gin-gonic/gin"
)

func loadReverseProxyMap(rpcClient *rpc.RPCClient, c *gin.Context, rpId int64) (map[string]any, error) {
	resp, err := rpcClient.ReverseProxyRPC().FindEnabledReverseProxyConfig(adminRPCContext(c, rpcClient), &pb.FindEnabledReverseProxyConfigRequest{ReverseProxyId: rpId})
	if err != nil {
		return nil, err
	}
	return parseJSONMap(resp.ReverseProxyJSON), nil
}

func originListFromConfig(cfg map[string]any, key string) []gin.H {
	items := []gin.H{}
	rawList, _ := cfg[key].([]any)
	for _, raw := range rawList {
		m, _ := raw.(map[string]any)
		if m == nil {
			continue
		}
		addrMap := parseJSONMap(jsonBytes(m["addr"], nil))
		items = append(items, gin.H{
			"id":           int64Number(m["id"]),
			"isOn":         boolValue(m["isOn"]),
			"name":         stringValue(m["name"]),
			"description":  stringValue(m["description"]),
			"weight":       int64Number(m["weight"]),
			"protocol":     stringValue(addrMap["protocol"]),
			"host":         stringValue(addrMap["host"]),
			"portRange":    stringValue(addrMap["portRange"]),
			"domains":      stringSlice(m["domains"]),
			"requestHost":  stringValue(m["requestHost"]),
			"followPort":   boolValue(m["followPort"]),
			"http2Enabled": boolValue(m["http2Enabled"]),
			"maxConns":     int64Number(m["maxConns"]),
			"maxIdleConns": int64Number(m["maxIdleConns"]),
			"connTimeout":  m["connTimeout"],
			"readTimeout":  m["readTimeout"],
			"idleTimeout":  m["idleTimeout"],
		})
	}
	return items
}

func handleReverseProxyOriginsList(c *gin.Context) {
	rpId, ok := parseInt64Param(c, "reverseProxyId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	cfg, err := loadReverseProxyMap(rpcClient, c, rpId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{
		"reverseProxyId": rpId,
		"primaryOrigins": originListFromConfig(cfg, "primaryOrigins"),
		"backupOrigins":  originListFromConfig(cfg, "backupOrigins"),
	})
}

func handleReverseProxyOriginCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	rpId, ok := parseInt64Param(c, "reverseProxyId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	addr := strings.TrimSpace(stringValue(body["addr"]))
	if addr == "" {
		host := strings.TrimSpace(stringValue(body["host"]))
		port := strings.TrimSpace(stringValue(body["portRange"]))
		if port == "" {
			port = strings.TrimSpace(stringValue(body["port"]))
		}
		addr = host
		if port != "" && host != "" {
			addr = host + ":" + port
		}
	}
	if addr == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入源站地址")
		return
	}
	host, port, proto := parseOriginAddress(addr, stringValue(body["protocol"]))
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	originResp, err := rpcClient.OriginRPC().CreateOrigin(ctx, &pb.CreateOriginRequest{
		Name:         strings.TrimSpace(stringValue(body["name"])),
		Description:  strings.TrimSpace(stringValue(body["description"])),
		Weight:       int32(int64Number(body["weight"])),
		IsOn:         true,
		Domains:      stringSlice(body["domains"]),
		Host:         strings.TrimSpace(stringValue(body["requestHost"])),
		FollowPort:   boolValue(body["followPort"]),
		Http2Enabled: boolValue(body["http2Enabled"]),
		MaxConns:     int32(int64Number(body["maxConns"])),
		MaxIdleConns: int32(int64Number(body["maxIdleConns"])),
		Addr: &pb.NetworkAddress{
			Protocol:  proto,
			Host:      host,
			PortRange: port,
		},
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	cfg, err := loadReverseProxyMap(rpcClient, c, rpId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	originsType := strings.TrimSpace(stringValue(body["type"]))
	if originsType != "backup" {
		originsType = "primary"
	}
	var refs = []*serverconfigs.OriginRef{}
	refKey := "primaryOriginRefs"
	updateFn := func(refsJSON []byte) error {
		_, e := rpcClient.ReverseProxyRPC().UpdateReverseProxyPrimaryOrigins(ctx, &pb.UpdateReverseProxyPrimaryOriginsRequest{ReverseProxyId: rpId, OriginsJSON: refsJSON})
		return e
	}
	if originsType == "backup" {
		refKey = "backupOriginRefs"
		updateFn = func(refsJSON []byte) error {
			_, e := rpcClient.ReverseProxyRPC().UpdateReverseProxyBackupOrigins(ctx, &pb.UpdateReverseProxyBackupOriginsRequest{ReverseProxyId: rpId, OriginsJSON: refsJSON})
			return e
		}
	}
	if raw, ok := cfg[refKey]; ok {
		if b, err := json.Marshal(raw); err == nil {
			_ = json.Unmarshal(b, &refs)
		}
	}
	refs = append(refs, &serverconfigs.OriginRef{IsOn: true, OriginId: originResp.OriginId})
	refsJSON, _ := json.Marshal(refs)
	if err := updateFn(refsJSON); err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "添加源站 #"+strconv.FormatInt(originResp.OriginId, 10))
	respondOK(c, gin.H{"id": originResp.OriginId, "originId": originResp.OriginId})
}

func handleReverseProxyOriginUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	_, ok := parseInt64Param(c, "reverseProxyId")
	if !ok {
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
	ctx := adminRPCContext(c, rpcClient)
	existingResp, err := rpcClient.OriginRPC().FindEnabledOriginConfig(ctx, &pb.FindEnabledOriginConfigRequest{OriginId: originId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	existing := parseJSONMap(existingResp.OriginJSON)
	addrMap := parseJSONMap(jsonBytes(existing["addr"], nil))
	var addr = strings.TrimSpace(stringValue(body["addr"]))
	if addr == "" && (existing["addr"] != nil) {
		host := stringValue(addrMap["host"])
		port := stringValue(addrMap["portRange"])
		proto := stringValue(addrMap["protocol"])
		if col := strings.Index(port, ","); col >= 0 {
			port = port[:col]
		}
		if host != "" {
			addr = host
			if port != "" {
				addr = host + ":" + port
			}
			if proto != "" {
				addr = proto + "://" + addr
			}
		}
	}
	if addr == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入源站地址")
		return
	}
	host, port, proto := parseOriginAddress(addr, stringValue(body["protocol"]))
	name := stringValue(body["name"])
	if _, exists := body["name"]; !exists {
		name = stringValue(existing["name"])
	}
	description := stringValue(body["description"])
	if _, exists := body["description"]; !exists {
		description = stringValue(existing["description"])
	}
	weight := int32(int64Number(body["weight"]))
	if _, exists := body["weight"]; !exists {
		weight = int32(int64Number(existing["weight"]))
	}
	requestHost := stringValue(body["requestHost"])
	if _, exists := body["requestHost"]; !exists {
		requestHost = stringValue(existing["requestHost"])
	}
	if requestHost == "" {
		requestHost = stringValue(existing["host"])
	}
	if _, exists := body["host"]; exists && stringValue(body["requestHost"]) == "" {
		requestHost = stringValue(existing["requestHost"])
	}
	isOn := true
	if v, exists := body["isOn"]; exists {
		isOn = boolValue(v)
	} else if v, exists := existing["isOn"]; exists {
		isOn = boolValue(v)
	}
	domains := stringSlice(existing["domains"])
	if _, exists := body["domains"]; exists {
		domains = stringSlice(body["domains"])
	}
	followPort := boolValue(existing["followPort"])
	if v, exists := body["followPort"]; exists {
		followPort = boolValue(v)
	}
	http2Enabled := boolValue(existing["http2Enabled"])
	if v, exists := body["http2Enabled"]; exists {
		http2Enabled = boolValue(v)
	}
	maxConns := int32(int64Number(existing["maxConns"]))
	if v, exists := body["maxConns"]; exists {
		maxConns = int32(int64Number(v))
	}
	maxIdleConns := int32(int64Number(existing["maxIdleConns"]))
	if v, exists := body["maxIdleConns"]; exists {
		maxIdleConns = int32(int64Number(v))
	}
	_, err = rpcClient.OriginRPC().UpdateOrigin(ctx, &pb.UpdateOriginRequest{
		OriginId:        originId,
		Name:            name,
		Description:     description,
		Weight:          weight,
		IsOn:            isOn,
		Domains:         domains,
		Host:            requestHost,
		FollowPort:      followPort,
		Http2Enabled:    http2Enabled,
		MaxConns:        maxConns,
		MaxIdleConns:    maxIdleConns,
		ConnTimeoutJSON: jsonBytes(existing["connTimeout"], nil),
		ReadTimeoutJSON: jsonBytes(existing["readTimeout"], nil),
		IdleTimeoutJSON: jsonBytes(existing["idleTimeout"], nil),
		Addr:            &pb.NetworkAddress{Protocol: proto, Host: host, PortRange: port},
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改源站 #"+strconv.FormatInt(originId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleReverseProxyOriginUpdateIsOn(c *gin.Context) {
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

func handleReverseProxyOriginDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	rpId, ok := parseInt64Param(c, "reverseProxyId")
	if !ok {
		return
	}
	originId, ok := parseInt64Param(c, "originId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	cfg, err := loadReverseProxyMap(rpcClient, c, rpId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	removeFromKey := func(refKey string, listKey string) error {
		var refs = []*serverconfigs.OriginRef{}
		if raw, ok := cfg[refKey]; ok {
			if b, err := json.Marshal(raw); err == nil {
				_ = json.Unmarshal(b, &refs)
			}
		}
		remaining := make([]*serverconfigs.OriginRef, 0, len(refs))
		for _, ref := range refs {
			if ref.OriginId != originId {
				remaining = append(remaining, ref)
			}
		}
		refsJSON, _ := json.Marshal(remaining)
		if listKey == "backup" {
			_, e := rpcClient.ReverseProxyRPC().UpdateReverseProxyBackupOrigins(ctx, &pb.UpdateReverseProxyBackupOriginsRequest{ReverseProxyId: rpId, OriginsJSON: refsJSON})
			return e
		}
		_, e := rpcClient.ReverseProxyRPC().UpdateReverseProxyPrimaryOrigins(ctx, &pb.UpdateReverseProxyPrimaryOriginsRequest{ReverseProxyId: rpId, OriginsJSON: refsJSON})
		return e
	}
	if err := removeFromKey("primaryOriginRefs", "primary"); err != nil {
		respondRPCError(c, err)
		return
	}
	if err := removeFromKey("backupOriginRefs", "backup"); err != nil {
		respondRPCError(c, err)
		return
	}
	_, _ = rpcClient.OriginRPC().UpdateOriginIsOn(ctx, &pb.UpdateOriginIsOnRequest{OriginId: originId, IsOn: false})
	respondOK(c, gin.H{"ok": true})
}
