// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/index/loginutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/iplibrary"
	"github.com/TeaOSLab/EdgeCommon/pkg/langs/codes"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
	"github.com/iwind/TeaGo/Tea"
	timeutil "github.com/iwind/TeaGo/utils/time"
)

// ==================== UI Tips ====================

var uiTipsMutex sync.Mutex
var uiTipsCache map[string]bool

func loadUITipsLocked() map[string]bool {
	if uiTipsCache != nil {
		return uiTipsCache
	}
	uiTipsCache = map[string]bool{}
	if data, err := os.ReadFile(Tea.ConfigFile("tip.cache.json")); err == nil {
		_ = json.Unmarshal(data, &uiTipsCache)
	}
	return uiTipsCache
}

func saveUITipsLocked() {
	if data, err := json.Marshal(uiTipsCache); err == nil {
		_ = os.WriteFile(Tea.ConfigFile("tip.cache.json"), data, 0666)
	}
}

func uiTipCodeFromRequest(c *gin.Context) string {
	code := strings.TrimSpace(c.Param("code"))
	if code == "" {
		code = strings.TrimSpace(c.Query("code"))
	}
	if code == "" && c.Request.Method == http.MethodPost {
		if body, ok := bindJSONMap(c); ok {
			code = strings.TrimSpace(stringValue(body["code"]))
		}
	}
	return code
}

func handleUITipShow(c *gin.Context) {
	code := uiTipCodeFromRequest(c)
	if code == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "缺少提示代号")
		return
	}
	uiTipsMutex.Lock()
	tips := loadUITipsLocked()
	hidden := tips[code]
	uiTipsMutex.Unlock()
	respondOK(c, gin.H{"code": code, "visible": !hidden})
}

func handleUITipHide(c *gin.Context) {
	code := uiTipCodeFromRequest(c)
	if code == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "缺少提示代号")
		return
	}
	uiTipsMutex.Lock()
	tips := loadUITipsLocked()
	tips[code] = true
	saveUITipsLocked()
	uiTipsMutex.Unlock()
	respondOK(c, gin.H{"ok": true, "code": code})
}

// ==================== Options Flows ====================

