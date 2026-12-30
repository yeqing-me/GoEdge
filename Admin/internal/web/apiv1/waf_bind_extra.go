// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/firewallconfigs"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
)

func loadPolicyInbound(c *gin.Context, policyId int64) (*firewallconfigs.HTTPFirewallInboundConfig, error) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return nil, nil
	}
	cfg, err := getFirewallPolicyConfigMap(rpcClient, c, policyId)
	if err != nil {
		return nil, err
	}
	inbound := &firewallconfigs.HTTPFirewallInboundConfig{IsOn: true}
	if m, ok := cfg["inbound"].(map[string]any); ok && len(m) > 0 {
		if data, err := json.Marshal(m); err == nil {
			_ = json.Unmarshal(data, inbound)
		}
	}
	return inbound, nil
}

func savePolicyInbound(c *gin.Context, policyId int64, inbound *firewallconfigs.HTTPFirewallInboundConfig) bool {
	rpcClient, ok := getRPC(c)
	if !ok {
		return false
	}
	data, err := json.Marshal(inbound)
	if err != nil {
		respondRPCError(c, err)
		return false
	}
	if _, err := rpcClient.HTTPFirewallPolicyRPC().UpdateHTTPFirewallInboundConfig(adminRPCContext(c, rpcClient), &pb.UpdateHTTPFirewallInboundConfigRequest{
		HttpFirewallPolicyId: policyId, InboundJSON: data,
	}); err != nil {
		respondRPCError(c, err)
		return false
	}
	return true
}

func selectedPublicListIds(inbound *firewallconfigs.HTTPFirewallInboundConfig) map[int64]bool {
	ids := map[int64]bool{}
	if inbound == nil {
		return ids
	}
	for _, ref := range inbound.PublicAllowListRefs {
		if ref != nil {
			ids[ref.ListId] = true
		}
	}
	for _, ref := range inbound.PublicDenyListRefs {
		if ref != nil {
			ids[ref.ListId] = true
		}
	}
	for _, ref := range inbound.PublicGreyListRefs {
		if ref != nil {
			ids[ref.ListId] = true
		}
	}
	return ids
}

