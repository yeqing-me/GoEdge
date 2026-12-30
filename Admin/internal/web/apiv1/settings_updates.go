// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"strings"
	"sync"
	"time"

	teaconst "github.com/TeaOSLab/EdgeAdmin/internal/const"
	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeAdmin/internal/utils"
	executils "github.com/TeaOSLab/EdgeAdmin/internal/utils/exec"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/settings/updates/updateutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/systemconfigs"
	"github.com/gin-gonic/gin"
	stringutil "github.com/iwind/TeaGo/utils/string"
)

var (
	settingsUpgradeMutex    sync.Mutex
	settingsIsUpgrading     bool
	settingsIsUpgradingDB   bool
	settingsUpgradeProgress float32
)

func readCheckUpdatesConfig(rpcClient *rpc.RPCClient, c *gin.Context) *systemconfigs.CheckUpdatesConfig {
	var cfg = systemconfigs.NewCheckUpdatesConfig()
	if resp, err := rpcClient.SysSettingRPC().ReadSysSetting(adminRPCContext(c, rpcClient), &pb.ReadSysSettingRequest{
		Code: systemconfigs.SettingCodeCheckUpdates,
	}); err == nil && resp != nil && len(resp.ValueJSON) > 0 {
		_ = json.Unmarshal(resp.ValueJSON, cfg)
	}
	return cfg
}

func handleSettingsUpdatesCheck(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	cfg := readCheckUpdatesConfig(rpcClient, c)
	release, err := utils.FindLatestAdminRelease()
	if err != nil {
		respondOK(c, gin.H{"result": gin.H{"isOk": false, "message": "读取更新信息失败: " + err.Error()}})
		return
	}
	teaconst.NewVersionCode = ""
	teaconst.NewVersionDownloadURL = ""
	if stringutil.VersionCompare(teaconst.Version, release.Version) < 0 {
		if len(cfg.IgnoredVersion) > 0 && stringutil.VersionCompare(cfg.IgnoredVersion, release.Version) >= 0 {
			respondOK(c, gin.H{"result": gin.H{"isOk": false, "message": "没有发现更新的版本"}})
			return
		}
		teaconst.NewVersionCode = release.Version
		teaconst.NewVersionDownloadURL = release.DownloadURL
		respondOK(c, gin.H{"result": gin.H{
			"isOk": true, "version": release.Version, "message": "有最新的版本 v" + release.Version + " 可以更新",
			"hasNew": true, "dlURL": release.DownloadURL, "day": release.Day,
			"description": release.Description, "docURL": release.DocURL,
		}})
		return
	}
	respondOK(c, gin.H{"result": gin.H{"isOk": true, "message": "你已安装最新版本, 无需更新"}})
}

func handleSettingsIgnoreVersion(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	version := strings.TrimSpace(stringValue(body["version"]))
	if version == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入要忽略的版本号")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	cfg := readCheckUpdatesConfig(rpcClient, c)
	cfg.IgnoredVersion = version
	valJSON, _ := json.Marshal(cfg)
	if _, err := rpcClient.SysSettingRPC().UpdateSysSetting(adminRPCContext(c, rpcClient), &pb.UpdateSysSettingRequest{
		Code: systemconfigs.SettingCodeCheckUpdates, ValueJSON: valJSON,
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	teaconst.NewVersionCode = ""
	teaconst.NewVersionDownloadURL = ""
	respondOK(c, gin.H{"ok": true})
}

func handleSettingsResetIgnoredVersion(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	cfg := readCheckUpdatesConfig(rpcClient, c)
	cfg.IgnoredVersion = ""
	valJSON, _ := json.Marshal(cfg)
	if _, err := rpcClient.SysSettingRPC().UpdateSysSetting(adminRPCContext(c, rpcClient), &pb.UpdateSysSettingRequest{
		Code: systemconfigs.SettingCodeCheckUpdates, ValueJSON: valJSON,
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleSettingsUpdatesUpgradeGet(c *gin.Context) {
	settingsUpgradeMutex.Lock()
	isUpgrading := settingsIsUpgrading
	isUpgradingDB := settingsIsUpgradingDB
	progress := settingsUpgradeProgress
	settingsUpgradeMutex.Unlock()
	respondOK(c, gin.H{
		"isUpgrading":     isUpgrading,
		"isUpgradingDB":   isUpgradingDB,
		"upgradeProgress": fmt.Sprintf("%.2f", progress*100),
	})
}

func handleSettingsUpdatesUpgrade(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	downloadURL := strings.TrimSpace(stringValue(body["url"]))
	settingsUpgradeMutex.Lock()
	if settingsIsUpgrading {
		settingsUpgradeMutex.Unlock()
		respondOK(c, gin.H{"ok": true})
		return
	}
	settingsIsUpgrading = true
	settingsUpgradeProgress = 0
	settingsIsUpgradingDB = false
	settingsUpgradeMutex.Unlock()
	defer func() {
		settingsUpgradeMutex.Lock()
		settingsIsUpgrading = false
		settingsUpgradeMutex.Unlock()
	}()
	var manager = utils.NewUpgradeManager("admin", downloadURL)
	stopProgress := make(chan struct{})
	go func() {
		ticker := time.NewTicker(time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ticker.C:
				if manager.IsDownloading() {
					progress := manager.Progress()
					if progress >= 0 {
						settingsUpgradeMutex.Lock()
						settingsUpgradeProgress = progress
						settingsUpgradeMutex.Unlock()
					}
				} else {
					return
				}
			case <-stopProgress:
				return
			}
		}
	}()
	err := manager.Start()
	close(stopProgress)
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "下载失败: "+err.Error())
		return
	}
	rpcClient, ok := getRPC(c)
	if ok {
		if exePath, ok := updateutils.CheckLocalAPINode(rpcClient, adminRPCContext(c, rpcClient)); ok && len(exePath) > 0 {
			settingsUpgradeMutex.Lock()
			settingsIsUpgradingDB = true
			settingsUpgradeMutex.Unlock()
			var before = time.Now()
			var cmd = executils.NewCmd(exePath, "upgrade")
			_ = cmd.Run()
			if time.Since(before).Seconds() < 3 {
				time.Sleep(3 * time.Second)
			}
			settingsUpgradeMutex.Lock()
			settingsIsUpgradingDB = false
			settingsUpgradeMutex.Unlock()
		}
	}
	if exe, _ := os.Executable(); len(exe) > 0 {
		go func() {
			var cmd = exec.Command(exe, "restart")
			_ = cmd.Run()
		}()
	}
	respondOK(c, gin.H{"ok": true})
}
