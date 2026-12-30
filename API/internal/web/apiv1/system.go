// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"github.com/TeaOSLab/EdgeAPI/internal/configloaders"
	teaconst "github.com/TeaOSLab/EdgeAPI/internal/const"
	"github.com/TeaOSLab/EdgeAPI/internal/rpc"
	"github.com/TeaOSLab/EdgeAPI/internal/setup"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/systemconfigs"
	"github.com/gin-gonic/gin"
)

type systemStatusResponse struct {
	Configured         bool   `json:"configured"`
	NewInstalled       bool   `json:"newInstalled"`
	NeedInitPassword   bool   `json:"needInitPassword"`
	DemoMode           bool   `json:"demoMode"`
	RecoverMode        bool   `json:"recoverMode"`
	Version            string `json:"version"`
	ProductName        string `json:"productName"`
	SystemName         string `json:"systemName"`
	ShowVersion        bool   `json:"showVersion"`
	AllowRememberLogin bool   `json:"allowRememberLogin"`
}

func handleHealth(c *gin.Context) {
	respondOK(c, gin.H{"status": "ok"})
}

func handleSystemStatus(c *gin.Context) {
	var result = systemStatusResponse{
		Configured:   setup.IsConfigured(),
		NewInstalled: setup.IsNewInstalled(),
		DemoMode:     teaconst.IsDemoMode,
		RecoverMode:  teaconst.IsRecoverMode,
		Version:      teaconst.Version,
		ProductName:  teaconst.ProductName,
		SystemName:   teaconst.ProductName,
		ShowVersion:  true,
	}

	uiConfig, err := configloaders.LoadAdminUIConfig()
	if err == nil && uiConfig != nil {
		if len(uiConfig.ProductName) > 0 {
			result.ProductName = uiConfig.ProductName
			result.SystemName = uiConfig.ProductName
		}
		if len(uiConfig.Version) > 0 {
			result.Version = uiConfig.Version
		}
		result.ShowVersion = uiConfig.ShowVersion
	}

	securityConfig, err := configloaders.LoadSecurityConfig()
	if err == nil && securityConfig != nil {
		result.AllowRememberLogin = securityConfig.AllowRememberLogin
	}

	if result.Configured {
		if rpcClient, err := rpc.SharedRPC(); err == nil {
			if resp, err := rpcClient.SysSettingRPC().ReadSysSetting(rpcClient.Context(0), &pb.ReadSysSettingRequest{Code: systemconfigs.SettingCodeStandaloneInstanceInitialized}); err == nil && resp != nil {
				result.NeedInitPassword = string(resp.ValueJSON) == "0"
			}
		}
	}

	respondOK(c, result)
}
