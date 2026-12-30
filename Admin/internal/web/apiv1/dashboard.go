// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"github.com/TeaOSLab/EdgeAdmin/internal/configloaders"
	teaconst "github.com/TeaOSLab/EdgeAdmin/internal/const"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/dashboard/dashboardutils"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/helpers"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
	"github.com/gin-gonic/gin"
)

type trafficStatItem struct {
	Label               string `json:"label"`
	Day                 string `json:"day"`
	Hour                string `json:"hour,omitempty"`
	Bytes               int64  `json:"bytes"`
	CachedBytes         int64  `json:"cachedBytes"`
	AttackBytes         int64  `json:"attackBytes"`
	CountRequests       int64  `json:"countRequests"`
	CountCachedRequests int64  `json:"countCachedRequests"`
	CountAttackRequests int64  `json:"countAttackRequests"`
	CountIPs            int64  `json:"countIPs,omitempty"`
}

type topDomainStatItem struct {
	ServerId      int64  `json:"serverId"`
	Domain        string `json:"domain"`
	CountRequests int64  `json:"countRequests"`
	Bytes         int64  `json:"bytes"`
}

type upgradeInfoItem struct {
	Count   int64  `json:"count"`
	Version string `json:"version"`
}

type localLowerVersionAPINodeItem struct {
	ExePath        string `json:"exePath"`
	RuntimeVersion string `json:"runtimeVersion"`
	FileVersion    string `json:"fileVersion"`
}

type dashboardResponse struct {
	DefaultNodeClusterId int64 `json:"defaultNodeClusterId"`
	CountServers         int64 `json:"countServers"`
	CountAuditingServers int64 `json:"countAuditingServers"`
	CountNodeClusters    int64 `json:"countNodeClusters"`
	CountNodes           int64 `json:"countNodes"`
	CountOfflineNodes    int64 `json:"countOfflineNodes"`
	CountUsers           int64 `json:"countUsers"`
	CountAPINodes        int64 `json:"countAPINodes"`
	CountOfflineAPINodes int64 `json:"countOfflineAPINodes"`
	CountDBNodes         int64 `json:"countDBNodes"`
	TodayTrafficBytes    int64 `json:"todayTrafficBytes"`
	TodayCountIPs        int64 `json:"todayCountIPs"`

	CountWeakAdmins          int64                         `json:"countWeakAdmins"`
	DiskUsageWarning         string                        `json:"diskUsageWarning"`
	XFFPrompt                bool                          `json:"xffPrompt"`
	CurrentVersion           string                        `json:"currentVersion"`
	NewVersion               string                        `json:"newVersion"`
	NewVersionDownloadURL    string                        `json:"newVersionDownloadURL"`
	NodeUpgradeInfo          upgradeInfoItem               `json:"nodeUpgradeInfo"`
	ApiNodeUpgradeInfo       upgradeInfoItem               `json:"apiNodeUpgradeInfo"`
	HourlyTrafficStats       []trafficStatItem             `json:"hourlyTrafficStats"`
	DailyTrafficStats        []trafficStatItem             `json:"dailyTrafficStats"`
	TopDomainStats           []topDomainStatItem           `json:"topDomainStats"`
	MetricCharts             []gin.H                       `json:"metricCharts"`
	LocalLowerVersionAPINode *localLowerVersionAPINodeItem `json:"localLowerVersionAPINode"`
	CanGoServers             bool                          `json:"canGoServers"`
	CanGoNodes               bool                          `json:"canGoNodes"`
	CanGoSettings            bool                          `json:"canGoSettings"`
	CanGoUsers               bool                          `json:"canGoUsers"`
}

