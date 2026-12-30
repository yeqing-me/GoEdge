// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/TeaOSLab/EdgeAPI/internal/configloaders"
	"github.com/TeaOSLab/EdgeAPI/internal/configs"
	teaconst "github.com/TeaOSLab/EdgeAPI/internal/const"
	dbutils "github.com/TeaOSLab/EdgeAPI/internal/db/utils"
	"github.com/TeaOSLab/EdgeAPI/internal/oplogs"
	"github.com/TeaOSLab/EdgeAPI/internal/utils/apinodeutils"
	adminserverutils "github.com/TeaOSLab/EdgeAPI/internal/web/adminserverutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/nodeconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/sslconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/systemconfigs"
	"github.com/gin-gonic/gin"
	"github.com/go-sql-driver/mysql"
	"github.com/iwind/TeaGo/Tea"
	"github.com/iwind/TeaGo/dbs"
	stringutil "github.com/iwind/TeaGo/utils/string"
	timeutil "github.com/iwind/TeaGo/utils/time"
	"github.com/shirou/gopsutil/v3/cpu"
	"github.com/shirou/gopsutil/v3/mem"
	"gopkg.in/yaml.v3"
)

// ==================== DB Node Detail / Update / Tables / Logs ====================

func handleDBNodeDetail(c *gin.Context) {
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.DBNodeRPC().FindEnabledDBNode(ctx, &pb.FindEnabledDBNodeRequest{DbNodeId: nodeId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.DbNode == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到数据库节点")
		return
	}
	n := resp.DbNode
	statusOk := false
	statusError := ""
	version := ""
	var size int64
	if st, err := rpcClient.DBNodeRPC().CheckDBNodeStatus(ctx, &pb.CheckDBNodeStatusRequest{DbNodeId: nodeId}); err == nil && st != nil && st.DbNodeStatus != nil {
		statusOk = st.DbNodeStatus.IsOk
		statusError = st.DbNodeStatus.Error
		version = st.DbNodeStatus.Version
		size = st.DbNodeStatus.Size
	}
	respondOK(c, gin.H{
		"id": n.Id, "name": n.Name, "host": n.Host, "port": n.Port, "database": n.Database,
		"username": n.Username, "isOn": n.IsOn, "description": n.Description,
		"charset": n.Charset, "statusOk": statusOk, "statusError": statusError,
		"version": version, "size": size, "sizeText": formatBytesShort(uint64(size)),
	})
}

func handleDBNodeUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	var req struct {
		Name        string `json:"name"`
		Host        string `json:"host"`
		Port        int32  `json:"port"`
		Database    string `json:"database"`
		Username    string `json:"username"`
		Password    string `json:"password"`
		Description string `json:"description"`
		IsOn        bool   `json:"isOn"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" || strings.TrimSpace(req.Host) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入节点名称和主机地址")
		return
	}
	if req.Port <= 0 {
		req.Port = 3306
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	existing, err := rpcClient.DBNodeRPC().FindEnabledDBNode(ctx, &pb.FindEnabledDBNodeRequest{DbNodeId: nodeId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if existing.DbNode == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到数据库节点")
		return
	}
	password := req.Password
	if password == "" {
		password = existing.DbNode.Password
	}
	_, err = rpcClient.DBNodeRPC().UpdateDBNode(ctx, &pb.UpdateDBNodeRequest{
		DbNodeId: nodeId, IsOn: req.IsOn, Name: strings.TrimSpace(req.Name), Description: strings.TrimSpace(req.Description),
		Host: strings.TrimSpace(req.Host), Port: req.Port, Database: strings.TrimSpace(req.Database),
		Username: strings.TrimSpace(req.Username), Password: password,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleDBNodeTables(c *gin.Context) {
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.DBNodeRPC().FindAllDBNodeTables(adminRPCContext(c, rpcClient), &pb.FindAllDBNodeTablesRequest{DbNodeId: nodeId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, t := range resp.DbNodeTables {
		if !t.IsBaseTable || (!t.CanClean && !t.CanDelete) {
			continue
		}
		items = append(items, gin.H{
			"name": t.Name, "rows": t.Rows, "size": formatBytesShort(uint64(t.DataLength + t.IndexLength)),
			"sizeBytes": t.DataLength + t.IndexLength,
			"canClean":  t.CanClean, "canDelete": t.CanDelete, "comment": t.Comment,
		})
	}
	respondOK(c, gin.H{"items": items})
}

func handleDBNodeTableAction(action string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		nodeId, ok := parseInt64Param(c, "nodeId")
		if !ok {
			return
		}
		table := strings.TrimSpace(c.Param("table"))
		if table == "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "缺少表名")
			return
		}
		rpcClient, ok := getRPC(c)
		if !ok {
			return
		}
		ctx := adminRPCContext(c, rpcClient)
		var err error
		if action == "clean" {
			_, err = rpcClient.DBNodeRPC().TruncateDBNodeTable(ctx, &pb.TruncateDBNodeTableRequest{DbNodeId: nodeId, DbNodeTable: table})
		} else {
			_, err = rpcClient.DBNodeRPC().DeleteDBNodeTable(ctx, &pb.DeleteDBNodeTableRequest{DbNodeId: nodeId, DbNodeTable: table})
		}
		if err != nil {
			respondRPCError(c, err)
			return
		}
		respondOK(c, gin.H{"ok": true})
	}
}

func handleDBNodeLogs(c *gin.Context) {
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 20)
	req := &pb.CountNodeLogsRequest{Role: nodeconfigs.NodeRoleDatabase, NodeId: nodeId, Level: strings.TrimSpace(c.Query("level")), Keyword: strings.TrimSpace(c.Query("keyword")), DayFrom: c.Query("dayFrom"), DayTo: c.Query("dayTo")}
	countResp, err := rpcClient.NodeLogRPC().CountNodeLogs(ctx, req)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	if countResp.Count > 0 {
		resp, err := rpcClient.NodeLogRPC().ListNodeLogs(ctx, &pb.ListNodeLogsRequest{
			Role: nodeconfigs.NodeRoleDatabase, NodeId: nodeId, Level: req.Level, Keyword: req.Keyword,
			DayFrom: req.DayFrom, DayTo: req.DayTo, Offset: offset, Size: size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, l := range resp.NodeLogs {
			items = append(items, gin.H{
				"id": l.Id, "tag": l.Tag, "description": l.Description, "level": l.Level,
				"createdTime": timeutil.FormatTime("Y-m-d H:i:s", l.CreatedAt),
			})
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

// ==================== Log Settings / Summary ====================

func handleLogSettingsGet(c *gin.Context) {
	config, err := configloaders.LoadLogConfig()
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, config)
}

func handleLogSettingsUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req systemconfigs.LogConfig
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	config, err := configloaders.LoadLogConfig()
	if err != nil {
		respondRPCError(c, err)
		return
	}
	config.Capacity = req.Capacity
	config.CanChange = req.CanChange
	if req.CanChange {
		config.CanDelete = req.CanDelete
		config.CanClean = req.CanClean
		config.Days = req.Days
	}
	if err := configloaders.UpdateLogConfig(config); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleLogsSize(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.LogRPC().SumLogsSize(adminRPCContext(c, rpcClient), &pb.SumLogsSizeRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"sizeBytes": resp.SizeBytes, "sizeText": formatBytesShort(uint64(resp.SizeBytes))})
}

func handleLogsCleanAll(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	if !ensureLogCanClean(c) {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.LogRPC().CleanLogsPermanently(adminRPCContext(c, rpcClient), &pb.CleanLogsPermanentlyRequest{ClearAll: true})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== Settings: Server / Login / Database ====================

var (
	webServerReloadMu sync.RWMutex
	onWebServerReload func()
)

// SetOnWebServerReload 注册 Web 服务配置变更后的热重载回调
func SetOnWebServerReload(fn func()) {
	webServerReloadMu.Lock()
	onWebServerReload = fn
	webServerReloadMu.Unlock()
}

func triggerWebServerReload() bool {
	webServerReloadMu.RLock()
	fn := onWebServerReload
	webServerReloadMu.RUnlock()
	if fn == nil {
		return false
	}
	fn()
	return true
}

func readWebServerCertSummary(certPath string, keyPath string) (hasCert bool, domains []string, expiresAt string) {
	certPath = strings.TrimSpace(certPath)
	keyPath = strings.TrimSpace(keyPath)
	if certPath == "" || keyPath == "" {
		return false, nil, ""
	}
	if !filepath.IsAbs(certPath) {
		certPath = filepath.Join(Tea.Root, certPath)
	}
	if !filepath.IsAbs(keyPath) {
		keyPath = filepath.Join(Tea.Root, keyPath)
	}
	pair, err := tls.LoadX509KeyPair(certPath, keyPath)
	if err != nil {
		return false, nil, ""
	}
	hasCert = true
	if len(pair.Certificate) > 0 {
		if leaf, err := x509.ParseCertificate(pair.Certificate[0]); err == nil {
			domains = leaf.DNSNames
			if len(domains) == 0 && leaf.Subject.CommonName != "" {
				domains = []string{leaf.Subject.CommonName}
			}
			expiresAt = leaf.NotAfter.Format("2006-01-02")
		}
	}
	return hasCert, domains, expiresAt
}

func handleSettingsServerGet(c *gin.Context) {
	cfg, err := adminserverutils.LoadServerConfig()
	if err != nil {
		respondRPCError(c, err)
		return
	}
	hasCert, certDomains, certExpiresAt := readWebServerCertSummary(cfg.Https.Cert, cfg.Https.Key)
	respondOK(c, gin.H{
		"http": gin.H{"isOn": cfg.Http.On, "listens": cfg.Http.Listen},
		"https": gin.H{
			"isOn":          cfg.Https.On,
			"listens":       cfg.Https.Listen,
			"cert":          cfg.Https.Cert,
			"key":           cfg.Https.Key,
			"hasCert":       hasCert,
			"certDomains":   certDomains,
			"certExpiresAt": certExpiresAt,
		},
		"changed": adminserverutils.ServerConfigIsChanged,
	})
}

func normalizeListenList(listens []string, defaultPort string) []string {
	result := []string{}
	for _, addr := range listens {
		addr = strings.TrimSpace(addr)
		if addr == "" {
			continue
		}
		if _, _, err := net.SplitHostPort(addr); err != nil {
			addr += ":" + defaultPort
		}
		result = append(result, addr)
	}
	return result
}

func handleSettingsServerUpdate(kind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		var req struct {
			IsOn     bool     `json:"isOn"`
			Listens  []string `json:"listens"`
			CertData string   `json:"certData"`
			KeyData  string   `json:"keyData"`
		}
		if err := c.ShouldBindJSON(&req); err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
			return
		}
		if req.IsOn && len(req.Listens) == 0 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入绑定地址")
			return
		}
		cfg, err := adminserverutils.LoadServerConfig()
		if err != nil {
			respondRPCError(c, err)
			return
		}
		if kind == "http" {
			if !req.IsOn && !cfg.Https.On {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "HTTP 和 HTTPS 不能同时关闭，请至少保留一个访问方式")
				return
			}
			cfg.Http.On = req.IsOn
			cfg.Http.Listen = normalizeListenList(req.Listens, strconv.Itoa(teaconst.DefaultHTTPPort))
		} else {
			if !req.IsOn && !cfg.Http.On {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "HTTP 和 HTTPS 不能同时关闭，请至少保留一个访问方式")
				return
			}
			certData := strings.TrimSpace(req.CertData)
			keyData := strings.TrimSpace(req.KeyData)
			if certData != "" || keyData != "" {
				if certData == "" || keyData == "" {
					respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请同时上传证书（PEM）和私钥（KEY）")
					return
				}
				if _, err := tls.X509KeyPair([]byte(certData), []byte(keyData)); err != nil {
					respondError(c, http.StatusBadRequest, errorCodeBadRequest, "证书与私钥不匹配或格式无效："+err.Error())
					return
				}
				if err := os.MkdirAll(Tea.ConfigDir(), 0755); err != nil {
					respondError(c, http.StatusInternalServerError, errorCodeInternal, "创建配置目录失败："+err.Error())
					return
				}
				if err := os.WriteFile(Tea.ConfigFile("https.key.pem"), []byte(keyData+"\n"), 0600); err != nil {
					respondError(c, http.StatusInternalServerError, errorCodeInternal, "保存私钥失败："+err.Error())
					return
				}
				if err := os.WriteFile(Tea.ConfigFile("https.cert.pem"), []byte(certData+"\n"), 0644); err != nil {
					respondError(c, http.StatusInternalServerError, errorCodeInternal, "保存证书失败："+err.Error())
					return
				}
				cfg.Https.Key = "configs/https.key.pem"
				cfg.Https.Cert = "configs/https.cert.pem"
			} else if req.IsOn {
				hasCert, _, _ := readWebServerCertSummary(cfg.Https.Cert, cfg.Https.Key)
				if !hasCert {
					respondError(c, http.StatusBadRequest, errorCodeBadRequest, "启用 HTTPS 时请上传证书和私钥")
					return
				}
			}
			cfg.Https.On = req.IsOn
			cfg.Https.Listen = normalizeListenList(req.Listens, "443")
		}
		if err := adminserverutils.WriteServerConfig(cfg); err != nil {
			respondError(c, http.StatusInternalServerError, errorCodeInternal, "保存配置失败："+err.Error())
			return
		}
		if triggerWebServerReload() {
			adminserverutils.ServerConfigIsChanged = false
		}
		respondOK(c, gin.H{"ok": true, "reloaded": true})
	}
}

func handleSettingsLoginGet(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.AdminRPC().FindEnabledAdmin(adminRPCContext(c, rpcClient), &pb.FindEnabledAdminRequest{AdminId: currentAdminID(c)})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.Admin == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到管理员")
		return
	}
	respondOK(c, gin.H{"username": resp.Admin.Username, "fullname": resp.Admin.Fullname})
}

func handleSettingsLoginUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Username  string `json:"username"`
		Password  string `json:"password"`
		Password2 string `json:"password2"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Username) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入登录用户名")
		return
	}
	if req.Password != "" {
		if strings.TrimSpace(req.Password2) == "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入确认登录密码")
			return
		}
		if req.Password != req.Password2 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "两次输入的密码不一致")
			return
		}
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	var adminId = currentAdminID(c)
	existsResp, err := rpcClient.AdminRPC().CheckAdminUsername(ctx, &pb.CheckAdminUsernameRequest{AdminId: adminId, Username: strings.TrimSpace(req.Username)})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if existsResp.Exists {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此用户名已经被别的管理员使用")
		return
	}
	_, err = rpcClient.AdminRPC().UpdateAdminLogin(ctx, &pb.UpdateAdminLoginRequest{AdminId: adminId, Username: strings.TrimSpace(req.Username), Password: req.Password})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	_ = configloaders.NotifyAdminModuleMappingChange()
	respondOK(c, gin.H{"ok": true})
}

