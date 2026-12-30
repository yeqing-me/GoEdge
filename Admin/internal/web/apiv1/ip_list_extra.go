// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/ipconfigs"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
	"github.com/tealeg/xlsx/v3"
)

func handleGlobalIPItemsList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 30)
	req := &pb.ListAllEnabledIPItemsRequest{
		Keyword:    strings.TrimSpace(c.Query("keyword")),
		Ip:         strings.TrimSpace(c.Query("ip")),
		GlobalOnly: parseBoolQuery(c, "globalOnly"),
		Unread:     parseBoolQuery(c, "unread"),
		EventLevel: strings.TrimSpace(c.Query("eventLevel")),
		ListType:   strings.TrimSpace(c.Query("listType")),
		Offset:     offset,
		Size:       size,
	}
	countResp, err := rpcClient.IPItemRPC().CountAllEnabledIPItems(ctx, &pb.CountAllEnabledIPItemsRequest{
		Keyword: req.Keyword, Ip: req.Ip, GlobalOnly: req.GlobalOnly, Unread: req.Unread,
		EventLevel: req.EventLevel, ListType: req.ListType,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.IPItemRPC().ListAllEnabledIPItems(ctx, req)
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, result := range listResp.Results {
			if result.IpItem == nil {
				continue
			}
			item := result.IpItem
			var row = gin.H{
				"id": item.Id, "value": item.Value, "ipFrom": item.IpFrom, "ipTo": item.IpTo,
				"type": item.Type, "eventLevel": item.EventLevel, "expiredAt": item.ExpiredAt,
				"reason": item.Reason, "isRead": item.IsRead, "isGlobal": item.IsGlobal,
				"listId": item.ListId, "serverId": item.ServerId, "nodeId": item.NodeId,
				"createdTime": timeutil.FormatTime("Y-m-d H:i:s", item.CreatedAt),
			}
			if result.IpList != nil {
				row["listId"] = result.IpList.Id
				row["listName"] = result.IpList.Name
				row["listType"] = result.IpList.Type
				row["isGlobal"] = result.IpList.IsGlobal
			}
			if result.Server != nil {
				row["serverName"] = result.Server.Name
			}
			if result.HttpFirewallPolicy != nil {
				row["policyId"] = result.HttpFirewallPolicy.Id
				row["policyName"] = result.HttpFirewallPolicy.Name
			}
			if item.SourceHTTPFirewallPolicy != nil {
				row["sourcePolicyName"] = item.SourceHTTPFirewallPolicy.Name
			}
			if item.SourceHTTPFirewallRuleGroup != nil {
				row["sourceGroupName"] = item.SourceHTTPFirewallRuleGroup.Name
			}
			if item.SourceHTTPFirewallRuleSet != nil {
				row["sourceSetName"] = item.SourceHTTPFirewallRuleSet.Name
			}
			if item.SourceServer != nil {
				row["sourceServerName"] = item.SourceServer.Name
			}
			if item.SourceNode != nil {
				row["sourceNodeName"] = item.SourceNode.Name
			}
			items = append(items, row)
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func ipListImportItemFromValues(values []string) *pb.CreateIPItemRequest {
	if len(values) == 0 {
		return nil
	}
	value := strings.TrimSpace(values[0])
	if value == "" || strings.EqualFold(value, "开始IP") || strings.EqualFold(value, "IP") || strings.HasPrefix(value, "#") {
		return nil
	}
	req := &pb.CreateIPItemRequest{Value: value, Type: "ipv4"}
	if strings.Contains(value, ":") {
		req.Type = "ipv6"
	}
	if len(values) > 1 {
		req.ExpiredAt = int64Number(strings.TrimSpace(values[1]))
	}
	if len(values) > 2 && strings.TrimSpace(values[2]) != "" {
		req.Type = strings.TrimSpace(values[2])
	}
	if len(values) > 3 {
		req.EventLevel = strings.TrimSpace(values[3])
	}
	if len(values) > 4 {
		req.Reason = strings.TrimSpace(values[4])
	}
	return req
}

func handleIPListImportFile(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	listId, ok := parseInt64Param(c, "listId")
	if !ok {
		return
	}
	fileHeader, err := c.FormFile("file")
	if err != nil || fileHeader == nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择要导入的文件")
		return
	}
	filename := strings.ToLower(fileHeader.Filename)
	ext := ""
	if idx := strings.LastIndex(filename, "."); idx >= 0 {
		ext = filename[idx:]
	}
	if ext != ".xlsx" && ext != ".csv" && ext != ".json" && ext != ".txt" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "不支持当前格式的文件导入")
		return
	}
	f, err := fileHeader.Open()
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "读取文件失败")
		return
	}
	data, err := io.ReadAll(f)
	_ = f.Close()
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "读取文件失败")
		return
	}
	items := []*pb.CreateIPItemRequest{}
	switch ext {
	case ".xlsx":
		workbook, openErr := xlsx.OpenBinary(data)
		if openErr != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "Excel读取错误："+openErr.Error())
			return
		}
		if len(workbook.Sheets) > 0 {
			_ = workbook.Sheets[0].ForEachRow(func(row *xlsx.Row) error {
				values := []string{}
				_ = row.ForEachCell(func(cell *xlsx.Cell) error {
					values = append(values, cell.Value)
					return nil
				})
				if req := ipListImportItemFromValues(values); req != nil {
					items = append(items, req)
				}
				return nil
			})
		}
	case ".csv":
		reader := csv.NewReader(bytes.NewBuffer(data))
		for {
			values, readErr := reader.Read()
			if readErr != nil {
				if readErr == io.EOF {
					break
				}
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "CSV读取错误："+readErr.Error())
				return
			}
			if req := ipListImportItemFromValues(values); req != nil {
				items = append(items, req)
			}
		}
	case ".json":
		var rawItems = []*pb.IPItem{}
		if err := json.Unmarshal(data, &rawItems); err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "导入失败："+err.Error())
			return
		}
		for _, raw := range rawItems {
			if raw == nil {
				continue
			}
			req := &pb.CreateIPItemRequest{Value: raw.Value, IpFrom: raw.IpFrom, IpTo: raw.IpTo, ExpiredAt: raw.ExpiredAt, Type: raw.Type, EventLevel: raw.EventLevel, Reason: raw.Reason}
			if req.Value == "" {
				req.Value = raw.IpFrom
			}
			if req.Value != "" {
				items = append(items, req)
			}
		}
	case ".txt":
		for _, line := range strings.Split(string(data), "\n") {
			line = strings.TrimSpace(line)
			if line == "" {
				continue
			}
			if req := ipListImportItemFromValues(strings.SplitN(line, ",", 5)); req != nil {
				items = append(items, req)
			}
		}
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	var count = 0
	for _, req := range items {
		req.IpListId = listId
		if req.Type == "" {
			req.Type = "ipv4"
		}
		if _, err := rpcClient.IPItemRPC().CreateIPItem(ctx, req); err != nil {
			respondRPCError(c, err)
			return
		}
		count++
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "导入IP名单 #"+strconv.FormatInt(listId, 10)+" 共 "+strconv.Itoa(count)+" 条")
	respondOK(c, gin.H{"count": count})
}

