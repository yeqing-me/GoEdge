// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"bytes"
	"encoding/json"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/TeaOSLab/EdgeAdmin/internal/configs"
	"github.com/TeaOSLab/EdgeAdmin/internal/nodes"
	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/setup/mysql/mysqlinstallers"
	mysqlutils "github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/setup/mysql/mysqlinstallers/utils"
	edgesetup "github.com/TeaOSLab/EdgeAdmin/internal/setup"
	edgeutils "github.com/TeaOSLab/EdgeAdmin/internal/utils"
	"github.com/TeaOSLab/EdgeCommon/pkg/configutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/systemconfigs"
	"github.com/gin-gonic/gin"
	"github.com/iwind/TeaGo/Tea"
	"github.com/iwind/TeaGo/dbs"
	stringutil "github.com/iwind/TeaGo/utils/string"
	"github.com/iwind/gosock/pkg/gosock"
	"gopkg.in/yaml.v3"
)

var setupStatusLocker sync.Mutex
var setupStatusText string
var setupStatusLogs []string

func setSetupStatusText(text string) {
	setupStatusLocker.Lock()
	setupStatusText = text
	if text != "" {
		if len(setupStatusLogs) == 0 || setupStatusLogs[len(setupStatusLogs)-1] != text {
			setupStatusLogs = append(setupStatusLogs, text)
		}
	}
	setupStatusLocker.Unlock()
}

func getSetupStatusText() string {
	setupStatusLocker.Lock()
	defer setupStatusLocker.Unlock()
	return setupStatusText
}

func resetSetupStatusLogs() {
	setupStatusLocker.Lock()
	setupStatusLogs = []string{}
	setupStatusLocker.Unlock()
}

func getSetupStatusLogs() []string {
	setupStatusLocker.Lock()
	defer setupStatusLocker.Unlock()
	result := make([]string, len(setupStatusLogs))
	copy(result, setupStatusLogs)
	return result
}

func ensureSetupUnconfigured(c *gin.Context) bool {
	if edgesetup.IsConfigured() {
		respondError(c, http.StatusForbidden, errorCodeForbidden, "系统已完成安装配置")
		return false
	}
	return true
}

func handleSetupCheckLocalIP(c *gin.Context) {
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	host := strings.TrimSpace(stringValue(body["host"]))
	ip := net.ParseIP(host)
	if ip == nil {
		respondOK(c, gin.H{"isLocal": true})
		return
	}
	if ip4 := ip.To4(); ip4 != nil {
		ip = ip4
	}
	respondOK(c, gin.H{"isLocal": edgeutils.IsLocalIP(ip)})
}

func handleSetupValidateAPI(c *gin.Context) {
	if !ensureSetupUnconfigured(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	mode := strings.TrimSpace(stringValue(body["mode"]))
	newPort := strings.TrimSpace(stringValue(body["newPort"]))
	newHost := strings.TrimSpace(stringValue(body["newHost"]))
	oldProtocol := strings.TrimSpace(stringValue(body["oldProtocol"]))
	oldHost := strings.TrimSpace(stringValue(body["oldHost"]))
	oldPort := strings.TrimSpace(stringValue(body["oldPort"]))
	oldNodeId := strings.Trim(strings.TrimSpace(stringValue(body["oldNodeId"])), "\"' ")
	oldNodeSecret := strings.Trim(strings.TrimSpace(stringValue(body["oldNodeSecret"])), "\"' ")

	apiNode := gin.H{
		"mode":          mode,
		"newPort":       newPort,
		"newHost":       newHost,
		"oldProtocol":   oldProtocol,
		"oldHost":       oldHost,
		"oldPort":       oldPort,
		"oldNodeId":     oldNodeId,
		"oldNodeSecret": oldNodeSecret,
	}
	if mode == "new" {
		if newPort == "" || !regexp.MustCompile(`^\d+$`).MatchString(newPort) || len(newPort) < 4 || len(newPort) > 5 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入4-5位数字端口号")
			return
		}
		port := int64Number(newPort)
		if port < 1024 || port > 65534 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "API端口号不能小于1024或大于65534")
			return
		}
		if newHost == "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入API节点主机地址")
			return
		}
		if net.ParseIP(newHost) == nil {
			domainReg := regexp.MustCompile(`^[\w-]+$`)
			digitReg := regexp.MustCompile(`^\d+$`)
			isIP := true
			for _, piece := range strings.Split(newHost, ".") {
				if !domainReg.MatchString(piece) {
					respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入正确的API节点主机地址")
					return
				}
				if !digitReg.MatchString(piece) {
					isIP = false
				}
			}
			if isIP {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入正确的API节点主机地址")
				return
			}
		}
		respondOK(c, gin.H{"apiNode": apiNode})
		return
	}
	if mode != "old" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "错误的API节点模式")
		return
	}
	if oldHost == "" || oldPort == "" || oldNodeId == "" || oldNodeSecret == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请填写完整的已安装API节点信息")
		return
	}
	if !regexp.MustCompile(`^\d+$`).MatchString(oldPort) {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "服务端口只能是数字")
		return
	}
	if oldProtocol == "" {
		oldProtocol = "http"
	}
	client, err := rpc.NewRPCClient(&configs.APIConfig{
		RPCEndpoints: []string{oldProtocol + "://" + configutils.QuoteIP(oldHost) + ":" + oldPort},
		NodeId:       oldNodeId,
		Secret:       oldNodeSecret,
	}, false)
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "测试API节点时出错："+err.Error())
		return
	}
	defer func() { _ = client.Close() }()
	if _, err := client.APINodeRPC().FindCurrentAPINodeVersion(client.APIContext(0), &pb.FindCurrentAPINodeVersionRequest{}); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "无法连接此API节点："+err.Error())
		return
	}
	apiNode["oldProtocol"] = oldProtocol
	respondOK(c, gin.H{"apiNode": apiNode})
}