func handleWAFPublicIPLists(c *gin.Context) {
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	listType := strings.TrimSpace(c.Query("type"))
	if listType == "" {
		listType = "black"
	}
	inbound, err := loadPolicyInbound(c, policyId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if inbound == nil {
		return
	}
	selected := selectedPublicListIds(inbound)
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 100)
	countResp, err := rpcClient.IPListRPC().CountAllEnabledIPLists(ctx, &pb.CountAllEnabledIPListsRequest{Type: listType, IsPublic: true})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.IPListRPC().ListEnabledIPLists(ctx, &pb.ListEnabledIPListsRequest{Type: listType, IsPublic: true, Offset: offset, Size: size})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, l := range listResp.IpLists {
			var countItems int64
			if r, e := rpcClient.IPItemRPC().CountIPItemsWithListId(ctx, &pb.CountIPItemsWithListIdRequest{IpListId: l.Id}); e == nil && r != nil {
				countItems = r.Count
			}
			items = append(items, gin.H{
				"id": l.Id, "name": l.Name, "type": l.Type, "description": l.Description,
				"countItems": countItems, "isSelected": selected[l.Id],
			})
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleWAFBindPublicIPList(c *gin.Context) {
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
	listId := int64Number(body["listId"])
	if listId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择 IP 名单")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	listResp, err := rpcClient.IPListRPC().FindEnabledIPList(adminRPCContext(c, rpcClient), &pb.FindEnabledIPListRequest{IpListId: listId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if listResp.IpList == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到 IP 名单")
		return
	}
	inbound, err := loadPolicyInbound(c, policyId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if inbound == nil {
		return
	}
	inbound.AddPublicList(listResp.IpList.Id, listResp.IpList.Type)
	if !savePolicyInbound(c, policyId, inbound) {
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "绑定公用 IP 名单 "+listResp.IpList.Name+" 到 WAF 策略 #"+strconv.FormatInt(policyId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleWAFUnbindPublicIPList(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	policyId, ok := parseInt64Param(c, "policyId")
	if !ok {
		return
	}
	listId, ok := parseInt64Param(c, "listId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	listResp, err := rpcClient.IPListRPC().FindEnabledIPList(adminRPCContext(c, rpcClient), &pb.FindEnabledIPListRequest{IpListId: listId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if listResp.IpList == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到 IP 名单")
		return
	}
	inbound, err := loadPolicyInbound(c, policyId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if inbound == nil {
		return
	}
	inbound.RemovePublicList(listResp.IpList.Id, listResp.IpList.Type)
	if !savePolicyInbound(c, policyId, inbound) {
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleIPItemAccessLogs(c *gin.Context) {
	itemId, ok := parseInt64Param(c, "itemId")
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
	day := timeutil.FormatTime("Ymd", item.CreatedAt)
	partitionsResp, err := rpcClient.HTTPAccessLogRPC().FindHTTPAccessLogPartitions(ctx, &pb.FindHTTPAccessLogPartitionsRequest{Day: day})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, partition := range partitionsResp.ReversePartitions {
		resp, err := rpcClient.HTTPAccessLogRPC().ListHTTPAccessLogs(ctx, &pb.ListHTTPAccessLogsRequest{
			Partition: partition,
			Day:       day,
			Keyword:   "ip:" + item.IpFrom + "," + item.IpTo,
			Size:      20,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, logItem := range resp.HttpAccessLogs {
			items = append(items, gin.H{
				"requestId": logItem.RequestId, "remoteAddr": logItem.RemoteAddr,
				"host": logItem.Host, "requestMethod": logItem.RequestMethod,
				"requestURI": logItem.RequestURI, "status": logItem.Status,
				"bytesSent": logItem.BytesSent, "requestTime": logItem.RequestTime,
				"timeLocal": logItem.TimeLocal, "userAgent": logItem.UserAgent,
			})
		}
		if len(items) > 0 {
			break
		}
	}
	respondOK(c, gin.H{
		"ipFrom": item.IpFrom, "ipTo": item.IpTo, "day": day, "items": items,
	})
}

func handleIPListItemsDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	ids := []int64{}
	if raw, ok := body["itemIds"].([]any); ok {
		for _, v := range raw {
			if id := int64Number(v); id > 0 {
				ids = append(ids, id)
			}
		}
	}
	if len(ids) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择要删除的 IP 条目")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	if _, err := rpcClient.IPItemRPC().DeleteIPItems(adminRPCContext(c, rpcClient), &pb.DeleteIPItemsRequest{IpItemIds: ids}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleIPListItemsDeleteCount(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	listId, ok := parseInt64Param(c, "listId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	count := int64Number(body["count"])
	if count <= 0 || count > 100000 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "count 参数错误")
		return
	}
	keyword := strings.TrimSpace(stringValue(body["keyword"]))
	eventLevel := strings.TrimSpace(stringValue(body["eventLevel"]))
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.IPItemRPC().ListIPItemsWithListId(ctx, &pb.ListIPItemsWithListIdRequest{
		IpListId: listId, Keyword: keyword, EventLevel: eventLevel, Offset: 0, Size: count,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	ids := []int64{}
	for _, item := range resp.IpItems {
		ids = append(ids, item.Id)
	}
	if len(ids) > 0 {
		if _, err := rpcClient.IPItemRPC().DeleteIPItems(ctx, &pb.DeleteIPItemsRequest{IpItemIds: ids}); err != nil {
			respondRPCError(c, err)
			return
		}
	}
	respondOK(c, gin.H{"count": len(ids)})
}

func handleIPItemsReadAll(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	if _, err := rpcClient.IPItemRPC().UpdateIPItemsRead(adminRPCContext(c, rpcClient), &pb.UpdateIPItemsReadRequest{}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}