func handleIPListExportFile(c *gin.Context) {
	listId, ok := parseInt64Param(c, "listId")
	if !ok {
		return
	}
	format := strings.ToLower(strings.TrimSpace(c.Query("format")))
	if format == "" {
		format = "txt"
	}
	if format != "xlsx" && format != "csv" && format != "json" && format != "txt" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "不支持的导出格式")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	items := []*pb.IPItem{}
	var offset int64 = 0
	for {
		resp, err := rpcClient.IPItemRPC().ListIPItemsWithListId(ctx, &pb.ListIPItemsWithListIdRequest{IpListId: listId, Offset: offset, Size: 1000})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		items = append(items, resp.IpItems...)
		if len(resp.IpItems) < 1000 {
			break
		}
		offset += 1000
	}
	var data []byte
	switch format {
	case "xlsx":
		workbook := xlsx.NewFile()
		sheet, err := workbook.AddSheet("IP名单")
		if err != nil {
			respondRPCError(c, err)
			return
		}
		header := sheet.AddRow()
		for _, h := range []string{"IP/IP段", "过期时间戳", "类型", "级别", "备注"} {
			header.AddCell().SetValue(h)
		}
		for _, item := range items {
			row := sheet.AddRow()
			row.AddCell().SetValue(item.Value)
			row.AddCell().SetValue(strconv.FormatInt(item.ExpiredAt, 10))
			row.AddCell().SetValue(item.Type)
			row.AddCell().SetValue(item.EventLevel)
			row.AddCell().SetValue(item.Reason)
		}
		buf := bytes.NewBuffer(nil)
		if err := workbook.Write(buf); err != nil {
			respondRPCError(c, err)
			return
		}
		data = buf.Bytes()
	case "csv":
		buf := bytes.NewBuffer(nil)
		writer := csv.NewWriter(buf)
		_ = writer.Write([]string{"开始IP", "过期时间戳", "类型", "级别", "备注"})
		for _, item := range items {
			_ = writer.Write([]string{item.Value, strconv.FormatInt(item.ExpiredAt, 10), item.Type, item.EventLevel, item.Reason})
		}
		writer.Flush()
		data = buf.Bytes()
	case "json":
		list := []gin.H{}
		for _, item := range items {
			list = append(list, gin.H{"value": item.Value, "expiredAt": item.ExpiredAt, "type": item.Type, "eventLevel": item.EventLevel, "reason": item.Reason})
		}
		data, _ = json.Marshal(list)
	case "txt":
		var lines = []string{}
		for _, item := range items {
			lines = append(lines, item.Value+","+strconv.FormatInt(item.ExpiredAt, 10)+","+item.Type+","+item.EventLevel+","+item.Reason)
		}
		data = []byte(strings.Join(lines, "\n"))
	}
	c.Header("Content-Disposition", "attachment; filename=\"ip-list-"+strconv.FormatInt(listId, 10)+"."+format+"\"")
	c.Data(http.StatusOK, "application/octet-stream", data)
}

func handleIPListFirewallPolicies(c *gin.Context) {
	listId, ok := parseInt64Param(c, "listId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.HTTPFirewallPolicyRPC().ListEnabledHTTPFirewallPolicies(ctx, &pb.ListEnabledHTTPFirewallPoliciesRequest{Offset: 0, Size: 200})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, policy := range resp.HttpFirewallPolicies {
		inbound, _ := loadPolicyInbound(c, policy.Id)
		selected := selectedPublicListIds(inbound)
		items = append(items, gin.H{"id": policy.Id, "name": policy.Name, "isSelected": selected[listId]})
	}
	respondOK(c, gin.H{"items": items})
}

func handleIPListFirewallBind(c *gin.Context) {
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
	policyId := int64Number(body["policyId"])
	if policyId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择 WAF 策略")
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
	inbound.AddPublicList(listId, listResp.IpList.Type)
	if !savePolicyInbound(c, policyId, inbound) {
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleIPListFirewallUnbind(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	listId, ok := parseInt64Param(c, "listId")
	if !ok {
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
	inbound.RemovePublicList(listId, listResp.IpList.Type)
	if !savePolicyInbound(c, policyId, inbound) {
		return
	}
	respondOK(c, gin.H{"ok": true})
}

var _ = ipconfigs.IPListTypeBlack