func handleSetupValidateAdmin(c *gin.Context) {
	if !ensureSetupUnconfigured(c) {
		return
	}
	var req struct {
		AdminUsername  string `json:"adminUsername"`
		AdminPassword  string `json:"adminPassword"`
		AdminPassword2 string `json:"adminPassword2"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	if req.AdminUsername == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入管理员登录用户名")
		return
	}
	if !regexp.MustCompile(`^[a-zA-Z0-9_]+$`).MatchString(req.AdminUsername) {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "用户名中只能包含英文、数字或下划线")
		return
	}
	if req.AdminPassword == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入管理员登录密码")
		return
	}
	if !regexp.MustCompile(`^[a-zA-Z0-9_]+$`).MatchString(req.AdminPassword) {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "密码中只能包含英文、数字或下划线")
		return
	}
	if req.AdminPassword2 == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入确认密码")
		return
	}
	if req.AdminPassword != req.AdminPassword2 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "两次输入的密码不一致")
		return
	}
	respondOK(c, gin.H{"admin": gin.H{
		"username":     req.AdminUsername,
		"password":     req.AdminPassword,
		"passwordMask": strings.Repeat("*", len(req.AdminPassword)),
	}})
}

func handleSetupValidateDBConfig(c *gin.Context) {
	if !ensureSetupUnconfigured(c) {
		return
	}
	var req struct {
		Host              string `json:"host"`
		Port              string `json:"port"`
		Database          string `json:"database"`
		Username          string `json:"username"`
		Password          string `json:"password"`
		AccessLogKeepDays int    `json:"accessLogKeepDays"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Host = strings.TrimSpace(req.Host)
	req.Port = strings.TrimSpace(req.Port)
	req.Database = strings.TrimSpace(req.Database)
	req.Username = strings.TrimSpace(req.Username)
	if req.Host == "" || req.Port == "" || req.Database == "" || req.Username == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请填写完整的数据库连接信息")
		return
	}
	if !regexp.MustCompile(`^\d+$`).MatchString(req.Port) {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "端口只能包含数字")
		return
	}
	db, err := dbs.NewInstanceFromConfig(&dbs.DBConfig{
		Driver: "mysql",
		Dsn:    url.QueryEscape(req.Username) + ":" + req.Password + "@tcp(" + configutils.QuoteIP(req.Host) + ":" + req.Port + ")/" + req.Database + "?charset=utf8mb4&timeout=5s",
	})
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "数据库信息错误："+err.Error())
		return
	}
	defer func() { _ = db.Close() }()
	err = db.Raw().Ping()
	if err != nil {
		if strings.Contains(err.Error(), "Error 1049") {
			rootDB, e := dbs.NewInstanceFromConfig(&dbs.DBConfig{
				Driver: "mysql",
				Dsn:    url.QueryEscape(req.Username) + ":" + req.Password + "@tcp(" + configutils.QuoteIP(req.Host) + ":" + req.Port + ")/?charset=utf8mb4&timeout=5s",
			})
			if e != nil {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "尝试创建数据库失败："+e.Error())
				return
			}
			_, e = rootDB.Exec("CREATE DATABASE `" + req.Database + "`")
			_ = rootDB.Close()
			if e != nil {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "尝试创建数据库失败："+e.Error())
				return
			}
		} else {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "无法连接到数据库："+err.Error())
			return
		}
	}
	var testTable = "edgeTest1"
	if _, err := db.Exec("CREATE TABLE IF NOT EXISTS `" + testTable + "` (`id` int(11) NOT NULL AUTO_INCREMENT, PRIMARY KEY (`id`)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;"); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "当前连接的用户无法创建新表，请检查CREATE权限："+err.Error())
		return
	}
	if _, err := db.Exec("ALTER TABLE `" + testTable + "` CHANGE `id` `id` int(11) NOT NULL AUTO_INCREMENT"); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "当前连接的用户无法修改表结构，请检查ALTER权限："+err.Error())
		return
	}
	_, _ = db.Exec("DROP TABLE `" + testTable + "`")
	one, err := db.FindOne("SELECT VERSION() AS v")
	if err != nil || one == nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "检查数据库版本失败")
		return
	}
	version := one.GetString("v")
	if stringutil.VersionCompare(version, "5.7.8") < 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "数据库版本至少在v5.7.8以上，当前版本v"+version)
		return
	}
	respondOK(c, gin.H{
		"ok":                 true,
		"needCreateDatabase": false,
		"db": gin.H{
			"host":              req.Host,
			"port":              req.Port,
			"database":          req.Database,
			"username":          req.Username,
			"password":          req.Password,
			"passwordMask":      strings.Repeat("*", len(req.Password)),
			"accessLogKeepDays": req.AccessLogKeepDays,
		},
	})
}