func handleDashboard(c *gin.Context) {
	var adminId = currentAdminID(c)
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}

	resp, err := rpcClient.AdminRPC().ComposeAdminDashboard(rpcClient.Context(adminId), &pb.ComposeAdminDashboardRequest{
		ApiVersion: teaconst.APINodeVersion,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var diskUsageWarning = ""
	diskPath, diskUsage, diskUsagePercent, shouldWarning := dashboardutils.CheckDiskPartitions(90)
	if shouldWarning {
		diskUsageWarning = diskPath + " 磁盘使用率过高 (" +
			formatInt64(int64(diskUsagePercent)) + "%, 已用 " + formatInt64(int64(diskUsage/(1<<30))) + " GiB)"
	}

	var result = dashboardResponse{
		DefaultNodeClusterId:  resp.DefaultNodeClusterId,
		CountServers:          resp.CountServers,
		CountAuditingServers:  resp.CountAuditingServers,
		CountNodeClusters:     resp.CountNodeClusters,
		CountNodes:            resp.CountNodes,
		CountOfflineNodes:     resp.CountOfflineNodes,
		CountUsers:            resp.CountUsers,
		CountAPINodes:         resp.CountAPINodes,
		CountOfflineAPINodes:  resp.CountOfflineAPINodes,
		CountDBNodes:          resp.CountDBNodes,
		DiskUsageWarning:      diskUsageWarning,
		XFFPrompt:             helpers.ShouldShowXFFPrompt(c.Request),
		CurrentVersion:        teaconst.Version,
		NewVersion:            teaconst.NewVersionCode,
		NewVersionDownloadURL: teaconst.NewVersionDownloadURL,
		HourlyTrafficStats:    []trafficStatItem{},
		DailyTrafficStats:     []trafficStatItem{},
		TopDomainStats:        []topDomainStatItem{},
		MetricCharts:          []gin.H{},
		CanGoServers:          configloaders.AllowModule(adminId, configloaders.AdminModuleCodeServer),
		CanGoNodes:            configloaders.AllowModule(adminId, configloaders.AdminModuleCodeNode),
		CanGoSettings:         configloaders.AllowModule(adminId, configloaders.AdminModuleCodeSetting),
		CanGoUsers:            configloaders.AllowModule(adminId, configloaders.AdminModuleCodeUser),
	}

	if resp.NodeUpgradeInfo != nil {
		result.NodeUpgradeInfo = upgradeInfoItem{
			Count:   resp.NodeUpgradeInfo.CountNodes,
			Version: resp.NodeUpgradeInfo.NewVersion,
		}
	}
	if resp.ApiNodeUpgradeInfo != nil {
		result.ApiNodeUpgradeInfo = upgradeInfoItem{
			Count:   resp.ApiNodeUpgradeInfo.CountNodes,
			Version: resp.ApiNodeUpgradeInfo.NewVersion,
		}
	}

	for _, stat := range resp.HourlyTrafficStats {
		var day, hour string
		if len(stat.Hour) >= 10 {
			day = stat.Hour[4:6] + "-" + stat.Hour[6:8]
			hour = stat.Hour[8:10] + ":00"
		} else {
			hour = stat.Hour
		}
		result.HourlyTrafficStats = append(result.HourlyTrafficStats, trafficStatItem{
			Label:               hour,
			Day:                 day,
			Hour:                hour,
			Bytes:               stat.Bytes,
			CachedBytes:         stat.CachedBytes,
			AttackBytes:         stat.AttackBytes,
			CountRequests:       stat.CountRequests,
			CountCachedRequests: stat.CountCachedRequests,
			CountAttackRequests: stat.CountAttackRequests,
		})
	}

	for _, stat := range resp.DailyTrafficStats {
		var day = stat.Day
		if len(stat.Day) >= 8 {
			day = stat.Day[4:6] + "-" + stat.Day[6:8]
		}
		result.DailyTrafficStats = append(result.DailyTrafficStats, trafficStatItem{
			Label:               day,
			Day:                 day,
			Bytes:               stat.Bytes,
			CachedBytes:         stat.CachedBytes,
			AttackBytes:         stat.AttackBytes,
			CountRequests:       stat.CountRequests,
			CountCachedRequests: stat.CountCachedRequests,
			CountAttackRequests: stat.CountAttackRequests,
			CountIPs:            stat.CountIPs,
		})
	}

	if len(resp.DailyTrafficStats) > 0 {
		var lastStat = resp.DailyTrafficStats[len(resp.DailyTrafficStats)-1]
		result.TodayTrafficBytes = lastStat.Bytes
		result.TodayCountIPs = lastStat.CountIPs
	}

	for _, stat := range resp.TopDomainStats {
		result.TopDomainStats = append(result.TopDomainStats, topDomainStatItem{
			ServerId:      stat.ServerId,
			Domain:        stat.Domain,
			CountRequests: stat.CountRequests,
			Bytes:         stat.Bytes,
		})
	}

	for _, chart := range resp.MetricDataCharts {
		var statMaps = []gin.H{}
		for _, stat := range chart.MetricStats {
			statMaps = append(statMaps, gin.H{
				"keys":  stat.Keys,
				"time":  stat.Time,
				"value": stat.Value,
				"count": stat.SumCount,
				"total": stat.SumTotal,
			})
		}
		if chart.MetricChart != nil && chart.MetricChart.MetricItem != nil {
			result.MetricCharts = append(result.MetricCharts, gin.H{
				"chart": gin.H{
					"id":       chart.MetricChart.Id,
					"name":     chart.MetricChart.Name,
					"widthDiv": chart.MetricChart.WidthDiv,
					"isOn":     chart.MetricChart.IsOn,
					"maxItems": chart.MetricChart.MaxItems,
					"type":     chart.MetricChart.Type,
				},
				"item": gin.H{
					"id":            chart.MetricChart.MetricItem.Id,
					"name":          chart.MetricChart.MetricItem.Name,
					"period":        chart.MetricChart.MetricItem.Period,
					"periodUnit":    chart.MetricChart.MetricItem.PeriodUnit,
					"valueType":     serverconfigs.FindMetricValueType(chart.MetricChart.MetricItem.Category, chart.MetricChart.MetricItem.Value),
					"valueTypeName": serverconfigs.FindMetricValueName(chart.MetricChart.MetricItem.Category, chart.MetricChart.MetricItem.Value),
					"keys":          chart.MetricChart.MetricItem.Keys,
				},
				"stats": statMaps,
			})
		}
	}

	countWeakResp, err := rpcClient.AdminRPC().CountAllEnabledAdmins(rpcClient.Context(adminId), &pb.CountAllEnabledAdminsRequest{
		HasWeakPassword: true,
	})
	if err == nil && countWeakResp != nil {
		result.CountWeakAdmins = countWeakResp.Count
	}

	if exePath, runtimeVersion, fileVersion, ok := dashboardutils.CheckLocalAPINode(rpcClient, rpcClient.Context(adminId)); ok {
		result.LocalLowerVersionAPINode = &localLowerVersionAPINodeItem{
			ExePath: exePath, RuntimeVersion: runtimeVersion, FileVersion: fileVersion,
		}
	}

	respondOK(c, result)
}

func formatInt64(v int64) string {
	if v == 0 {
		return "0"
	}
	var neg = v < 0
	if neg {
		v = -v
	}
	var buf [20]byte
	var i = len(buf)
	for v > 0 {
		i--
		buf[i] = byte('0' + v%10)
		v /= 10
	}
	if neg {
		i--
		buf[i] = '-'
	}
	return string(buf[i:])
}
