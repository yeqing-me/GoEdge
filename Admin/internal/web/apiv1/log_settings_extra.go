// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"bytes"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/iplibrary"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/systemconfigs"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
	"github.com/tealeg/xlsx/v3"
)

func defaultAccessLogQueueConfig() *serverconfigs.AccessLogQueueConfig {
	return &serverconfigs.AccessLogQueueConfig{
		MaxLength:         0,
		CountPerSecond:    0,
		Percent:           100,
		EnableAutoPartial: true,
		RowsPerTable:      500_000,
	}
}

func handleAccessLogQueueGet(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var cfg = defaultAccessLogQueueConfig()
	resp, err := rpcClient.SysSettingRPC().ReadSysSetting(adminRPCContext(c, rpcClient), &pb.ReadSysSettingRequest{
		Code: systemconfigs.SettingCodeAccessLogQueue,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if len(resp.ValueJSON) > 0 {
		_ = json.Unmarshal(resp.ValueJSON, cfg)
	} else if valJSON, err := json.Marshal(cfg); err == nil {
		_, _ = rpcClient.SysSettingRPC().UpdateSysSetting(adminRPCContext(c, rpcClient), &pb.UpdateSysSettingRequest{
			Code: systemconfigs.SettingCodeAccessLogQueue, ValueJSON: valJSON,
		})
	}
	respondOK(c, cfg)
}

func handleAccessLogQueueUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req serverconfigs.AccessLogQueueConfig
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	if req.Percent < 0 || req.Percent > 100 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "采样率必须在 0 到 100 之间")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	valJSON, err := json.Marshal(req)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if _, err := rpcClient.SysSettingRPC().UpdateSysSetting(adminRPCContext(c, rpcClient), &pb.UpdateSysSettingRequest{
		Code: systemconfigs.SettingCodeAccessLogQueue, ValueJSON: valJSON,
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改访问日志队列设置")
	respondOK(c, gin.H{"ok": true})
}

func handleAuditLogsExport(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.LogRPC().ListLogs(adminRPCContext(c, rpcClient), &pb.ListLogsRequest{
		Offset:   0,
		Size:     10000,
		DayFrom:  strings.TrimSpace(c.Query("dayFrom")),
		DayTo:    strings.TrimSpace(c.Query("dayTo")),
		Keyword:  strings.TrimSpace(c.Query("keyword")),
		UserType: strings.TrimSpace(c.Query("userType")),
		Level:    strings.TrimSpace(c.Query("level")),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	wb := xlsx.NewFile()
	sheet, err := wb.AddSheet("default")
	if err != nil {
		respondRPCError(c, err)
		return
	}
	row := sheet.AddRow()
	row.SetHeight(25)
	for _, header := range []string{"ID", "日期", "用户", "描述", "IP", "区域", "运营商", "页面地址", "级别"} {
		row.AddCell().SetString(header)
	}
	for _, logItem := range resp.Logs {
		var regionName, ispName string
		if ipRegion := iplibrary.LookupIP(logItem.Ip); ipRegion != nil && ipRegion.IsOk() {
			regionName = ipRegion.RegionSummary()
			ispName = ipRegion.ProviderName()
		}
		row := sheet.AddRow()
		row.SetHeight(25)
		row.AddCell().SetInt64(logItem.Id)
		row.AddCell().SetString(timeutil.FormatTime("Y-m-d H:i:s", logItem.CreatedAt))
		if logItem.UserId > 0 {
			row.AddCell().SetString("用户 | " + logItem.UserName)
		} else {
			row.AddCell().SetString(logItem.UserName)
		}
		row.AddCell().SetString(logItem.Description)
		row.AddCell().SetString(logItem.Ip)
		row.AddCell().SetString(regionName)
		row.AddCell().SetString(ispName)
		row.AddCell().SetString(logItem.Action)
		var levelName = ""
		switch logItem.Level {
		case "info":
			levelName = "信息"
		case "warn", "warning":
			levelName = "警告"
		case "error":
			levelName = "错误"
		}
		row.AddCell().SetString(levelName)
	}
	buf := bytes.NewBuffer(nil)
	if err := wb.Write(buf); err != nil {
		respondRPCError(c, err)
		return
	}
	fileName := "LOG-" + timeutil.Format("YmdHis") + ".xlsx"
	c.Header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
	c.Header("Content-Disposition", "attachment; filename=\""+fileName+"\"")
	c.Header("Cache-Control", "max-age=0")
	c.Header("Content-Length", strconv.Itoa(buf.Len()))
	c.Data(http.StatusOK, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buf.Bytes())
}