func handleSetupInstallStatus(c *gin.Context) {
	respondOK(c, gin.H{"statusText": getSetupStatusText(), "logs": getSetupStatusLogs()})
}

func writeSetupConfigBackup(filename string, data []byte) {
	homeDir, _ := os.UserHomeDir()
	backupDirs := []string{"/etc/edge-admin"}
	if len(homeDir) > 0 {
		backupDirs = append(backupDirs, homeDir+"/.edge-admin")
	}
	for _, backupDir := range backupDirs {
		stat, err := os.Stat(backupDir)
		if err == nil && stat.IsDir() {
			_ = os.WriteFile(backupDir+"/"+filename, data, 0666)
		} else if err != nil && os.IsNotExist(err) {
			if err = os.Mkdir(backupDir, 0777); err == nil {
				_ = os.WriteFile(backupDir+"/"+filename, data, 0666)
			}
		}
	}
}

func handleSetupInstall(c *gin.Context) {
	if !ensureSetupUnconfigured(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	apiNodeMap := parseJSONMap(jsonBytes(body["apiNode"], map[string]any{}))
	dbMap := parseJSONMap(jsonBytes(body["db"], map[string]any{}))
	adminMap := parseJSONMap(jsonBytes(body["admin"], map[string]any{}))

	resetSetupStatusLogs()
	setSetupStatusText("")
	defer setSetupStatusText("")
	setSetupStatusText("正在检查API节点配置")

	mode := stringValue(apiNodeMap["mode"])
	if mode == "new" {
		setSetupStatusText("准备启动新API节点")
		apiNodeDir := Tea.Root + "/edge-api"
		for _, dir := range []string{"edge-api", "edge-api/configs", "edge-api/bin"} {
			if _, err := os.Stat(Tea.Root + "/" + dir); err != nil {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "在当前目录（"+Tea.Root+"）下找不到"+dir+"目录，请将"+dir+"目录上传或者重新下载解压")
				return
			}
		}
		dbConfig := &configs.SimpleDBConfig{
			User:     stringValue(dbMap["username"]),
			Password: stringValue(dbMap["password"]),
			Database: stringValue(dbMap["database"]),
			Host:     configutils.QuoteIP(stringValue(dbMap["host"])) + ":" + stringValue(dbMap["port"]),
		}
		dbConfigData, err := yaml.Marshal(dbConfig)
		if err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "生成数据库配置失败："+err.Error())
			return
		}
		if err := os.WriteFile(apiNodeDir+"/configs/db.yaml", dbConfigData, 0666); err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "保存数据库配置失败："+err.Error())
			return
		}
		if err := dbConfig.GenerateOldConfig(apiNodeDir + "/configs/.db.yaml"); err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "保存数据库配置失败："+err.Error())
			return
		}
		writeSetupConfigBackup("db.yaml", dbConfigData)
		if err := os.WriteFile(Tea.ConfigFile("/api_db.yaml"), dbConfigData, 0666); err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "保存数据库配置失败："+err.Error())
			return
		}
		writeSetupConfigBackup("api_db.yaml", dbConfigData)

		setSetupStatusText("正在安装数据库表结构并写入数据")
		var resultMap = map[string]any{}
		{
			cmd := exec.Command(apiNodeDir+"/bin/edge-api", "setup",
				"-api-node-protocol=http",
				"-api-node-host=\""+stringValue(apiNodeMap["newHost"])+"\"",
				"-api-node-port=\""+stringValue(apiNodeMap["newPort"])+"\"")
			var output = bytes.NewBuffer(nil)
			cmd.Stdout = output
			var stderr = bytes.NewBuffer(nil)
			cmd.Stderr = stderr
			if err := cmd.Run(); err != nil {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "安装失败："+err.Error()+": "+string(append(output.Bytes(), stderr.Bytes()...)))
				return
			}
			_ = json.Unmarshal(output.Bytes(), &resultMap)
			if !boolValue(resultMap["isOk"]) {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "节点安装错误："+stringValue(resultMap["error"]))
				return
			}
			time.Sleep(time.Second)
		}
		{
			cmd := exec.Command(apiNodeDir+"/bin/edge-api", "stop")
			_ = cmd.Run()
		}
		setSetupStatusText("正在启动API节点")
		{
			cmd := exec.Command(apiNodeDir + "/bin/edge-api")
			if err := cmd.Start(); err != nil {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "API节点启动失败："+err.Error())
				return
			}
			nodes.SharedAdminNode.AddSubPID(cmd.Process.Pid)
			setSetupStatusText("正在等待API节点启动完毕")
			apiNodeSock := gosock.NewTmpSock("edge-api")
			maxRetries := 20
			for {
				reply, err := apiNodeSock.SendTimeout(&gosock.Command{Code: "starting"}, 3*time.Second)
				if err != nil {
					if maxRetries <= 0 {
						respondError(c, http.StatusBadRequest, errorCodeBadRequest, "API节点启动失败，请查看运行日志检查是否正常")
						return
					}
					time.Sleep(2 * time.Second)
					maxRetries--
					continue
				}
				if !boolValue(parseJSONMapValue(reply.Params)["isStarting"]) {
					setSetupStatusText("API节点启动完毕")
					break
				}
				time.Sleep(time.Second)
			}
		}
		apiConfig := &configs.APIConfig{
			RPCEndpoints: []string{"http://" + configutils.QuoteIP(stringValue(apiNodeMap["newHost"])) + ":" + stringValue(apiNodeMap["newPort"])},
			NodeId:       stringValue(resultMap["adminNodeId"]),
			Secret:       stringValue(resultMap["adminNodeSecret"]),
		}
		setSetupStatusText("正在设置管理员")
		client, err := rpc.NewRPCClient(apiConfig, false)
		if err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "测试API节点时出错："+err.Error())
			return
		}
		ctx := client.Context(0)
		for i := 0; i < 10; i++ {
			_, err = client.AdminRPC().CreateOrUpdateAdmin(ctx, &pb.CreateOrUpdateAdminRequest{
				Username: stringValue(adminMap["username"]),
				Password: stringValue(adminMap["password"]),
			})
			if err == nil {
				break
			}
			time.Sleep(time.Second)
		}
		if err != nil {
			_ = client.Close()
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "设置管理员账号出错："+err.Error())
			return
		}
		if keepDays := int64Number(dbMap["accessLogKeepDays"]); keepDays > 0 {
			cfg := systemconfigs.NewDatabaseConfig()
			cfg.ServerAccessLog.Clean.Days = int(keepDays)
			cfgJSON, _ := json.Marshal(cfg)
			_, _ = client.SysSettingRPC().UpdateSysSetting(ctx, &pb.UpdateSysSettingRequest{
				Code: systemconfigs.SettingCodeDatabaseConfigSetting, ValueJSON: cfgJSON,
			})
		}
		_ = client.Close()
		if err := apiConfig.WriteFile(Tea.ConfigFile(configs.ConfigFileName)); err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "保存配置失败："+err.Error())
			return
		}
		_ = edgesetup.IsConfigured()
		respondOK(c, gin.H{"ok": true})
		return
	}
	if mode == "old" {
		oldProtocol := stringValue(apiNodeMap["oldProtocol"])
		if oldProtocol == "" {
			oldProtocol = "http"
		}
		apiConfig := &configs.APIConfig{
			RPCEndpoints: []string{oldProtocol + "://" + configutils.QuoteIP(stringValue(apiNodeMap["oldHost"])) + ":" + stringValue(apiNodeMap["oldPort"])},
			NodeId:       stringValue(apiNodeMap["oldNodeId"]),
			Secret:       stringValue(apiNodeMap["oldNodeSecret"]),
		}
		client, err := rpc.NewRPCClient(apiConfig, false)
		if err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "测试API节点时出错："+err.Error())
			return
		}
		defer func() { _ = client.Close() }()
		ctx := client.APIContext(0)
		if _, err := client.AdminRPC().CreateOrUpdateAdmin(ctx, &pb.CreateOrUpdateAdminRequest{
			Username: stringValue(adminMap["username"]),
			Password: stringValue(adminMap["password"]),
		}); err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "设置管理员账号出错："+err.Error())
			return
		}
		if keepDays := int64Number(dbMap["accessLogKeepDays"]); keepDays > 0 {
			cfg := systemconfigs.NewDatabaseConfig()
			cfg.ServerAccessLog.Clean.Days = int(keepDays)
			cfgJSON, _ := json.Marshal(cfg)
			_, _ = client.SysSettingRPC().UpdateSysSetting(ctx, &pb.UpdateSysSettingRequest{
				Code: systemconfigs.SettingCodeDatabaseConfigSetting, ValueJSON: cfgJSON,
			})
		}
		if err := apiConfig.WriteFile(Tea.ConfigFile(configs.ConfigFileName)); err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "保存配置失败："+err.Error())
			return
		}
		_ = edgesetup.IsConfigured()
		respondOK(c, gin.H{"ok": true})
		return
	}
	respondError(c, http.StatusBadRequest, errorCodeBadRequest, "错误的API节点模式："+mode)
}