func parseDatabaseConfigBytes(data []byte) (*configs.SimpleDBConfig, bool) {
	if len(data) == 0 {
		return nil, false
	}
	cfg := &configs.SimpleDBConfig{}
	if yaml.Unmarshal(data, cfg) == nil && (len(cfg.Host) > 0 || len(cfg.Database) > 0 || len(cfg.User) > 0) {
		return cfg, true
	}
	// 兼容旧式 dbs.Config / .db.yaml DSN
	oldConfig := &dbs.Config{}
	if yaml.Unmarshal(data, oldConfig) == nil && oldConfig.DBs != nil {
		if dbConfig := oldConfig.DBs[Tea.Env]; dbConfig != nil && dbConfig.Dsn != "" {
			if dsn, parseErr := mysql.ParseDSN(dbConfig.Dsn); parseErr == nil {
				return &configs.SimpleDBConfig{
					User:       dsn.User,
					Password:   dsn.Passwd,
					Database:   dsn.DBName,
					Host:       dsn.Addr,
					BoolFields: oldConfig.Fields["bool"],
				}, true
			}
		}
		for _, dbConfig := range oldConfig.DBs {
			if dbConfig == nil || dbConfig.Dsn == "" {
				continue
			}
			if dsn, parseErr := mysql.ParseDSN(dbConfig.Dsn); parseErr == nil {
				return &configs.SimpleDBConfig{
					User:       dsn.User,
					Password:   dsn.Passwd,
					Database:   dsn.DBName,
					Host:       dsn.Addr,
					BoolFields: oldConfig.Fields["bool"],
				}, true
			}
		}
	}
	return nil, false
}

