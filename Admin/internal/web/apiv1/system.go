// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"github.com/TeaOSLab/EdgeAdmin/internal/configloaders"
	teaconst "github.com/TeaOSLab/EdgeAdmin/internal/const"
	"github.com/TeaOSLab/EdgeAdmin/internal/setup"
	"github.com/gin-gonic/gin"
)

type systemStatusResponse struct {
	Configured         bool   `json:"configured"`
	NewInstalled       bool   `json:"newInstalled"`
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
		if len(uiConfig.AdminSystemName) > 0 {
			result.SystemName = uiConfig.AdminSystemName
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

	respondOK(c, result)
}
