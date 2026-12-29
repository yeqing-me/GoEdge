// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"context"
	"net"
	"net/http"
	"net/url"
	"os"
	"runtime"
	"strings"
	"time"

	teaconst "github.com/TeaOSLab/EdgeAdmin/internal/const"
	"github.com/TeaOSLab/EdgeAdmin/internal/setup"
	"github.com/TeaOSLab/EdgeCommon/pkg/configutils"
	"github.com/gin-gonic/gin"
	"github.com/iwind/TeaGo/dbs"
)

func handleSetupStatus(c *gin.Context) {
	respondOK(c, gin.H{
		"configured":      setup.IsConfigured(),
		"newInstalled":    setup.IsNewInstalled(),
		"canInstallMySQL": runtime.GOOS == "linux" && runtime.GOARCH == "amd64" && os.Getgid() == 0,
		"installScript":   "curl -sSL https://raw.githubusercontent.com/yeqing-me/GoEdge/main/install-mysql.sh | bash",
	})
}

func handleSetupDetectDB(c *gin.Context) {
	if setup.IsConfigured() {
		respondError(c, http.StatusForbidden, errorCodeForbidden, "系统已完成安装配置")
		return
	}
	var localHost = ""
	var localPort = ""
	var localUsername = ""
	var localPassword = ""

	var tryingHosts = []string{"127.0.0.1", "localhost"}
	if isDirectSubnetIP(net.ParseIP("172.20.0.2")) {
		tryingHosts = append(tryingHosts, "172.20.0.2")
	}
	for _, tryingHost := range tryingHosts {
		conn, dialErr := net.DialTimeout("tcp", tryingHost+":3306", 3*time.Second)
		if dialErr == nil {
			_ = conn.Close()
			localHost = tryingHost
			localPort = "3306"

			var username = "root"
			var passwords = []string{"", "123456", "654321", "Aa_123456", "111111"}
			if data, err := os.ReadFile("/usr/local/mysql/generated-password.txt"); err == nil {
				if p := strings.TrimSpace(string(data)); len(p) > 0 {
					passwords = append(passwords, p)
				}
			}

			for _, pass := range passwords {
				db, err := dbs.NewInstanceFromConfig(&dbs.DBConfig{
					Driver: "mysql",
					Dsn:    url.QueryEscape(username) + ":" + url.QueryEscape(pass) + "@tcp(" + configutils.QuoteIP(localHost) + ":" + localPort + ")/edges?timeout=3s&readTimeout=3s&writeTimeout=3s",
				})
				if err == nil {
					ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
					err = db.Raw().PingContext(ctx)
					cancel()
					_ = db.Close()
					if err == nil || strings.Contains(err.Error(), "Error 1049") {
						localUsername = username
						localPassword = pass
						break
					}
					if !strings.Contains(err.Error(), "Error 1045") {
						break
					}
				}
			}
			break
		}
	}

	respondOK(c, gin.H{
		"host":       localHost,
		"port":       localPort,
		"username":   localUsername,
		"password":   localPassword,
		"canInstall": runtime.GOOS == "linux" && runtime.GOARCH == "amd64" && os.Getgid() == 0,
	})
}

func handleSetupValidateDB(c *gin.Context) {
	if setup.IsConfigured() {
		respondError(c, http.StatusForbidden, errorCodeForbidden, "系统已完成安装配置")
		return
	}
	var req struct {
		Host     string `json:"host"`
		Port     string `json:"port"`
		Database string `json:"database"`
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Host = strings.TrimSpace(req.Host)
	req.Port = strings.TrimSpace(req.Port)
	req.Database = strings.TrimSpace(req.Database)
	req.Username = strings.TrimSpace(req.Username)
	if len(req.Host) == 0 || len(req.Port) == 0 || len(req.Database) == 0 || len(req.Username) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请填写完整的数据库连接信息")
		return
	}

	db, err := dbs.NewInstanceFromConfig(&dbs.DBConfig{
		Driver: "mysql",
		Dsn:    url.QueryEscape(req.Username) + ":" + url.QueryEscape(req.Password) + "@tcp(" + configutils.QuoteIP(req.Host) + ":" + req.Port + ")/" + req.Database + "?timeout=5s&readTimeout=5s&writeTimeout=5s",
	})
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "数据库连接失败："+err.Error())
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	err = db.Raw().PingContext(ctx)
	cancel()
	_ = db.Close()
	if err != nil && !strings.Contains(err.Error(), "Error 1049") {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "数据库连接失败："+err.Error())
		return
	}
	respondOK(c, gin.H{"ok": true, "needCreateDatabase": err != nil && strings.Contains(err.Error(), "Error 1049")})
}

func handleRecoverStatus(c *gin.Context) {
	respondOK(c, gin.H{
		"recoverMode": teaconst.IsRecoverMode,
		"version":     teaconst.Version,
	})
}

func isDirectSubnetIP(ip net.IP) bool {
	if ip == nil {
		return false
	}
	addrs, err := net.InterfaceAddrs()
	if err != nil {
		return false
	}
	for _, addr := range addrs {
		if ipNet, ok := addr.(*net.IPNet); ok && ipNet.Contains(ip) {
			return true
		}
	}
	return false
}