func loadDatabaseFileConfig() *configs.SimpleDBConfig {
	for _, filename := range []string{"db.yaml", ".db.yaml", "api_db.yaml"} {
		data, err := os.ReadFile(Tea.ConfigFile(filename))
		if err != nil {
			continue
		}
		if cfg, ok := parseDatabaseConfigBytes(data); ok {
			return cfg
		}
	}
	if db, err := dbutils.DefaultDB(); err == nil && db != nil {
		if dbCfg, cfgErr := db.Config(); cfgErr == nil && dbCfg != nil && dbCfg.Dsn != "" {
			if dsn, parseErr := mysql.ParseDSN(dbCfg.Dsn); parseErr == nil {
				return &configs.SimpleDBConfig{
					User:     dsn.User,
					Password: dsn.Passwd,
					Database: dsn.DBName,
					Host:     dsn.Addr,
				}
			}
		}
	}
	return &configs.SimpleDBConfig{}
}

func handleSettingsDatabaseGet(c *gin.Context) {
	cfg := loadDatabaseFileConfig()
	host := cfg.Host
	port := "3306"
	if h, p, err := net.SplitHostPort(cfg.Host); err == nil {
		host, port = h, p
	}
	respondOK(c, gin.H{
		"host":        host,
		"port":        port,
		"username":    cfg.User,
		"password":    "",
		"database":    cfg.Database,
		"hasPassword": cfg.Password != "",
	})
}

func handleSettingsDatabaseUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Host     string `json:"host"`
		Port     int32  `json:"port"`
		Database string `json:"database"`
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Host) == "" || strings.TrimSpace(req.Database) == "" || strings.TrimSpace(req.Username) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请完整填写数据库连接配置")
		return
	}
	if req.Port <= 0 {
		req.Port = 3306
	}
	existing := loadDatabaseFileConfig()
	password := req.Password
	if password == "" {
		password = existing.Password
	}
	cfg := &configs.SimpleDBConfig{
		User:       strings.TrimSpace(req.Username),
		Password:   password,
		Database:   strings.TrimSpace(req.Database),
		Host:       net.JoinHostPort(strings.TrimSpace(req.Host), fmt.Sprintf("%d", req.Port)),
		BoolFields: existing.BoolFields,
	}

	// 先测试数据库连接，无法连接时直接返回错误且不写入配置文件
	dbConfig := &dbs.DBConfig{
		Driver: "mysql",
		Dsn:    url.QueryEscape(cfg.User) + ":" + cfg.Password + "@tcp(" + cfg.Host + ")/" + url.PathEscape(cfg.Database) + "?charset=utf8mb4&timeout=10s&multiStatements=true",
		Prefix: "edge",
	}
	dbConfig.Models.Package = "internal/db/models"

	newDB, err := dbs.NewInstanceFromConfig(dbConfig)
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "连接数据库失败："+err.Error())
		return
	}
	pingCtx, cancel := context.WithTimeout(c.Request.Context(), 8*time.Second)
	defer cancel()
	if err := newDB.Raw().PingContext(pingCtx); err != nil {
		_ = newDB.Close()
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "连接数据库失败："+err.Error())
		return
	}
	if _, err := newDB.Raw().ExecContext(pingCtx, "SELECT 1"); err != nil {
		_ = newDB.Close()
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "连接数据库失败："+err.Error())
		return
	}

	data, err := yaml.Marshal(cfg)
	if err != nil {
		_ = newDB.Close()
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "保存配置失败："+err.Error())
		return
	}
	if err := os.MkdirAll(Tea.ConfigDir(), 0755); err != nil {
		_ = newDB.Close()
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "保存配置失败："+err.Error())
		return
	}
	if err := os.WriteFile(Tea.ConfigFile("db.yaml"), data, 0600); err != nil {
		_ = newDB.Close()
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "保存配置失败："+err.Error())
		return
	}
	if err := cfg.GenerateOldConfig(); err != nil {
		_ = newDB.Close()
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "保存配置失败："+err.Error())
		return
	}

	// 热重载默认数据库连接池与所有 DAO
	dbutils.ReloadDefaultDB(newDB, dbConfig)
	respondOK(c, gin.H{"ok": true})
}

