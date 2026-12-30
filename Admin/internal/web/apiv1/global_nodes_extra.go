// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"strings"

	"github.com/TeaOSLab/EdgeCommon/pkg/nodeconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
)

func handleGlobalNodesList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	var clusterId = parseInt64Query(c, "clusterId")
	var groupId = parseInt64Query(c, "groupId")
	var regionId = parseInt64Query(c, "regionId")
	var keyword = strings.TrimSpace(c.Query("keyword"))
	var activeState = parseInt32Query(c, "activeState")
	var installState = parseInt32Query(c, "installState")
	var level = parseInt32Query(c, "level")
	page, size, offset := parsePagination(c, 20)
	countResp, err := rpcClient.NodeRPC().CountAllEnabledNodesMatch(ctx, &pb.CountAllEnabledNodesMatchRequest{
		NodeClusterId: clusterId,
		NodeGroupId:   groupId,
		NodeRegionId:  regionId,
		Keyword:       keyword,
		ActiveState:   activeState,
		InstallState:  installState,
		Level:         level,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	if countResp.Count > 0 {
		resp, err := rpcClient.NodeRPC().ListEnabledNodesMatch(ctx, &pb.ListEnabledNodesMatchRequest{
			NodeClusterId: clusterId,
			NodeGroupId:   groupId,
			NodeRegionId:  regionId,
			Keyword:       keyword,
			ActiveState:   activeState,
			InstallState:  installState,
			Level:         level,
			Offset:        offset,
			Size:          size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, node := range resp.Nodes {
			statusObj := &nodeconfigs.NodeStatus{}
			if len(node.StatusJSON) > 0 {
				_ = json.Unmarshal(node.StatusJSON, statusObj)
			}
			ipList := []gin.H{}
			for _, addr := range node.IpAddresses {
				ipList = append(ipList, gin.H{
					"id": addr.Id, "ip": addr.Ip, "name": addr.Name,
					"canAccess": addr.CanAccess, "isOn": addr.IsOn, "isUp": addr.IsUp,
				})
			}
			clusterIdValue := int64(0)
			clusterName := ""
			if node.NodeCluster != nil {
				clusterIdValue = node.NodeCluster.Id
				clusterName = node.NodeCluster.Name
			}
			groupName := ""
			if node.NodeGroup != nil {
				groupName = node.NodeGroup.Name
			}
			regionName := ""
			if node.NodeRegion != nil {
				regionName = node.NodeRegion.Name
			}
			items = append(items, gin.H{
				"id": node.Id, "name": node.Name, "isOn": node.IsOn, "isUp": node.IsUp,
				"isInstalled": node.IsInstalled, "isActive": statusObj.IsActive,
				"level": node.Level, "cpuUsage": statusObj.CPUUsage, "memUsage": statusObj.MemoryUsage,
				"load1m": statusObj.Load1m, "version": statusObj.BuildVersion,
				"ipAddresses": ipList, "clusterId": clusterIdValue, "clusterName": clusterName,
				"groupName": groupName, "regionName": regionName, "uniqueId": node.UniqueId,
			})
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}