func parseJSONMapValue(v any) map[string]any {
	if m, ok := v.(map[string]any); ok {
		return m
	}
	return map[string]any{}
}


// ==================== Setup Confirm (Migrated Config) ====================

func ensureSetupConfirmAllowed(c *gin.Context) bool {
	if !edgesetup.IsNewInstalled() {
		respondError(c, http.StatusForbidden, errorCodeForbidden, "当前不需要确认迁移配置")
		return false
	}
	return true
}

func handleSetupConfirmGet(c *gin.Context) {
	if !ensureSetupConfirmAllowed(c) {
		return
	}
	var endpoints = []string{}
	config, err := configs.LoadAPIConfig()
	if err == nil {
		endpoints = config.RPCEndpoints
		respondOK(c, gin.H{
			"endpoints": endpoints,
			"nodeId":    config.NodeId,
			"secret":    config.Secret,
			"canInstall": false,
		})
		return
	}
	if len(endpoints) == 0 {
		endpoints = []string{""}
	}
	respondOK(c, gin.H{
		"endpoints": endpoints,
		"nodeId":    "",
		"secret":    "",
		"canInstall": true,
	})
}

func handleSetupConfirmPost(c *gin.Context) {
	if !ensureSetupConfirmAllowed(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	endpointValues := stringSlice(body["endpoints"])
	nodeId := strings.TrimSpace(stringValue(body["nodeId"]))
	secret := strings.TrimSpace(stringValue(body["secret"]))
	var endpoints = []string{}
	for _, endpoint := range endpointValues {
		endpoint = strings.TrimSpace(endpoint)
		if endpoint == "" {
			continue
		}
		u, err := url.Parse(endpoint)
		if err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "API节点地址'"+endpoint+"'格式错误")
			return
		}
		if u.Scheme != "http" && u.Scheme != "https" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "API节点地址'"+endpoint+"'中的协议错误，目前只支持http或者https")
			return
		}
		normalized := u.Scheme + "://" + u.Host
		switch u.Scheme {
		case "http":
			if u.Port() == "" {
				normalized += ":80"
			}
		case "https":
			if u.Port() == "" {
				normalized += ":443"
			}
		}
		config := &configs.APIConfig{NodeId: nodeId, Secret: secret, RPCEndpoints: []string{normalized}}
		client, err := rpc.NewRPCClient(config, false)
		if err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "尝试配置RPC发生错误："+err.Error())
			return
		}
		resp, err := client.APINodeRPC().FindCurrentAPINodeVersion(client.Context(0), &pb.FindCurrentAPINodeVersionRequest{})
		if err != nil {
			_ = client.Close()
			if strings.Contains(err.Error(), "wrong token role") {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "你输入的NodeId和Secret为其他节点的配置信息，不是管理系统的配置信息，所以无法使用")
			} else {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "无法连接你填入的API节点地址，请检查协议、IP和端口是否正确，错误信息："+err.Error())
			}
			return
		}
		if resp != nil && resp.Role != "admin" {
			_ = client.Close()
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "你输入的NodeId和Secret为API节点的配置信息，不是管理系统的配置信息，所以无法使用")
			return
		}
		_ = client.Close()
		endpoints = append(endpoints, normalized)
	}
	if len(endpoints) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入至少一个API节点地址")
		return
	}
	if nodeId == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入NodeId")
		return
	}
	if secret == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入Secret")
		return
	}
	config, err := configs.LoadAPIConfig()
	if err != nil {
		config = &configs.APIConfig{}
	}
	config.NodeId = nodeId
	config.Secret = secret
	config.RPCEndpoints = endpoints
	config.RPCDisableUpdate = true
	if err := config.WriteFile(Tea.ConfigFile(configs.ConfigFileName)); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "配置保存失败："+err.Error())
		return
	}
	rpcClient, err := rpc.SharedRPC()
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "RPC配置无法读取："+err.Error())
		return
	}
	if err := rpcClient.UpdateConfig(config); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "重载RPC配置失败："+err.Error())
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== Setup MySQL Auto Install ====================