func handleSettingsDatabaseTables(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.DBRPC().FindAllDBTables(adminRPCContext(c, rpcClient), &pb.FindAllDBTablesRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, t := range resp.DbTables {
		if !t.IsBaseTable || (!t.CanClean && !t.CanDelete) {
			continue
		}
		items = append(items, gin.H{
			"name": t.Name, "rows": t.Rows, "size": formatBytesShort(uint64(t.DataLength + t.IndexLength)),
			"sizeBytes": t.DataLength + t.IndexLength,
			"canClean":  t.CanClean, "canDelete": t.CanDelete, "comment": t.Comment,
		})
	}
	respondOK(c, gin.H{"items": items})
}

func handleSettingsDatabaseTableAction(action string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		table := strings.TrimSpace(c.Param("table"))
		if table == "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "缺少表名")
			return
		}
		rpcClient, ok := getRPC(c)
		if !ok {
			return
		}
		ctx := adminRPCContext(c, rpcClient)
		var err error
		if action == "clean" {
			_, err = rpcClient.DBRPC().TruncateDBTable(ctx, &pb.TruncateDBTableRequest{DbTable: table})
		} else {
			_, err = rpcClient.DBRPC().DeleteDBTable(ctx, &pb.DeleteDBTableRequest{DbTable: table})
		}
		if err != nil {
			respondRPCError(c, err)
			return
		}
		respondOK(c, gin.H{"ok": true})
	}
}

func handleSettingsDatabaseCleanSettingGet(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.SysSettingRPC().ReadSysSetting(adminRPCContext(c, rpcClient), &pb.ReadSysSettingRequest{Code: systemconfigs.SettingCodeDatabaseConfigSetting})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	val := map[string]any{}
	if len(resp.ValueJSON) > 0 {
		val = parseJSONMap(resp.ValueJSON)
	}
	if len(val) == 0 {
		val = parseJSONMap(jsonBytes(systemconfigs.NewDatabaseConfig(), map[string]any{}))
	}
	respondOK(c, val)
}

func handleSettingsDatabaseCleanSettingUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.SysSettingRPC().UpdateSysSetting(adminRPCContext(c, rpcClient), &pb.UpdateSysSettingRequest{
		Code: systemconfigs.SettingCodeDatabaseConfigSetting, ValueJSON: jsonBytes(body, map[string]any{}),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== API Nodes ====================

func apiNodeListens(httpMap map[string]any) []gin.H {
	items := []gin.H{}
	if httpMap == nil {
		return items
	}
	rawList, _ := httpMap["listen"].([]any)
	for _, raw := range rawList {
		m, _ := raw.(map[string]any)
		if m == nil {
			continue
		}
		protocol := stringValue(m["protocol"])
		host := stringValue(m["host"])
		portRange := stringValue(m["portRange"])
		if protocol == "" {
			protocol = "http"
		}
		if host == "" {
			host = "0.0.0.0"
		}
		items = append(items, gin.H{
			"protocol": protocol, "host": host, "portRange": portRange,
			"address": protocol + "://" + net.JoinHostPort(host, portRange),
		})
	}
	return items
}

func apiNodeRestAccessAddrs(n *pb.APINode) []string {
	var addrs = []string{}
	if !n.RestIsOn {
		return addrs
	}
	if len(n.RestHTTPJSON) > 0 {
		httpConfig := &serverconfigs.HTTPProtocolConfig{}
		if json.Unmarshal(n.RestHTTPJSON, httpConfig) == nil {
			_ = httpConfig.Init()
			if httpConfig.IsOn {
				for _, listen := range httpConfig.Listen {
					addrs = append(addrs, listen.FullAddresses()...)
				}
			}
		}
	}
	if len(n.RestHTTPSJSON) > 0 {
		httpsConfig := &serverconfigs.HTTPSProtocolConfig{}
		if json.Unmarshal(n.RestHTTPSJSON, httpsConfig) == nil {
			_ = httpsConfig.Init(context.TODO())
			if httpsConfig.IsOn {
				for _, listen := range httpsConfig.Listen {
					addrs = append(addrs, listen.FullAddresses()...)
				}
			}
		}
	}
	return addrs
}

func apiNodeItem(n *pb.APINode) gin.H {
	status := parseJSONMap(n.StatusJSON)
	var raw = &nodeconfigs.NodeStatus{}
	if len(n.StatusJSON) > 0 {
		_ = json.Unmarshal(n.StatusJSON, raw)
	}
	raw.IsActive = raw.IsActive && time.Now().Unix()-raw.UpdatedAt <= 60
	shouldUpgrade := raw.IsActive && len(raw.BuildVersion) > 0 && stringutil.VersionCompare(teaconst.APINodeVersion, raw.BuildVersion) > 0
	canUpgrade, _ := apinodeutils.CanUpgrade(raw.BuildVersion, raw.OS, raw.Arch)
	status["isActive"] = raw.IsActive
	status["updatedAt"] = raw.UpdatedAt
	status["hostname"] = raw.Hostname
	status["cpuUsage"] = raw.CPUUsage
	status["cpuUsageText"] = fmt.Sprintf("%.2f%%", raw.CPUUsage*100)
	status["memUsage"] = raw.MemoryUsage
	status["memUsageText"] = fmt.Sprintf("%.2f%%", raw.MemoryUsage*100)
	status["buildVersion"] = raw.BuildVersion
	status["latestVersion"] = teaconst.APINodeVersion
	status["shouldUpgrade"] = shouldUpgrade
	status["canUpgrade"] = shouldUpgrade && canUpgrade
	status["exePath"] = raw.ExePath
	status["cpuPhysicalCount"] = raw.CPUPhysicalCount
	status["cpuLogicalCount"] = raw.CPULogicalCount
	status["os"] = raw.OS
	status["arch"] = raw.Arch
	return gin.H{
		"id": n.Id, "name": n.Name, "description": n.Description, "isOn": n.IsOn, "isPrimary": n.IsPrimary,
		"uniqueId": n.UniqueId, "secret": n.Secret, "accessAddrs": n.AccessAddrs,
		"restAccessAddrs":   apiNodeRestAccessAddrs(n),
		"accessAddrsConfig": parseJSONList(n.AccessAddrsJSON),
		"http":              parseJSONMap(n.HttpJSON), "https": parseJSONMap(n.HttpsJSON),
		"listens":  apiNodeListens(parseJSONMap(n.HttpJSON)),
		"restListens": apiNodeListens(parseJSONMap(n.RestHTTPJSON)),
		"restIsOn": n.RestIsOn, "restHttp": parseJSONMap(n.RestHTTPJSON), "restHttps": parseJSONMap(n.RestHTTPSJSON),
		"status": status,
	}
}

func handleAPINodeDetail(c *gin.Context) {
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.APINodeRPC().FindEnabledAPINode(adminRPCContext(c, rpcClient), &pb.FindEnabledAPINodeRequest{ApiNodeId: nodeId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.ApiNode == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到 API 节点")
		return
	}
	item := apiNodeItem(resp.ApiNode)
	httpsMap := parseJSONMap(resp.ApiNode.HttpsJSON)
	sslPolicyId := int64(0)
	if ref, ok := httpsMap["sslPolicyRef"].(map[string]any); ok {
		sslPolicyId = int64Number(ref["sslPolicyId"])
	}
	certIds := []int64{}
	if sslPolicyId > 0 {
		if pResp, err := rpcClient.SSLPolicyRPC().FindEnabledSSLPolicyConfig(adminRPCContext(c, rpcClient), &pb.FindEnabledSSLPolicyConfigRequest{SslPolicyId: sslPolicyId, IgnoreData: true}); err == nil && pResp != nil {
			policyMap := parseJSONMap(pResp.SslPolicyJSON)
			if certs, ok := policyMap["certs"].([]any); ok {
				for _, raw := range certs {
					if cert, ok := raw.(map[string]any); ok {
						if certId := int64Number(cert["certId"]); certId > 0 {
							certIds = append(certIds, certId)
						}
					}
				}
			}
		}
	}
	grpcHasCert, grpcCertDomains, grpcCertExpiresAt := readWebServerCertSummary("configs/grpc.cert.pem", "configs/grpc.key.pem")
	hasMethodStats := false
	if msResp, err := rpcClient.APIMethodStatRPC().CountAPIMethodStatsWithDay(adminRPCContext(c, rpcClient), &pb.CountAPIMethodStatsWithDayRequest{Day: timeutil.Format("Ymd")}); err == nil && msResp != nil {
		hasMethodStats = msResp.Count > 0
	}
	item["sslPolicyId"] = sslPolicyId
	item["certIds"] = certIds
	item["grpcHasCert"] = grpcHasCert
	item["grpcCertDomains"] = grpcCertDomains
	item["grpcCertExpiresAt"] = grpcCertExpiresAt
	item["hasMethodStats"] = hasMethodStats
	respondOK(c, item)
}

func handleAPINodeCertOptions(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.SSLCertRPC().ListSSLCerts(adminRPCContext(c, rpcClient), &pb.ListSSLCertsRequest{IsAvailable: true, Offset: 0, Size: 500})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	configs := []*sslconfigs.SSLCertConfig{}
	if len(resp.SslCertsJSON) > 0 {
		_ = json.Unmarshal(resp.SslCertsJSON, &configs)
	}
	items := []gin.H{}
	for _, cert := range configs {
		items = append(items, gin.H{"id": cert.Id, "name": cert.Name, "dnsNames": cert.DNSNames})
	}
	respondOK(c, gin.H{"items": items})
}

func handleAPINodeCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Name        string   `json:"name"`
		Description string   `json:"description"`
		IsOn        bool     `json:"isOn"`
		RestIsOn    bool     `json:"restIsOn"`
		IsPrimary   bool     `json:"isPrimary"`
		AccessAddrs []string `json:"accessAddrs"`
		Http        any      `json:"http"`
		Https       any      `json:"https"`
		RestHttp    any      `json:"restHttp"`
		RestHttps   any      `json:"restHttps"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 API 节点名称")
		return
	}
	if req.Http == nil && req.Https == nil {
		req.Http = map[string]any{
			"isOn":   true,
			"listen": []any{map[string]any{"protocol": "http", "host": "0.0.0.0", "portRange": "8001"}},
		}
	}
	var addrsConfig []any
	for _, addr := range req.AccessAddrs {
		addr = strings.TrimSpace(addr)
		if addr == "" {
			continue
		}
		host, port, err := net.SplitHostPort(addr)
		if err != nil {
			host = addr
			port = "8001"
		}
		addrsConfig = append(addrsConfig, map[string]any{"protocol": "http", "host": host, "portRange": port})
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.APINodeRPC().CreateAPINode(ctx, &pb.CreateAPINodeRequest{
		Name: strings.TrimSpace(req.Name), Description: strings.TrimSpace(req.Description),
		HttpJSON: jsonBytes(req.Http, nil), HttpsJSON: jsonBytes(req.Https, nil),
		AccessAddrsJSON: jsonBytes(addrsConfig, []any{}),
		IsOn:            req.IsOn, RestIsOn: req.RestIsOn,
		RestHTTPJSON: jsonBytes(req.RestHttp, nil), RestHTTPSJSON: jsonBytes(req.RestHttps, nil),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if req.IsPrimary {
		_, _ = rpcClient.APINodeRPC().UpdateAPINode(ctx, &pb.UpdateAPINodeRequest{
			ApiNodeId: resp.ApiNodeId, Name: strings.TrimSpace(req.Name), Description: strings.TrimSpace(req.Description),
			HttpJSON: jsonBytes(req.Http, nil), HttpsJSON: jsonBytes(req.Https, nil),
			AccessAddrsJSON: jsonBytes(addrsConfig, []any{}), IsOn: req.IsOn, RestIsOn: req.RestIsOn,
			RestHTTPJSON: jsonBytes(req.RestHttp, nil), RestHTTPSJSON: jsonBytes(req.RestHttps, nil), IsPrimary: true,
		})
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建API节点 "+req.Name)
	respondOK(c, gin.H{"id": resp.ApiNodeId})
}

func handleAPINodeUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.APINodeRPC().FindEnabledAPINode(ctx, &pb.FindEnabledAPINodeRequest{ApiNodeId: nodeId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.ApiNode == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到 API 节点")
		return
	}
	n := resp.ApiNode
	var val = func(key string, fallback any) any {
		if v, ok := body[key]; ok {
			return v
		}
		return fallback
	}
	httpsMap := parseJSONMap(jsonBytes(val("https", parseJSONMap(n.HttpsJSON)), nil))
	grpcCertData := strings.TrimSpace(stringValue(body["grpcCertData"]))
	grpcKeyData := strings.TrimSpace(stringValue(body["grpcKeyData"]))
	if grpcCertData != "" || grpcKeyData != "" {
		if grpcCertData == "" || grpcKeyData == "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请同时上传证书（PEM）和私钥（KEY）")
			return
		}
		if _, err := tls.X509KeyPair([]byte(grpcCertData), []byte(grpcKeyData)); err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "证书与私钥不匹配或格式无效："+err.Error())
			return
		}
		if err := os.MkdirAll(Tea.ConfigDir(), 0755); err != nil {
			respondError(c, http.StatusInternalServerError, errorCodeInternal, "创建配置目录失败："+err.Error())
			return
		}
		if err := os.WriteFile(Tea.ConfigFile("grpc.key.pem"), []byte(grpcKeyData+"\n"), 0600); err != nil {
			respondError(c, http.StatusInternalServerError, errorCodeInternal, "保存私钥失败："+err.Error())
			return
		}
		if err := os.WriteFile(Tea.ConfigFile("grpc.cert.pem"), []byte(grpcCertData+"\n"), 0644); err != nil {
			respondError(c, http.StatusInternalServerError, errorCodeInternal, "保存证书失败："+err.Error())
			return
		}
	} else if boolValue(httpsMap["isOn"]) {
		hasLocalCert, _, _ := readWebServerCertSummary("configs/grpc.cert.pem", "configs/grpc.key.pem")
		hasLegacyPolicy := false
		if ref, ok := httpsMap["sslPolicyRef"].(map[string]any); ok && int64Number(ref["sslPolicyId"]) > 0 {
			hasLegacyPolicy = true
		}
		if !hasLocalCert && !hasLegacyPolicy {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "启用 HTTPS gRPC 监听时请上传证书和私钥")
			return
		}
	}
	_, err = rpcClient.APINodeRPC().UpdateAPINode(ctx, &pb.UpdateAPINodeRequest{
		ApiNodeId:       nodeId,
		Name:            "主控",
		Description:     "",
		HttpJSON:        jsonBytes(val("http", parseJSONMap(n.HttpJSON)), nil),
		HttpsJSON:       jsonBytes(httpsMap, nil),
		AccessAddrsJSON: jsonBytes(val("accessAddrsConfig", parseJSONList(n.AccessAddrsJSON)), []any{}),
		IsOn:            true,
		RestIsOn:        boolValue(val("restIsOn", n.RestIsOn)),
		RestHTTPJSON:    jsonBytes(val("restHttp", parseJSONMap(n.RestHTTPJSON)), nil),
		RestHTTPSJSON:   jsonBytes(val("restHttps", parseJSONMap(n.RestHTTPSJSON)), nil),
		IsPrimary:       true,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func writeSSEHeaders(c *gin.Context) (http.Flusher, bool) {
	flusher, ok := c.Writer.(http.Flusher)
	if !ok {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "当前连接不支持流式推送")
		return nil, false
	}
	c.Header("Content-Type", "text/event-stream; charset=utf-8")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")
	c.Status(http.StatusOK)
	return flusher, true
}

func writeSSEJSON(w http.ResponseWriter, flusher http.Flusher, payload any) bool {
	data, err := json.Marshal(payload)
	if err != nil {
		return false
	}
	if _, err := fmt.Fprintf(w, "data: %s\n\n", data); err != nil {
		return false
	}
	flusher.Flush()
	return true
}

func collectMasterLiveStatus(ctx context.Context) gin.H {
	var cpuUsage float64
	if percents, err := cpu.PercentWithContext(ctx, 200*time.Millisecond, false); err == nil && len(percents) > 0 {
		cpuUsage = percents[0] / 100
	}
	var memUsage float64
	if stat, err := mem.VirtualMemoryWithContext(ctx); err == nil && stat != nil && stat.Total > 0 {
		if stat.Total >= stat.Free+stat.Buffers+stat.Cached {
			used := stat.Total - stat.Free - stat.Buffers - stat.Cached
			memUsage = float64(used) / float64(stat.Total)
		} else {
			memUsage = stat.UsedPercent / 100
		}
	}
	shouldUpgrade := len(teaconst.Version) > 0 && stringutil.VersionCompare(teaconst.APINodeVersion, teaconst.Version) > 0
	return gin.H{
		"isActive":      true,
		"buildVersion":  teaconst.Version,
		"latestVersion": teaconst.APINodeVersion,
		"shouldUpgrade": shouldUpgrade,
		"cpuUsage":      cpuUsage,
		"cpuUsageText":  fmt.Sprintf("%.2f%%", cpuUsage*100),
		"memUsage":      memUsage,
		"memUsageText":  fmt.Sprintf("%.2f%%", memUsage*100),
		"updatedAt":     time.Now().Unix(),
	}
}

func handleAPINodeStatusStream(c *gin.Context) {
	if _, ok := parseInt64Param(c, "nodeId"); !ok {
		return
	}
	flusher, ok := writeSSEHeaders(c)
	if !ok {
		return
	}
	reqCtx := c.Request.Context()
	if !writeSSEJSON(c.Writer, flusher, collectMasterLiveStatus(reqCtx)) {
		return
	}
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-reqCtx.Done():
			return
		case <-ticker.C:
			if !writeSSEJSON(c.Writer, flusher, collectMasterLiveStatus(reqCtx)) {
				return
			}
		}
	}
}

func fetchAPINodeLogsPage(c *gin.Context, nodeId int64) (gin.H, error) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return nil, fmt.Errorf("rpc unavailable")
	}
	ctx := adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 20)
	req := &pb.CountNodeLogsRequest{
		Role:    nodeconfigs.NodeRoleAPI,
		NodeId:  nodeId,
		Level:   strings.TrimSpace(c.Query("level")),
		Keyword: strings.TrimSpace(c.Query("keyword")),
		DayFrom: c.Query("dayFrom"),
		DayTo:   c.Query("dayTo"),
	}
	countResp, err := rpcClient.NodeLogRPC().CountNodeLogs(ctx, req)
	if err != nil {
		return nil, err
	}
	items := []gin.H{}
	if countResp.Count > 0 {
		resp, err := rpcClient.NodeLogRPC().ListNodeLogs(ctx, &pb.ListNodeLogsRequest{
			Role: nodeconfigs.NodeRoleAPI, NodeId: nodeId, Level: req.Level, Keyword: req.Keyword,
			DayFrom: req.DayFrom, DayTo: req.DayTo, Offset: offset, Size: size,
		})
		if err != nil {
			return nil, err
		}
		for _, l := range resp.NodeLogs {
			items = append(items, gin.H{
				"id": l.Id, "tag": l.Tag, "description": l.Description, "level": l.Level,
				"createdTime": timeutil.FormatTime("Y-m-d H:i:s", l.CreatedAt),
			})
		}
	}
	return pagedResponse(items, countResp.Count, page, size), nil
}

func handleAPINodeLogs(c *gin.Context) {
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	if _, ok := getRPC(c); !ok {
		return
	}
	result, err := fetchAPINodeLogsPage(c, nodeId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, result)
}

func handleAPINodeLogsStream(c *gin.Context) {
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	if _, ok := getRPC(c); !ok {
		return
	}
	flusher, ok := writeSSEHeaders(c)
	if !ok {
		return
	}
	send := func() bool {
		result, err := fetchAPINodeLogsPage(c, nodeId)
		if err != nil {
			return false
		}
		return writeSSEJSON(c.Writer, flusher, result)
	}
	if !send() {
		return
	}
	reqCtx := c.Request.Context()
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-reqCtx.Done():
			return
		case <-ticker.C:
			if !send() {
				return
			}
		}
	}
}

func handleAPINodeInstall(c *gin.Context) {
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.APINodeRPC().FindEnabledAPINode(adminRPCContext(c, rpcClient), &pb.FindEnabledAPINodeRequest{ApiNodeId: nodeId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.ApiNode == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到 API 节点")
		return
	}
	data, _ := os.ReadFile(Tea.ConfigFile("api_db.yaml"))
	apiData, _ := os.ReadFile(Tea.ConfigFile("api.yaml"))
	respondOK(c, gin.H{
		"id": resp.ApiNode.Id, "name": resp.ApiNode.Name, "uniqueId": resp.ApiNode.UniqueId, "secret": resp.ApiNode.Secret,
		"dbConfig": string(data), "apiConfig": string(apiData),
	})
}

func handleAPINodeUpgrade(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	nodeId, ok := parseInt64Param(c, "nodeId")
	if !ok {
		return
	}
	if apinodeutils.SharedManager.FindUpgrader(nodeId) != nil {
		respondError(c, http.StatusConflict, errorCodeBadRequest, "正在升级中，无需重复提交")
		return
	}
	var upgrader = apinodeutils.NewUpgrader(nodeId)
	apinodeutils.SharedManager.AddUpgrader(upgrader)
	defer apinodeutils.SharedManager.RemoveUpgrader(upgrader)
	if err := upgrader.Upgrade(); err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "升级失败："+err.Error())
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleAPIMethodStats(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	day := strings.TrimSpace(c.Query("day"))
	if day == "" {
		day = timeutil.Format("Ymd")
	} else {
		day = strings.ReplaceAll(day, "-", "")
	}
	resp, err := rpcClient.APIMethodStatRPC().FindAPIMethodStatsWithDay(adminRPCContext(c, rpcClient), &pb.FindAPIMethodStatsWithDayRequest{Day: day})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	methodKeyword := strings.ToLower(strings.TrimSpace(c.Query("method")))
	tagKeyword := strings.ToLower(strings.TrimSpace(c.Query("tag")))
	order := strings.TrimSpace(c.Query("order"))
	items := []gin.H{}
	for _, stat := range resp.ApiMethodStats {
		if methodKeyword != "" && !strings.Contains(strings.ToLower(stat.Method), methodKeyword) {
			continue
		}
		if tagKeyword != "" && !strings.Contains(strings.ToLower(stat.Tag), tagKeyword) {
			continue
		}
		items = append(items, gin.H{
			"id": stat.Id, "method": stat.Method, "tag": stat.Tag, "costMs": stat.CostMs,
			"peekMs": stat.PeekMs, "countCalls": stat.CountCalls,
		})
	}
	if order != "" {
		sort.SliceStable(items, func(i, j int) bool {
			var vi, vj float64
			switch order {
			case "peekMs_asc", "peekMs_desc":
				vi = float64(items[i]["peekMs"].(float64))
				vj = float64(items[j]["peekMs"].(float64))
			case "countCalls_asc", "countCalls_desc":
				vi = float64(items[i]["countCalls"].(int64))
				vj = float64(items[j]["countCalls"].(int64))
			default:
				vi = float64(items[i]["costMs"].(float64))
				vj = float64(items[j]["costMs"].(float64))
			}
			if strings.HasSuffix(order, "_desc") {
				return vi > vj
			}
			return vi < vj
		})
	}
	respondOK(c, gin.H{"items": items, "day": day})
}

// ==================== Server Stats ====================

func handleServerStats(c *gin.Context) {
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	data := gin.H{"minutely": []gin.H{}, "hourly": []gin.H{}, "daily": []gin.H{}}
	var statIsOn = false
	if webResp, err := rpcClient.ServerRPC().FindAndInitServerWebConfig(ctx, &pb.FindAndInitServerWebConfigRequest{ServerId: serverId}); err == nil && webResp != nil {
		webMap := parseJSONMap(webResp.WebJSON)
		if statRef, ok := webMap["statRef"].(map[string]any); ok {
			statIsOn = boolValue(statRef["isOn"])
		}
	}
	data["statIsOn"] = statIsOn
	if resp, err := rpcClient.ServerDailyStatRPC().FindLatestServerMinutelyStats(ctx, &pb.FindLatestServerMinutelyStatsRequest{ServerId: serverId, Minutes: 120}); err == nil && resp != nil {
		items := []gin.H{}
		for _, stat := range resp.Stats {
			items = append(items, gin.H{
				"time": stat.Minute, "bytes": stat.Bytes, "cachedBytes": stat.CachedBytes,
				"countRequests": stat.CountRequests, "countCachedRequests": stat.CountCachedRequests,
			})
		}
		data["minutely"] = items
	}
	if resp, err := rpcClient.ServerDailyStatRPC().FindLatestServerHourlyStats(ctx, &pb.FindLatestServerHourlyStatsRequest{ServerId: serverId, Hours: 24}); err == nil && resp != nil {
		items := []gin.H{}
		for _, stat := range resp.Stats {
			items = append(items, gin.H{"time": stat.Hour, "bytes": stat.Bytes, "cachedBytes": stat.CachedBytes, "countRequests": stat.CountRequests})
		}
		data["hourly"] = items
	}
	if resp, err := rpcClient.ServerDailyStatRPC().FindLatestServerDailyStats(ctx, &pb.FindLatestServerDailyStatsRequest{ServerId: serverId, Days: 15}); err == nil && resp != nil {
		items := []gin.H{}
		for _, stat := range resp.Stats {
			items = append(items, gin.H{"time": stat.Day, "bytes": stat.Bytes, "cachedBytes": stat.CachedBytes, "countRequests": stat.CountRequests})
		}
		data["daily"] = items
	}
	month := strings.TrimSpace(c.Query("month"))
	if len(month) != 6 {
		month = timeutil.Format("Ym")
	}
	data["month"] = month
	if resp, err := rpcClient.ServerRegionCountryMonthlyStatRPC().FindTopServerRegionCountryMonthlyStats(ctx, &pb.FindTopServerRegionCountryMonthlyStatsRequest{Month: month, ServerId: serverId, Size: 10}); err == nil && resp != nil {
		items := []gin.H{}
		for _, stat := range resp.Stats {
			name := ""
			if stat.RegionCountry != nil {
				name = stat.RegionCountry.Name
			}
			items = append(items, gin.H{"name": name, "count": stat.Count})
		}
		data["countries"] = items
	}
	if resp, err := rpcClient.ServerRegionProvinceMonthlyStatRPC().FindTopServerRegionProvinceMonthlyStats(ctx, &pb.FindTopServerRegionProvinceMonthlyStatsRequest{Month: month, ServerId: serverId, Size: 10}); err == nil && resp != nil {
		items := []gin.H{}
		for _, stat := range resp.Stats {
			name := ""
			countryName := ""
			if stat.RegionProvince != nil {
				name = stat.RegionProvince.Name
			}
			if stat.RegionCountry != nil {
				countryName = stat.RegionCountry.Name
			}
			items = append(items, gin.H{"name": name, "countryName": countryName, "count": stat.Count})
		}
		data["provinces"] = items
	}
	if resp, err := rpcClient.ServerRegionCityMonthlyStatRPC().FindTopServerRegionCityMonthlyStats(ctx, &pb.FindTopServerRegionCityMonthlyStatsRequest{Month: month, ServerId: serverId, Size: 10}); err == nil && resp != nil {
		items := []gin.H{}
		for _, stat := range resp.Stats {
			name := ""
			provinceName := ""
			if stat.RegionCity != nil {
				name = stat.RegionCity.Name
			}
			if stat.RegionProvince != nil {
				provinceName = stat.RegionProvince.Name
			}
			items = append(items, gin.H{"name": name, "provinceName": provinceName, "count": stat.Count})
		}
		data["cities"] = items
	}
	if resp, err := rpcClient.ServerRegionProviderMonthlyStatRPC().FindTopServerRegionProviderMonthlyStats(ctx, &pb.FindTopServerRegionProviderMonthlyStatsRequest{Month: month, ServerId: serverId, Size: 10}); err == nil && resp != nil {
		items := []gin.H{}
		for _, stat := range resp.Stats {
			name := ""
			if stat.RegionProvider != nil {
				name = stat.RegionProvider.Name
			}
			items = append(items, gin.H{"name": name, "count": stat.Count})
		}
		data["providers"] = items
	}
	if resp, err := rpcClient.ServerClientSystemMonthlyStatRPC().FindTopServerClientSystemMonthlyStats(ctx, &pb.FindTopServerClientSystemMonthlyStatsRequest{ServerId: serverId, Month: month, Size: 10}); err == nil && resp != nil {
		items := []gin.H{}
		for _, stat := range resp.Stats {
			name := ""
			if stat.ClientSystem != nil {
				name = stat.ClientSystem.Name + " " + stat.Version
			}
			items = append(items, gin.H{"name": name, "count": stat.Count})
		}
		data["systems"] = items
	}
	if resp, err := rpcClient.ServerClientBrowserMonthlyStatRPC().FindTopServerClientBrowserMonthlyStats(ctx, &pb.FindTopServerClientBrowserMonthlyStatsRequest{ServerId: serverId, Month: month, Size: 10}); err == nil && resp != nil {
		items := []gin.H{}
		for _, stat := range resp.Stats {
			name := ""
			if stat.ClientBrowser != nil {
				name = stat.ClientBrowser.Name + " " + stat.Version
			}
			items = append(items, gin.H{"name": name, "count": stat.Count})
		}
		data["browsers"] = items
	}
	if resp, err := rpcClient.ServerHTTPFirewallDailyStatRPC().ComposeServerHTTPFirewallDashboard(ctx, &pb.ComposeServerHTTPFirewallDashboardRequest{Day: timeutil.Format("Ymd"), ServerId: serverId}); err == nil && resp != nil {
		groups := []gin.H{}
		for _, group := range resp.HttpFirewallRuleGroups {
			name := ""
			if group.HttpFirewallRuleGroup != nil {
				name = group.HttpFirewallRuleGroup.Name
			}
			groups = append(groups, gin.H{"name": name, "count": group.Count})
		}
		logDaily := []gin.H{}
		for _, stat := range resp.LogDailyStats {
			logDaily = append(logDaily, gin.H{"day": stat.Day, "count": stat.Count})
		}
		blockDaily := []gin.H{}
		for _, stat := range resp.BlockDailyStats {
			blockDaily = append(blockDaily, gin.H{"day": stat.Day, "count": stat.Count})
		}
		captchaDaily := []gin.H{}
		for _, stat := range resp.CaptchaDailyStats {
			captchaDaily = append(captchaDaily, gin.H{"day": stat.Day, "count": stat.Count})
		}
		data["waf"] = gin.H{
			"countDailyLog":     resp.CountDailyLog,
			"countDailyBlock":   resp.CountDailyBlock,
			"countDailyCaptcha": resp.CountDailyCaptcha,
			"countWeeklyBlock":  resp.CountWeeklyBlock,
			"countMonthlyBlock": resp.CountMonthlyBlock,
			"groups":            groups,
			"logDailyStats":     logDaily,
			"blockDailyStats":   blockDaily,
			"captchaDailyStats": captchaDaily,
		}
	}
	respondOK(c, data)
}
