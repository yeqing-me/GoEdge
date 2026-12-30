// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package setup

import (
	"sync"

	"github.com/TeaOSLab/EdgeAPI/internal/configs"
)

var (
	configuredLocker sync.RWMutex
	isConfigured     bool
)

// IsConfigured 判断系统是否已经配置过
func IsConfigured() bool {
	configuredLocker.RLock()
	if isConfigured {
		configuredLocker.RUnlock()
		return true
	}
	configuredLocker.RUnlock()

	if _, err := configs.LoadDBConfig(); err != nil {
		return false
	}
	if _, err := configs.LoadAPIConfig(); err != nil {
		return false
	}

	configuredLocker.Lock()
	isConfigured = true
	configuredLocker.Unlock()
	return true
}

// SetConfigured 设置配置状态
func SetConfigured(configured bool) {
	configuredLocker.Lock()
	isConfigured = configured
	configuredLocker.Unlock()
}

// IsNewInstalled 检查是否新安装
func IsNewInstalled() bool {
	return !IsConfigured()
}
