// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"net/http"

	"github.com/TeaOSLab/EdgeAdmin/internal/configloaders"
	"github.com/TeaOSLab/EdgeCommon/pkg/nodeconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
)

func handleMessagesList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.MessageRPC().CountUnreadMessages(ctx, &pb.CountUnreadMessagesRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	listResp, err := rpcClient.MessageRPC().ListUnreadMessages(ctx, &pb.ListUnreadMessagesRequest{
		Offset: offset,
		Size:   size,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	for _, msg := range listResp.Messages {
		var cluster any = nil
		if msg.NodeCluster != nil {
			cluster = gin.H{"id": msg.NodeCluster.Id, "name": msg.NodeCluster.Name}
		}
		var node any = nil
		if msg.Node != nil {
			node = gin.H{"id": msg.Node.Id, "name": msg.Node.Name}
		}
		items = append(items, gin.H{
			"id":       msg.Id,
			"role":     msg.Role,
			"isRead":   msg.IsRead,
			"body":     msg.Body,
			"level":    msg.Level,
			"datetime": timeutil.FormatTime("Y-m-d H:i:s", msg.CreatedAt),
			"params":   string(msg.ParamsJSON),
			"type":     msg.Type,
			"cluster":  cluster,
			"node":     node,
		})
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleMessagesBadge(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var adminId = currentAdminID(c)

	var unreadMessages int64 = 0
	if resp, err := rpcClient.MessageRPC().CountUnreadMessages(ctx, &pb.CountUnreadMessagesRequest{}); err == nil && resp != nil {
		unreadMessages = resp.Count
	}

	var unreadNodeLogs int64 = 0
	if configloaders.AllowModule(adminId, configloaders.AdminModuleCodeNode) {
		if resp, err := rpcClient.NodeLogRPC().CountNodeLogs(ctx, &pb.CountNodeLogsRequest{
			Role:     nodeconfigs.NodeRoleNode,
			IsUnread: true,
		}); err == nil && resp != nil {
			unreadNodeLogs = resp.Count
		}
	}

	var unreadIPItems int64 = 0
	if configloaders.AllowModule(adminId, configloaders.AdminModuleCodeServer) {
		if resp, err := rpcClient.IPItemRPC().CountAllEnabledIPItems(ctx, &pb.CountAllEnabledIPItemsRequest{Unread: true}); err == nil && resp != nil {
			unreadIPItems = resp.Count
		}
	}

	var hasNodeTasks = false
	var hasErrorNodeTasks = false
	if configloaders.AllowModule(adminId, configloaders.AdminModuleCodeNode) {
		if resp, err := rpcClient.NodeTaskRPC().ExistsNodeTasks(ctx, &pb.ExistsNodeTasksRequest{
			ExcludeTypes: []string{"ipItemChanged"},
		}); err == nil && resp != nil {
			hasNodeTasks = resp.ExistTasks
			hasErrorNodeTasks = resp.ExistError
		}
	}

	var hasDNSTasks = false
	var hasErrorDNSTasks = false
	if configloaders.AllowModule(adminId, configloaders.AdminModuleCodeDNS) {
		if resp, err := rpcClient.DNSTaskRPC().ExistsDNSTasks(ctx, &pb.ExistsDNSTasksRequest{}); err == nil && resp != nil {
			hasDNSTasks = resp.ExistTasks
			hasErrorDNSTasks = resp.ExistError
		}
	}

	respondOK(c, gin.H{
		"unreadMessages":    unreadMessages,
		"unreadNodeLogs":    unreadNodeLogs,
		"unreadIPItems":     unreadIPItems,
		"hasNodeTasks":      hasNodeTasks,
		"hasErrorNodeTasks": hasErrorNodeTasks,
		"hasDNSTasks":       hasDNSTasks,
		"hasErrorDNSTasks":  hasErrorDNSTasks,
	})
}

func handleMessagesRead(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Ids []int64 `json:"ids"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(req.Ids) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择要标记为已读的消息")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.MessageRPC().UpdateMessagesRead(adminRPCContext(c, rpcClient), &pb.UpdateMessagesReadRequest{
		MessageIds: req.Ids,
		IsRead:     true,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleMessagesReadAll(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.MessageRPC().UpdateAllMessagesRead(adminRPCContext(c, rpcClient), &pb.UpdateAllMessagesReadRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}