func handleUsersOptions(c *gin.Context) {
	keyword := strings.TrimSpace(c.Query("keyword"))
	if keyword == "" && c.Request.Method == http.MethodPost {
		if body, ok := bindJSONMap(c); ok {
			keyword = strings.TrimSpace(stringValue(body["keyword"]))
		}
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.UserRPC().ListEnabledUsers(adminRPCContext(c, rpcClient), &pb.ListEnabledUsersRequest{
		Keyword: keyword, Offset: 0, Size: 100,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, u := range resp.Users {
		items = append(items, gin.H{
			"id": u.Id, "username": u.Username, "fullname": u.Fullname,
			"name": strings.TrimSpace(u.Fullname + "(" + u.Username + ")"),
		})
	}
	respondOK(c, gin.H{"users": items, "items": items})
}

func handleAdminsOptions(c *gin.Context) {
	keyword := strings.TrimSpace(c.Query("keyword"))
	if keyword == "" && c.Request.Method == http.MethodPost {
		if body, ok := bindJSONMap(c); ok {
			keyword = strings.TrimSpace(stringValue(body["keyword"]))
		}
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.AdminRPC().ListEnabledAdmins(adminRPCContext(c, rpcClient), &pb.ListEnabledAdminsRequest{
		Keyword: keyword, Offset: 0, Size: 100,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, a := range resp.Admins {
		items = append(items, gin.H{
			"id": a.Id, "username": a.Username, "fullname": a.Fullname,
			"name": strings.TrimSpace(a.Fullname + "(" + a.Username + ")"),
		})
	}
	respondOK(c, gin.H{"admins": items, "items": items})
}

func handleGrantsOptions(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.NodeGrantRPC().FindAllEnabledNodeGrants(adminRPCContext(c, rpcClient), &pb.FindAllEnabledNodeGrantsRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, g := range resp.NodeGrants {
		items = append(items, gin.H{"id": g.Id, "name": g.Name, "method": g.Method})
	}
	respondOK(c, gin.H{"grants": items, "items": items})
}

func handleServerGroupsOptions(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.ServerGroupRPC().FindAllEnabledServerGroups(adminRPCContext(c, rpcClient), &pb.FindAllEnabledServerGroupsRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, g := range resp.ServerGroups {
		items = append(items, gin.H{"id": g.Id, "name": g.Name})
	}
	respondOK(c, gin.H{"groups": items, "items": items})
}

func handleIPListOptions(c *gin.Context) {
	listType := strings.TrimSpace(c.Query("type"))
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	countResp, err := rpcClient.IPListRPC().CountAllEnabledIPLists(ctx, &pb.CountAllEnabledIPListsRequest{
		Type: listType, IsPublic: true,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	if countResp.Count > 0 {
		resp, err := rpcClient.IPListRPC().ListEnabledIPLists(ctx, &pb.ListEnabledIPListsRequest{
			Type: listType, IsPublic: true, Offset: 0, Size: 100,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, l := range resp.IpLists {
			var countItems int64
			if r, e := rpcClient.IPItemRPC().CountIPItemsWithListId(ctx, &pb.CountIPItemsWithListIdRequest{IpListId: l.Id}); e == nil && r != nil {
				countItems = r.Count
			}
			items = append(items, gin.H{
				"id": l.Id, "name": l.Name, "type": l.Type, "description": l.Description, "isOn": l.IsOn, "countItems": countItems,
			})
		}
	}
	respondOK(c, gin.H{"lists": items, "items": items})
}

func handleClusterNodeGroupUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	clusterId, ok := parseInt64Param(c, "clusterId")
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
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	if _, err := rpcClient.NodeGroupRPC().UpdateNodeGroup(adminRPCContext(c, rpcClient), &pb.UpdateNodeGroupRequest{
		NodeGroupId: groupId, Name: name,
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改节点分组 #"+formatInt64(clusterId))
	respondOK(c, gin.H{"id": groupId, "name": name})
}

// ==================== IP Box ====================

func handleIPBoxGet(c *gin.Context) {
	ip := strings.TrimSpace(c.Query("ip"))
	if ip == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 IP 地址")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)

	region := ""
	isp := ""
	if ipRegion := iplibrary.LookupIP(ip); ipRegion != nil && ipRegion.IsOk() {
		region = ipRegion.RegionSummary()
		isp = ipRegion.ProviderName()
	}

	ipLists := []gin.H{}
	if resp, err := rpcClient.IPListRPC().FindEnabledIPListContainsIP(ctx, &pb.FindEnabledIPListContainsIPRequest{Ip: ip}); err == nil && resp != nil {
		for _, list := range resp.IpLists {
			itemsResp, err := rpcClient.IPItemRPC().ListIPItemsWithListId(ctx, &pb.ListIPItemsWithListIdRequest{
				IpListId: list.Id, IpFrom: ip, Offset: 0, Size: 1,
			})
			if err != nil || itemsResp == nil || len(itemsResp.IpItems) == 0 {
				continue
			}
			item := itemsResp.IpItems[0]
			expiredTime := ""
			if item.ExpiredAt > 0 {
				expiredTime = timeutil.FormatTime("Y-m-d H:i:s", item.ExpiredAt)
			}
			ipLists = append(ipLists, gin.H{
				"id": list.Id, "name": list.Name, "type": list.Type,
				"itemId": item.Id, "itemExpiredTime": expiredTime,
			})
		}
	}

	publicBlackLists := []gin.H{}
	if resp, err := rpcClient.IPListRPC().ListEnabledIPLists(ctx, &pb.ListEnabledIPListsRequest{
		Type: "black", IsPublic: true, Offset: 0, Size: 20,
	}); err == nil && resp != nil {
		for _, list := range resp.IpLists {
			publicBlackLists = append(publicBlackLists, gin.H{"id": list.Id, "name": list.Name, "type": list.Type})
		}
	}

	accessLogs := []gin.H{}
Loop:
	for _, day := range []string{timeutil.Format("Ymd"), timeutil.Format("Ymd", time.Now().AddDate(0, 0, -1))} {
		partitionsResp, err := rpcClient.HTTPAccessLogRPC().FindHTTPAccessLogPartitions(ctx, &pb.FindHTTPAccessLogPartitionsRequest{Day: day})
		if err != nil || partitionsResp == nil {
			continue
		}
		for _, partition := range partitionsResp.ReversePartitions {
			logsResp, err := rpcClient.HTTPAccessLogRPC().ListHTTPAccessLogs(ctx, &pb.ListHTTPAccessLogsRequest{
				Partition: partition, Day: day, Ip: ip, Size: 20,
			})
			if err != nil || logsResp == nil || len(logsResp.HttpAccessLogs) == 0 {
				continue
			}
			for _, item := range logsResp.HttpAccessLogs {
				accessLogs = append(accessLogs, gin.H{
					"requestId": item.RequestId, "remoteAddr": item.RemoteAddr, "timeLocal": item.TimeLocal,
					"requestMethod": item.RequestMethod, "requestURI": item.RequestURI, "status": item.Status,
					"bytesSent": item.BytesSent, "requestTime": item.RequestTime, "host": item.Host,
				})
			}
			break Loop
		}
	}

	respondOK(c, gin.H{
		"ip": ip, "region": region, "isp": isp,
		"ipLists": ipLists, "publicBlackLists": publicBlackLists, "accessLogs": accessLogs,
	})
}

func handleIPBoxAdd(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	listId := int64Number(body["listId"])
	ip := strings.TrimSpace(stringValue(body["ip"]))
	if listId <= 0 || ip == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择名单并填写 IP")
		return
	}
	expiredAt := int64Number(body["expiredAt"])
	if expiredAt <= 0 {
		expiredAt = time.Now().Unix() + 86400
	}
	ipType := "ipv4"
	if strings.Contains(ip, ":") {
		ipType = "ipv6"
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.IPItemRPC().CreateIPItem(adminRPCContext(c, rpcClient), &pb.CreateIPItemRequest{
		IpListId: listId, IpFrom: ip, ExpiredAt: expiredAt, Reason: "从IPBox中加入名单", Type: ipType, EventLevel: "critical",
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": resp.IpItemId, "itemId": resp.IpItemId})
}

func handleIPBoxDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	itemId := int64Number(body["itemId"])
	if itemId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "缺少条目 ID")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	if _, err := rpcClient.IPItemRPC().DeleteIPItem(adminRPCContext(c, rpcClient), &pb.DeleteIPItemRequest{IpItemId: itemId}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleUIDownload(c *gin.Context) {
	file := strings.TrimSpace(c.Query("file"))
	if file == "" {
		file = "download.txt"
	}
	text := c.Query("text")
	if text == "" && c.Request.Method == http.MethodPost {
		if body, ok := bindJSONMap(c); ok {
			file = stringValue(body["file"])
			if file == "" {
				file = "download.txt"
			}
			text = stringValue(body["text"])
		}
	}
	c.Header("Content-Disposition", "attachment; filename=\""+strings.ReplaceAll(file, "\"", "")+"\"")
	c.Data(http.StatusOK, "application/octet-stream", []byte(text))
}

func handleAuthTicket(c *gin.Context) {
	var req struct {
		Ticket string `json:"ticket"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Ticket) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "无效的登录票据")
		return
	}
	rpcClient, err := rpc.SharedRPC()
	if err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器内部错误")
		return
	}
	resp, err := rpcClient.LoginTicketRPC().FindLoginTicketWithValue(rpcClient.Context(0), &pb.FindLoginTicketWithValueRequest{Value: strings.TrimSpace(req.Ticket)})
	if err != nil {
		respondError(c, http.StatusUnauthorized, errorCodeUnauthorized, "无效的登录票据")
		return
	}
	if resp.LoginTicket == nil || resp.LoginTicket.AdminId <= 0 {
		respondError(c, http.StatusUnauthorized, errorCodeUnauthorized, "无效的登录票据")
		return
	}
	var currentIP = loginutils.RemoteIPFromRequest(c.Request)
	if len(resp.LoginTicket.Ip) > 0 && resp.LoginTicket.Ip != currentIP {
		respondError(c, http.StatusUnauthorized, errorCodeUnauthorized, "登录票据客户端 IP 不匹配")
		return
	}
	admin, err := completeLogin(c, rpcClient, resp.LoginTicket.AdminId, false, codes.AdminLogin_LogSuccess, []any{resp.LoginTicket.AdminId})
	if err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "登录失败："+err.Error())
		return
	}
	respondOK(c, gin.H{"admin": admin})
}

// ==================== FastCGI Config ====================

func fastcgiParamsFromBody(body map[string]any) []byte {
	if v, ok := body["params"]; ok {
		return jsonBytes(v, []any{})
	}
	if v, ok := body["paramsJSON"]; ok {
		if s, isStr := v.(string); isStr {
			if strings.TrimSpace(s) == "" {
				return []byte("[]")
			}
			return []byte(s)
		}
		if b, isBytes := v.([]byte); isBytes {
			return b
		}
		return jsonBytes(v, []any{})
	}
	return []byte("[]")
}

func fastcgiReadTimeoutFromBody(body map[string]any) []byte {
	if v, ok := body["readTimeout"]; ok {
		if m, isMap := v.(map[string]any); isMap {
			return jsonBytes(m, map[string]any{"count": 0, "unit": "second"})
		}
		return jsonBytes(map[string]any{"count": int64Number(v), "unit": "second"}, nil)
	}
	if v, ok := body["readTimeoutJSON"]; ok {
		return jsonBytes(v, map[string]any{"count": 0, "unit": "second"})
	}
	return jsonBytes(map[string]any{"count": 0, "unit": "second"}, nil)
}

func validateFastcgiAddress(address string) bool {
	address = strings.TrimSpace(address)
	if address == "" {
		return false
	}
	if strings.HasPrefix(address, "unix:") || strings.HasPrefix(address, "/") || strings.HasPrefix(address, ".") {
		return len(address) > 4
	}
	host, port, err := net.SplitHostPort(address)
	if err != nil {
		return false
	}
	return host != "" && port != ""
}

func handleFastcgiConfigGet(c *gin.Context) {
	fastcgiId, ok := parseInt64Param(c, "fastcgiId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.HTTPFastcgiRPC().FindEnabledHTTPFastcgiConfig(adminRPCContext(c, rpcClient), &pb.FindEnabledHTTPFastcgiConfigRequest{HttpFastcgiId: fastcgiId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"fastcgi": parseJSONMap(resp.HttpFastcgiJSON)})
}

func handleFastcgiConfigCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	address := strings.TrimSpace(stringValue(body["address"]))
	if !validateFastcgiAddress(address) {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入正确的 Fastcgi 地址")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	rpcCtx := adminRPCContext(c, rpcClient)
	createResp, err := rpcClient.HTTPFastcgiRPC().CreateHTTPFastcgi(rpcCtx, &pb.CreateHTTPFastcgiRequest{
		IsOn:            boolValue(body["isOn"]),
		Address:         address,
		ParamsJSON:      fastcgiParamsFromBody(body),
		ReadTimeoutJSON: fastcgiReadTimeoutFromBody(body),
		PoolSize:        int32(int64Number(body["poolSize"])),
		PathInfoPattern: strings.TrimSpace(stringValue(body["pathInfoPattern"])),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	cfgResp, err := rpcClient.HTTPFastcgiRPC().FindEnabledHTTPFastcgiConfig(rpcCtx, &pb.FindEnabledHTTPFastcgiConfigRequest{HttpFastcgiId: createResp.HttpFastcgiId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": createResp.HttpFastcgiId, "fastcgi": parseJSONMap(cfgResp.HttpFastcgiJSON)})
}

func handleFastcgiConfigUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	fastcgiId, ok := parseInt64Param(c, "fastcgiId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	address := strings.TrimSpace(stringValue(body["address"]))
	if !validateFastcgiAddress(address) {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入正确的 Fastcgi 地址")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	rpcCtx := adminRPCContext(c, rpcClient)
	if _, err := rpcClient.HTTPFastcgiRPC().UpdateHTTPFastcgi(rpcCtx, &pb.UpdateHTTPFastcgiRequest{
		HttpFastcgiId:   fastcgiId,
		IsOn:            boolValue(body["isOn"]),
		Address:         address,
		ParamsJSON:      fastcgiParamsFromBody(body),
		ReadTimeoutJSON: fastcgiReadTimeoutFromBody(body),
		PoolSize:        int32(int64Number(body["poolSize"])),
		PathInfoPattern: strings.TrimSpace(stringValue(body["pathInfoPattern"])),
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	cfgResp, err := rpcClient.HTTPFastcgiRPC().FindEnabledHTTPFastcgiConfig(rpcCtx, &pb.FindEnabledHTTPFastcgiConfigRequest{HttpFastcgiId: fastcgiId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": fastcgiId, "fastcgi": parseJSONMap(cfgResp.HttpFastcgiJSON)})
}