var setupMySQLMutex sync.Mutex
var setupMySQLRunning bool
var setupMySQLResult = map[string]any{}

func handleSetupMySQLInstall(c *gin.Context) {
	if !ensureSetupUnconfigured(c) {
		return
	}
	if runtime.GOOS != "linux" || runtime.GOARCH != "amd64" || os.Getgid() != 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "当前环境不支持自动安装 MySQL, 请使用一键安装脚本")
		return
	}
	setupMySQLMutex.Lock()
	if setupMySQLRunning {
		setupMySQLMutex.Unlock()
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "MySQL 正在安装中")
		return
	}
	setupMySQLRunning = true
	setupMySQLResult = map[string]any{}
	mysqlutils.SharedLogger.Reset()
	setupMySQLMutex.Unlock()

	go func() {
		defer func() {
			setupMySQLMutex.Lock()
			setupMySQLRunning = false
			setupMySQLMutex.Unlock()
		}()
		targetDir := "/usr/local/mysql"
		installer := mysqlinstallers.NewMySQLInstaller()
		xzFile, err := installer.Download()
		result := map[string]any{"isOk": false}
		if err != nil {
			result["error"] = "download failed: " + err.Error()
		} else if err := installer.InstallFromFile(xzFile, targetDir); err != nil {
			result["error"] = "install from '" + xzFile + "' failed: " + err.Error()
		} else {
			result["isOk"] = true
			result["user"] = "root"
			result["password"] = installer.Password()
			result["dir"] = targetDir
		}
		setupMySQLMutex.Lock()
		setupMySQLResult = result
		setupMySQLMutex.Unlock()
	}()
	respondOK(c, gin.H{"started": true})
}

func handleSetupMySQLInstallLogs(c *gin.Context) {
	logs := mysqlutils.SharedLogger.ReadAll()
	if logs == nil {
		logs = []string{}
	}
	respondOK(c, gin.H{"logs": logs})
}

func handleSetupMySQLInstallStatus(c *gin.Context) {
	setupMySQLMutex.Lock()
	defer setupMySQLMutex.Unlock()
	result := map[string]any{}
	for k, v := range setupMySQLResult {
		result[k] = v
	}
	respondOK(c, gin.H{
		"isRunning": setupMySQLRunning,
		"isOk":      boolValue(result["isOk"]),
		"error":     stringValue(result["error"]),
		"user":      stringValue(result["user"]),
		"password":     stringValue(result["password"]),
		"dir":       stringValue(result["dir"]),
	})
}
