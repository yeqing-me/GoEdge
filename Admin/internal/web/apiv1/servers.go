// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/configutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/nodeconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/sslconfigs"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
)

func handleServersList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var clusterId = parseInt64Query(c, "clusterId")
	var groupId = parseInt64Query(c, "groupId")
	var userId = parseInt64Query(c, "userId")
	var keyword = strings.TrimSpace(c.Query("keyword"))
	var auditingFlag = parseInt32Query(c, "auditingFlag")
	var fetchAll = parseBoolQuery(c, "all")
	var trafficOutOrder = strings.TrimSpace(c.Query("trafficOutOrder"))
	var requestsOrder = strings.TrimSpace(c.Query("requestsOrder"))
	var attackRequestsOrder = strings.TrimSpace(c.Query("attackRequestsOrder"))
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.ServerRPC().CountAllEnabledServersMatch(ctx, &pb.CountAllEnabledServersMatchRequest{
		NodeClusterId: clusterId,
		ServerGroupId: groupId,
		UserId:        userId,
		Keyword:       keyword,
		AuditingFlag:  auditingFlag,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	if fetchAll {
		page = 1
		offset = 0
		size = countResp.Count
		if size > 10000 {
			size = 10000
		}
	}

	var items = []gin.H{}
	var clusterDomainMap = map[int64]string{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.ServerRPC().ListEnabledServersMatch(ctx, &pb.ListEnabledServersMatchRequest{
			NodeClusterId:      clusterId,
			ServerGroupId:      groupId,
			UserId:             userId,
			Keyword:            keyword,
			AuditingFlag:       auditingFlag,
			TrafficOutAsc:      trafficOutOrder == "asc",
			TrafficOutDesc:     trafficOutOrder == "desc",
			RequestsAsc:        requestsOrder == "asc",
			RequestsDesc:       requestsOrder == "desc",
			AttackRequestsAsc:  attackRequestsOrder == "asc",
			AttackRequestsDesc: attackRequestsOrder == "desc",
			Offset:             offset,
			Size:               size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, s := range listResp.Servers {
			var serverNames = []*serverconfigs.ServerNameConfig{}
			if len(s.ServerNamesJSON) > 0 {
				_ = json.Unmarshal(s.ServerNamesJSON, &serverNames)
			}
			var domains = []string{}
			for _, sn := range serverNames {
				if len(sn.Name) > 0 {
					domains = append(domains, sn.Name)
				}
				domains = append(domains, sn.SubNames...)
			}

			var sClusterId int64
			var clusterName = ""
			if s.NodeCluster != nil {
				sClusterId = s.NodeCluster.Id
				clusterName = s.NodeCluster.Name
			}

			var cname = ""
			if sClusterId > 0 && len(s.DnsName) > 0 {
				domainName, cached := clusterDomainMap[sClusterId]
				if !cached {
					if dnsInfo, err := rpcClient.NodeClusterRPC().FindEnabledNodeClusterDNS(ctx, &pb.FindEnabledNodeClusterDNSRequest{NodeClusterId: sClusterId}); err == nil && dnsInfo != nil && dnsInfo.Domain != nil {
						domainName = dnsInfo.Domain.Name
					}
					clusterDomainMap[sClusterId] = domainName
				}
				if len(domainName) > 0 {
					cname = s.DnsName + "." + domainName
				}
			}

			var userName = ""
			if s.User != nil {
				userName = s.User.Username
				if len(s.User.Fullname) > 0 {
					userName = s.User.Fullname
				}
			}
			var groupIds = []int64{}
			var groupNames = []string{}
			for _, g := range s.ServerGroups {
				groupIds = append(groupIds, g.Id)
				groupNames = append(groupNames, g.Name)
			}

			var ports = []gin.H{}
			var serverCfg = &serverconfigs.ServerConfig{}
			if len(s.Config) > 0 {
				_ = json.Unmarshal(s.Config, serverCfg)
			}
			for _, listenSet := range []struct {
				cfg  *serverconfigs.BaseProtocol
				protocol string
			}{
				{func() *serverconfigs.BaseProtocol { if serverCfg.HTTP != nil { return &serverCfg.HTTP.BaseProtocol }; return nil }(), "http"},
				{func() *serverconfigs.BaseProtocol { if serverCfg.HTTPS != nil { return &serverCfg.HTTPS.BaseProtocol }; return nil }(), "https"},
				{func() *serverconfigs.BaseProtocol { if serverCfg.TCP != nil { return &serverCfg.TCP.BaseProtocol }; return nil }(), "tcp"},
				{func() *serverconfigs.BaseProtocol { if serverCfg.TLS != nil { return &serverCfg.TLS.BaseProtocol }; return nil }(), "tls"},
				{func() *serverconfigs.BaseProtocol { if serverCfg.UDP != nil { return &serverCfg.UDP.BaseProtocol }; return nil }(), "udp"},
			} {
				if listenSet.cfg != nil && listenSet.cfg.IsOn {
					for _, listen := range listenSet.cfg.Listen {
						ports = append(ports, gin.H{"protocol": listen.Protocol, "portRange": listen.PortRange})
					}
				}
			}
			var auditingIsOk = true
			if !s.IsAuditing && s.AuditingResult != nil && !s.AuditingResult.IsOk {
				auditingIsOk = false
			}
			var auditingTime = ""
			if s.AuditingAt > 0 {
				auditingTime = timeutil.FormatTime("Y-m-d", s.AuditingAt)
			}
			items = append(items, gin.H{
				"id":           s.Id,
				"name":         s.Name,
				"type":         s.Type,
				"typeName":     serverconfigs.FindServerType(s.Type).GetString("name"),
				"isOn":         s.IsOn,
				"isAuditing":   s.IsAuditing,
				"auditingIsOk": auditingIsOk,
				"auditingTime": auditingTime,
				"clusterId":    sClusterId,
				"clusterName":  clusterName,
				"userId":       s.UserId,
				"userName":     userName,
				"domains":      domains,
				"groupIds":     groupIds,
				"groupNames":   groupNames,
				"ports":        ports,
				"dnsName":      s.DnsName,
				"cname":        cname,
				"supportCNAME": s.SupportCNAME,
				"bandwidthBits": s.BandwidthBytes * 8,
				"qps":           float64(s.CountRequests) / 300,
				"attackQPS":     float64(s.CountAttackRequests) / 300,
			})
		}
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleServersMeta(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	latestServers := []gin.H{}
	if resp, err := rpcClient.ServerRPC().FindLatestServers(ctx, &pb.FindLatestServersRequest{Size: 6}); err == nil && resp != nil {
		for _, server := range resp.Servers {
			latestServers = append(latestServers, gin.H{"id": server.Id, "name": server.Name})
		}
	}
	var countAuditing int64
	if resp, err := rpcClient.ServerRPC().CountAllEnabledServersMatch(ctx, &pb.CountAllEnabledServersMatchRequest{AuditingFlag: 1}); err == nil && resp != nil {
		countAuditing = resp.Count
	}
	var countNeedFixLogs int64
	if resp, err := rpcClient.NodeLogRPC().CountNodeLogs(ctx, &pb.CountNodeLogsRequest{
		Role:       nodeconfigs.NodeRoleNode,
		AllServers: true,
		FixedState: int32(configutils.BoolStateNo),
	}); err == nil && resp != nil {
		countNeedFixLogs = resp.Count
	}
	var hasUsers = false
	if resp, err := rpcClient.UserRPC().CountAllEnabledUsers(ctx, &pb.CountAllEnabledUsersRequest{}); err == nil && resp != nil {
		hasUsers = resp.Count > 0
	}
	respondOK(c, gin.H{
		"latestServers":    latestServers,
		"countAuditing":    countAuditing,
		"countNeedFixLogs": countNeedFixLogs,
		"hasUsers":         hasUsers,
	})
}

func handleServerCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Name        string   `json:"name"`
		Type        string   `json:"type"`
		ClusterId   int64    `json:"clusterId"`
		UserId      int64    `json:"userId"`
		GroupIds    []int64  `json:"groupIds"`
		Domains     []string `json:"domains"`
		OriginAddr    string   `json:"originAddr"`
		OriginProto   string   `json:"originProto"`
		Origins       []struct {
			Addr  string `json:"addr"`
			Proto string `json:"proto"`
		} `json:"origins"`
		AccessLogIsOn  bool `json:"accessLogIsOn"`
		WebsocketIsOn  bool `json:"websocketIsOn"`
		CacheIsOn      bool `json:"cacheIsOn"`
		WafIsOn        bool `json:"wafIsOn"`
		RemoteAddrIsOn bool `json:"remoteAddrIsOn"`
		StatIsOn       bool `json:"statIsOn"`
		EnableHTTP  bool     `json:"enableHttp"`
		HttpPort    int      `json:"httpPort"`
		HttpHost    string   `json:"httpHost"`
		EnableHTTPS bool     `json:"enableHttps"`
		HttpsPort   int      `json:"httpsPort"`
		HttpsHost   string   `json:"httpsHost"`
		CertIds     []int64  `json:"certIds"`
		EnableTCP   bool     `json:"enableTcp"`
		TcpPort     int      `json:"tcpPort"`
		TcpHost     string   `json:"tcpHost"`
		EnableTLS   bool     `json:"enableTls"`
		TlsPort     int      `json:"tlsPort"`
		TlsHost     string   `json:"tlsHost"`
		TlsCertIds  []int64  `json:"tlsCertIds"`
		EnableUDP   bool     `json:"enableUdp"`
		UdpPort     int      `json:"udpPort"`
		UdpHost     string   `json:"udpHost"`
		WebRoot     string   `json:"webRoot"`
		Description string   `json:"description"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	if len(req.Name) == 0 {
		if len(req.Domains) > 0 {
			req.Name = strings.TrimSpace(req.Domains[0])
		}
	}
	if len(req.Name) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入网站名称或域名")
		return
	}
	if req.ClusterId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择所属集群")
		return
	}
	if len(req.Type) == 0 {
		req.Type = serverconfigs.ServerTypeHTTPProxy
	}

	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)

	// ServerNames
	var serverNames = []*serverconfigs.ServerNameConfig{}
	var seenNames = map[string]bool{}
	for _, d := range req.Domains {
		d = strings.TrimSpace(d)
		if len(d) > 0 {
			key := strings.ToLower(d)
			if seenNames[key] {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "域名 "+d+" 重复")
				return
			}
			seenNames[key] = true
			serverNames = append(serverNames, &serverconfigs.ServerNameConfig{Name: d})
		}
	}
	serverNamesJSON, _ := json.Marshal(serverNames)
	if len(serverNames) > 0 {
		dupResp, err := rpcClient.ServerRPC().CheckServerNameDuplicationInNodeCluster(ctx, &pb.CheckServerNameDuplicationInNodeClusterRequest{
			ServerNames:   serverconfigs.PlainServerNames(serverNames),
			NodeClusterId: req.ClusterId,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		if len(dupResp.DuplicatedServerNames) > 0 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "域名 "+strings.Join(dupResp.DuplicatedServerNames, ", ")+" 已经被其他网站所占用，不能重复使用")
			return
		}
	}

	// HTTP config
	var httpJSON []byte
	var isHTTPFamily = req.Type == serverconfigs.ServerTypeHTTPProxy || req.Type == serverconfigs.ServerTypeHTTPWeb
	if isHTTPFamily && req.EnableHTTPS {
		httpsPort := req.HttpsPort
		if httpsPort <= 0 {
			httpsPort = 443
		}
		if httpsPort < 1 || httpsPort > 65535 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "HTTPS 端口必须为 1-65535 之间的整数")
			return
		}
		if httpsPort == 80 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "端口80通常是HTTP的端口，不能用在HTTPS上")
			return
		}
		if req.EnableHTTP {
			httpPort := req.HttpPort
			if httpPort <= 0 {
				httpPort = 80
			}
			if httpPort == httpsPort {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "HTTP和HTTPS监听端口不能冲突")
				return
			}
		}
	}
	if isHTTPFamily && (req.EnableHTTP || (!req.EnableHTTPS && req.Type == serverconfigs.ServerTypeHTTPProxy) || req.Type == serverconfigs.ServerTypeHTTPWeb) {
		var port = req.HttpPort
		if port <= 0 {
			port = 80
		}
		var httpConfig = &serverconfigs.HTTPProtocolConfig{}
		httpConfig.IsOn = true
		httpConfig.Listen = []*serverconfigs.NetworkAddressConfig{
			{
				Protocol:  serverconfigs.ProtocolHTTP,
				Host:      strings.TrimSpace(req.HttpHost),
				PortRange: strconv.Itoa(port),
			},
		}
		httpJSON, _ = json.Marshal(httpConfig)
	}

	// HTTPS config
	var httpsJSON []byte
	if isHTTPFamily && req.EnableHTTPS {
		var port = req.HttpsPort
		if port <= 0 {
			port = 443
		}
		var certRefs = []*sslconfigs.SSLCertRef{}
		for _, cid := range req.CertIds {
			if cid > 0 {
				certRefs = append(certRefs, &sslconfigs.SSLCertRef{IsOn: true, CertId: cid})
			}
		}
		var sslPolicyId int64
		if len(certRefs) > 0 {
			certsJSON, _ := json.Marshal(certRefs)
			sslResp, err := rpcClient.SSLPolicyRPC().CreateSSLPolicy(ctx, &pb.CreateSSLPolicyRequest{
				Http2Enabled: true,
				MinVersion:   "TLS 1.1",
				SslCertsJSON: certsJSON,
			})
			if err == nil && sslResp != nil {
				sslPolicyId = sslResp.SslPolicyId
			}
		}
		var httpsConfig = &serverconfigs.HTTPSProtocolConfig{}
		httpsConfig.IsOn = true
		httpsConfig.Listen = []*serverconfigs.NetworkAddressConfig{
			{
				Protocol:  serverconfigs.ProtocolHTTPS,
				Host:      strings.TrimSpace(req.HttpsHost),
				PortRange: strconv.Itoa(port),
			},
		}
		if sslPolicyId > 0 {
			httpsConfig.SSLPolicyRef = &sslconfigs.SSLPolicyRef{IsOn: true, SSLPolicyId: sslPolicyId}
		}
		httpsJSON, _ = json.Marshal(httpsConfig)
	}

	// TCP / TLS / UDP config
	var tcpJSON, tlsJSON, udpJSON []byte
	if req.Type == serverconfigs.ServerTypeTCPProxy {
		if req.EnableTCP || !req.EnableTLS {
			port := req.TcpPort
			if port <= 0 {
				port = 80
			}
			cfg := &serverconfigs.TCPProtocolConfig{}
			cfg.IsOn = true
			cfg.Listen = []*serverconfigs.NetworkAddressConfig{{Protocol: serverconfigs.ProtocolTCP, Host: strings.TrimSpace(req.TcpHost), PortRange: strconv.Itoa(port)}}
			tcpJSON, _ = json.Marshal(cfg)
		}
		if req.EnableTLS {
			port := req.TlsPort
			if port <= 0 {
				port = 443
			}
			cfg := &serverconfigs.TLSProtocolConfig{}
			cfg.IsOn = true
			cfg.Listen = []*serverconfigs.NetworkAddressConfig{{Protocol: serverconfigs.ProtocolTLS, Host: strings.TrimSpace(req.TlsHost), PortRange: strconv.Itoa(port)}}
			var certRefs = []*sslconfigs.SSLCertRef{}
			for _, cid := range req.TlsCertIds {
				if cid > 0 {
					certRefs = append(certRefs, &sslconfigs.SSLCertRef{IsOn: true, CertId: cid})
				}
			}
			if len(certRefs) > 0 {
				certsJSON, _ := json.Marshal(certRefs)
				if sslResp, e := rpcClient.SSLPolicyRPC().CreateSSLPolicy(ctx, &pb.CreateSSLPolicyRequest{Http2Enabled: false, MinVersion: "TLS 1.1", SslCertsJSON: certsJSON}); e == nil && sslResp != nil {
					cfg.SSLPolicyRef = &sslconfigs.SSLPolicyRef{IsOn: true, SSLPolicyId: sslResp.SslPolicyId}
				}
			}
			tlsJSON, _ = json.Marshal(cfg)
		}
	}
	if req.Type == serverconfigs.ServerTypeUDPProxy {
		port := req.UdpPort
		if port <= 0 {
			port = 80
		}
		cfg := &serverconfigs.UDPProtocolConfig{}
		cfg.IsOn = true
		cfg.Listen = []*serverconfigs.NetworkAddressConfig{{Protocol: serverconfigs.ProtocolUDP, Host: strings.TrimSpace(req.UdpHost), PortRange: strconv.Itoa(port)}}
		udpJSON, _ = json.Marshal(cfg)
	}

	// Reverse proxy & origins
	var reverseProxyJSON []byte
	var originInputs = req.Origins
	if len(originInputs) == 0 && strings.TrimSpace(req.OriginAddr) != "" {
		originInputs = append(originInputs, struct {
			Addr  string `json:"addr"`
			Proto string `json:"proto"`
		}{Addr: req.OriginAddr, Proto: req.OriginProto})
	}
	var originRefs = []*serverconfigs.OriginRef{}
	for _, originInput := range originInputs {
		var originAddr = strings.TrimSpace(originInput.Addr)
		if originAddr == "" {
			continue
		}
		var proto = strings.TrimSpace(originInput.Proto)
		if proto == "" {
			proto = strings.TrimSpace(req.OriginProto)
		}
		if proto == "" {
			proto = "http"
		}
		var originHost = originAddr
		var originPort = ""
		if strings.HasPrefix(originHost, "http://") {
			proto = "http"
			originHost = strings.TrimPrefix(originHost, "http://")
		} else if strings.HasPrefix(originHost, "https://") {
			proto = "https"
			originHost = strings.TrimPrefix(originHost, "https://")
		}
		if idx := strings.LastIndex(originHost, ":"); idx > 0 && !strings.Contains(originHost[idx+1:], "]") {
			originPort = originHost[idx+1:]
			originHost = originHost[:idx]
		}
		if len(originPort) == 0 {
			if proto == "https" {
				originPort = "443"
			} else {
				originPort = "80"
			}
		}
		originResp, err := rpcClient.OriginRPC().CreateOrigin(ctx, &pb.CreateOriginRequest{
			Name: originAddr,
			Addr: &pb.NetworkAddress{
				Protocol:  proto,
				Host:      originHost,
				PortRange: originPort,
			},
			IsOn: true,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		originRefs = append(originRefs, &serverconfigs.OriginRef{IsOn: true, OriginId: originResp.OriginId})
	}
	if len(originRefs) > 0 {
		primaryOriginsJSON, _ := json.Marshal(originRefs)
		rpResp, err := rpcClient.ReverseProxyRPC().CreateReverseProxy(ctx, &pb.CreateReverseProxyRequest{
			PrimaryOriginsJSON: primaryOriginsJSON,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		var rpRef = &serverconfigs.ReverseProxyRef{
			IsOn:           true,
			ReverseProxyId: rpResp.ReverseProxyId,
		}
		reverseProxyJSON, _ = json.Marshal(rpRef)
	}

	// Create HTTPWeb only for HTTP family servers
	var webId int64
	if isHTTPFamily {
		var rootJSON []byte
		if webRoot := strings.TrimSpace(req.WebRoot); webRoot != "" || req.Type == serverconfigs.ServerTypeHTTPWeb {
			rootJSON, _ = json.Marshal(map[string]any{
				"isPrior": false,
				"isOn":    true,
				"dir":     webRoot,
				"indexes": []string{"index.html", "index.htm"},
			})
		}
		webResp, err := rpcClient.HTTPWebRPC().CreateHTTPWeb(ctx, &pb.CreateHTTPWebRequest{RootJSON: rootJSON})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		webId = webResp.HttpWebId
	}

	createResp, err := rpcClient.ServerRPC().CreateServer(ctx, &pb.CreateServerRequest{
		UserId:           req.UserId,
		AdminId:          currentAdminID(c),
		Type:             req.Type,
		Name:             req.Name,
		Description:      strings.TrimSpace(req.Description),
		ServerNamesJSON:  serverNamesJSON,
		HttpJSON:         httpJSON,
		HttpsJSON:        httpsJSON,
		TcpJSON:          tcpJSON,
		TlsJSON:          tlsJSON,
		UdpJSON:          udpJSON,
		WebId:            webId,
		ReverseProxyJSON: reverseProxyJSON,
		NodeClusterId:    req.ClusterId,
		ServerGroupIds:   req.GroupIds,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if webId > 0 && req.Type == serverconfigs.ServerTypeHTTPProxy {
		if req.AccessLogIsOn {
			_, _ = rpcClient.HTTPWebRPC().UpdateHTTPWebAccessLog(ctx, &pb.UpdateHTTPWebAccessLogRequest{
				HttpWebId: webId,
				AccessLogJSON: []byte(`{"isPrior":false,"isOn":true,"fields":[1,2,6,7],"status1":true,"status2":true,"status3":true,"status4":true,"status5":true,"storageOnly":false,"storagePolicies":[],"firewallOnly":false}`),
			})
		}
		if req.WebsocketIsOn {
			if wsResp, wsErr := rpcClient.HTTPWebsocketRPC().CreateHTTPWebsocket(ctx, &pb.CreateHTTPWebsocketRequest{
				HandshakeTimeoutJSON: []byte(`{"count":30,"unit":"second"}`),
				AllowAllOrigins:      true,
				RequestSameOrigin:    true,
			}); wsErr == nil && wsResp != nil {
				_, _ = rpcClient.HTTPWebRPC().UpdateHTTPWebWebsocket(ctx, &pb.UpdateHTTPWebWebsocketRequest{
					HttpWebId:     webId,
					WebsocketJSON: jsonBytes(map[string]any{"isPrior": false, "isOn": true, "websocketId": wsResp.WebsocketId}, nil),
				})
			}
		}
		if req.CacheIsOn {
			_, _ = rpcClient.HTTPWebRPC().UpdateHTTPWebCache(ctx, &pb.UpdateHTTPWebCacheRequest{
				HttpWebId: webId,
				CacheJSON: []byte(`{"isPrior":false,"isOn":true,"addStatusHeader":true,"purgeIsOn":false,"purgeKey":"","cacheRefs":[]}`),
			})
		}
		if req.WafIsOn {
			_, _ = rpcClient.HTTPWebRPC().UpdateHTTPWebFirewall(ctx, &pb.UpdateHTTPWebFirewallRequest{
				HttpWebId:    webId,
				FirewallJSON: []byte(`{"isPrior":false,"isOn":true,"firewallPolicyId":0}`),
			})
		}
		var remoteAddrConfig = &serverconfigs.HTTPRemoteAddrConfig{
			IsOn:  true,
			Value: "${rawRemoteAddr}",
			Type:  serverconfigs.HTTPRemoteAddrTypeDefault,
		}
		if req.RemoteAddrIsOn {
			remoteAddrConfig.Value = "${remoteAddr}"
			remoteAddrConfig.Type = serverconfigs.HTTPRemoteAddrTypeProxy
		}
		_, _ = rpcClient.HTTPWebRPC().UpdateHTTPWebRemoteAddr(ctx, &pb.UpdateHTTPWebRemoteAddrRequest{
			HttpWebId:      webId,
			RemoteAddrJSON: jsonBytes(remoteAddrConfig, nil),
		})
		if req.StatIsOn {
			_, _ = rpcClient.HTTPWebRPC().UpdateHTTPWebStat(ctx, &pb.UpdateHTTPWebStatRequest{
				HttpWebId: webId,
				StatJSON:  []byte(`{"isPrior":false,"isOn":true}`),
			})
		}
	}

	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建网站服务 "+req.Name)
	respondOK(c, gin.H{"id": createResp.ServerId})
}

func handleServerDetail(c *gin.Context) {
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)

	resp, err := rpcClient.ServerRPC().FindEnabledServer(ctx, &pb.FindEnabledServerRequest{
		ServerId: serverId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.Server == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到该网站服务")
		return
	}
	var s = resp.Server

	var serverNames = []*serverconfigs.ServerNameConfig{}
	if len(s.ServerNamesJSON) > 0 {
		_ = json.Unmarshal(s.ServerNamesJSON, &serverNames)
	}
	var domains = []string{}
	for _, sn := range serverNames {
		if len(sn.Name) > 0 {
			domains = append(domains, sn.Name)
		}
		domains = append(domains, sn.SubNames...)
	}

	var httpConfig = &serverconfigs.HTTPProtocolConfig{}
	if len(s.HttpJSON) > 0 {
		_ = json.Unmarshal(s.HttpJSON, httpConfig)
	}
	var httpsConfig = &serverconfigs.HTTPSProtocolConfig{}
	if len(s.HttpsJSON) > 0 {
		_ = json.Unmarshal(s.HttpsJSON, httpsConfig)
	}
	var tcpConfig = &serverconfigs.TCPProtocolConfig{}
	if len(s.TcpJSON) > 0 {
		_ = json.Unmarshal(s.TcpJSON, tcpConfig)
	}
	var tlsConfig = &serverconfigs.TLSProtocolConfig{}
	if len(s.TlsJSON) > 0 {
		_ = json.Unmarshal(s.TlsJSON, tlsConfig)
	}
	var udpConfig = &serverconfigs.UDPProtocolConfig{}
	if len(s.UdpJSON) > 0 {
		_ = json.Unmarshal(s.UdpJSON, udpConfig)
	}

	var groupIds = []int64{}
	for _, g := range s.ServerGroups {
		groupIds = append(groupIds, g.Id)
	}

	// Reverse proxy & origins
	var reverseProxyId int64
	var reverseProxyIsOn = false
	var origins = []gin.H{}
	if len(s.ReverseProxyJSON) > 0 {
		var rpRef = &serverconfigs.ReverseProxyRef{}
		if json.Unmarshal(s.ReverseProxyJSON, rpRef) == nil && rpRef.ReverseProxyId > 0 {
			reverseProxyId = rpRef.ReverseProxyId
			reverseProxyIsOn = rpRef.IsOn
			if rpResp, err := rpcClient.ReverseProxyRPC().FindEnabledReverseProxyConfig(ctx, &pb.FindEnabledReverseProxyConfigRequest{
				ReverseProxyId: rpRef.ReverseProxyId,
			}); err == nil && rpResp != nil && len(rpResp.ReverseProxyJSON) > 0 {
				var rpConfig = &serverconfigs.ReverseProxyConfig{}
				if json.Unmarshal(rpResp.ReverseProxyJSON, rpConfig) == nil {
					for _, o := range rpConfig.PrimaryOrigins {
						var addr = ""
						if o.Addr != nil {
							addr = o.Addr.Protocol.String() + "://" + o.Addr.Host
							if len(o.Addr.PortRange) > 0 {
								addr += ":" + o.Addr.PortRange
							}
						}
						origins = append(origins, gin.H{
							"id":     o.Id,
							"name":   o.Name,
							"addr":   addr,
							"weight": o.Weight,
							"isOn":   o.IsOn,
						})
					}
				}
			}
		}
	}

	// Web config
	var webConfig any = nil
	if s.WebId > 0 {
		if webResp, err := rpcClient.HTTPWebRPC().FindEnabledHTTPWebConfig(ctx, &pb.FindEnabledHTTPWebConfigRequest{
			HttpWebId: s.WebId,
		}); err == nil && webResp != nil && len(webResp.HttpWebJSON) > 0 {
			var parsed map[string]any
			if json.Unmarshal(webResp.HttpWebJSON, &parsed) == nil {
				webConfig = parsed
			}
		}
	}

	// DNS CNAME
	var cname = ""
	if dnsResp, err := rpcClient.ServerRPC().FindEnabledServerDNS(ctx, &pb.FindEnabledServerDNSRequest{ServerId: serverId}); err == nil && dnsResp != nil && dnsResp.Domain != nil {
		cname = dnsResp.DnsName + "." + dnsResp.Domain.Name
	}

	var clusterId int64
	var clusterName = ""
	if s.NodeCluster != nil {
		clusterId = s.NodeCluster.Id
		clusterName = s.NodeCluster.Name
	}
	var trafficLimitStatus any = nil
	if len(s.Config) > 0 {
		var serverCfg = &serverconfigs.ServerConfig{}
		if json.Unmarshal(s.Config, serverCfg) == nil && serverCfg.TrafficLimitStatus != nil && serverCfg.TrafficLimitStatus.IsValid() {
			trafficLimitStatus = serverCfg.TrafficLimitStatus
		}
	}

	respondOK(c, gin.H{
		"id":               s.Id,
		"name":             s.Name,
		"description":      s.Description,
		"type":             s.Type,
		"typeName":         serverconfigs.FindServerType(s.Type).GetString("name"),
		"isOn":             s.IsOn,
		"isAuditing":       s.IsAuditing,
		"clusterId":        clusterId,
		"clusterName":      clusterName,
		"userId":           s.UserId,
		"userPlanId":       s.UserPlanId,
		"groupIds":         groupIds,
		"domains":          domains,
		"dnsName":          s.DnsName,
		"cname":            cname,
		"supportCNAME":     s.SupportCNAME,
		"http":             httpConfig,
		"https":            httpsConfig,
		"tcp":              tcpConfig,
		"tls":              tlsConfig,
		"udp":              udpConfig,
		"reverseProxyId":   reverseProxyId,
		"reverseProxyIsOn": reverseProxyIsOn,
		"origins":          origins,
		"webId":              s.WebId,
		"webConfig":          webConfig,
		"trafficLimitStatus": trafficLimitStatus,
	})
}

func handleServerUpdateBasic(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	var req struct {
		Name           string  `json:"name"`
		Description    string  `json:"description"`
		ClusterId      int64   `json:"clusterId"`
		GroupIds       []int64 `json:"groupIds"`
		IsOn           bool    `json:"isOn"`
		KeepOldConfigs bool    `json:"keepOldConfigs"`
		UserId         int64   `json:"userId"`
		UserPlanId     int64   `json:"userPlanId"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.Name)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入网站名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	_, err := rpcClient.ServerRPC().UpdateServerBasic(ctx, &pb.UpdateServerBasicRequest{
		ServerId:       serverId,
		Name:           strings.TrimSpace(req.Name),
		Description:    strings.TrimSpace(req.Description),
		NodeClusterId:  req.ClusterId,
		KeepOldConfigs: req.KeepOldConfigs,
		ServerGroupIds: req.GroupIds,
		IsOn:           req.IsOn,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if req.UserId > 0 {
		if _, err := rpcClient.ServerRPC().UpdateServerUser(ctx, &pb.UpdateServerUserRequest{ServerId: serverId, UserId: req.UserId}); err != nil {
			respondRPCError(c, err)
			return
		}
	} else if req.UserPlanId > 0 {
		if _, err := rpcClient.ServerRPC().UpdateServerUserPlan(ctx, &pb.UpdateServerUserPlanRequest{ServerId: serverId, UserPlanId: req.UserPlanId}); err != nil {
			respondRPCError(c, err)
			return
		}
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改网站基础信息 #"+strconv.FormatInt(serverId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleServerUpdateDomains(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	var req struct {
		Domains     []string                           `json:"domains"`
		ServerNames []*serverconfigs.ServerNameConfig `json:"serverNames"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	serverResp, err := rpcClient.ServerRPC().FindEnabledServer(ctx, &pb.FindEnabledServerRequest{ServerId: serverId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if serverResp.Server == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到该网站服务")
		return
	}
	var oldList = []*serverconfigs.ServerNameConfig{}
	if len(serverResp.Server.ServerNamesJSON) > 0 {
		_ = json.Unmarshal(serverResp.Server.ServerNamesJSON, &oldList)
	}
	var oldByName = map[string]*serverconfigs.ServerNameConfig{}
	for _, sn := range oldList {
		if sn != nil {
			oldByName[strings.ToLower(strings.TrimSpace(sn.Name))] = sn
		}
	}
	var list = []*serverconfigs.ServerNameConfig{}
	var seenList = map[string]bool{}
	if len(req.ServerNames) > 0 {
		for _, sn := range req.ServerNames {
			if sn == nil || strings.TrimSpace(sn.Name) == "" {
				continue
			}
			sn.Name = strings.TrimSpace(sn.Name)
			key := strings.ToLower(sn.Name)
			if seenList[key] {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "域名 "+sn.Name+" 重复")
				return
			}
			seenList[key] = true
			list = append(list, sn)
		}
	} else {
		for _, d := range req.Domains {
			d = strings.TrimSpace(d)
			if len(d) == 0 {
				continue
			}
			key := strings.ToLower(d)
			if seenList[key] {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "域名 "+d+" 重复")
				return
			}
			seenList[key] = true
			if old, ok := oldByName[key]; ok {
				list = append(list, old)
			} else {
				list = append(list, &serverconfigs.ServerNameConfig{Name: d})
			}
		}
	}
	var clusterId int64
	if serverResp.Server.NodeCluster != nil {
		clusterId = serverResp.Server.NodeCluster.Id
	}
	if len(list) > 0 && clusterId > 0 {
		dupResp, err := rpcClient.ServerRPC().CheckServerNameDuplicationInNodeCluster(ctx, &pb.CheckServerNameDuplicationInNodeClusterRequest{
			ServerNames:     serverconfigs.PlainServerNames(list),
			NodeClusterId:   clusterId,
			ExcludeServerId: serverId,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		if len(dupResp.DuplicatedServerNames) > 0 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "域名 "+strings.Join(dupResp.DuplicatedServerNames, ", ")+" 已经被其他网站所占用，不能重复使用")
			return
		}
	}
	dataJSON, _ := json.Marshal(list)
	_, err = rpcClient.ServerRPC().UpdateServerNames(ctx, &pb.UpdateServerNamesRequest{
		ServerId:        serverId,
		ServerNamesJSON: dataJSON,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改网站域名 #"+strconv.FormatInt(serverId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleServerUpdateHTTP(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	var req struct {
		IsOn  bool     `json:"isOn"`
		Ports []string `json:"ports"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	var listens = []*serverconfigs.NetworkAddressConfig{}
	for _, p := range req.Ports {
		p = strings.TrimSpace(p)
		if len(p) > 0 {
			listens = append(listens, &serverconfigs.NetworkAddressConfig{
				Protocol:  serverconfigs.ProtocolHTTP,
				PortRange: p,
			})
		}
	}
	var httpConfig = &serverconfigs.HTTPProtocolConfig{}
	httpConfig.IsOn = req.IsOn
	httpConfig.Listen = listens
	httpJSON, _ := json.Marshal(httpConfig)

	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.ServerRPC().UpdateServerHTTP(adminRPCContext(c, rpcClient), &pb.UpdateServerHTTPRequest{
		ServerId: serverId,
		HttpJSON: httpJSON,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleServerUpdateHTTPS(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	var req struct {
		IsOn    bool     `json:"isOn"`
		Ports   []string `json:"ports"`
		CertIds []int64  `json:"certIds"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)

	var listens = []*serverconfigs.NetworkAddressConfig{}
	for _, p := range req.Ports {
		p = strings.TrimSpace(p)
		if len(p) > 0 {
			listens = append(listens, &serverconfigs.NetworkAddressConfig{
				Protocol:  serverconfigs.ProtocolHTTPS,
				PortRange: p,
			})
		}
	}
	var httpsConfig = &serverconfigs.HTTPSProtocolConfig{}
	httpsConfig.IsOn = req.IsOn
	httpsConfig.Listen = listens
	if len(req.CertIds) > 0 {
		var certRefs = []*sslconfigs.SSLCertRef{}
		for _, cid := range req.CertIds {
			if cid > 0 {
				certRefs = append(certRefs, &sslconfigs.SSLCertRef{IsOn: true, CertId: cid})
			}
		}
		certsJSON, _ := json.Marshal(certRefs)
		sslResp, err := rpcClient.SSLPolicyRPC().CreateSSLPolicy(ctx, &pb.CreateSSLPolicyRequest{
			Http2Enabled: true,
			MinVersion:   "TLS 1.1",
			SslCertsJSON: certsJSON,
		})
		if err == nil && sslResp != nil {
			httpsConfig.SSLPolicyRef = &sslconfigs.SSLPolicyRef{IsOn: true, SSLPolicyId: sslResp.SslPolicyId}
		}
	}
	httpsJSON, _ := json.Marshal(httpsConfig)

	_, err := rpcClient.ServerRPC().UpdateServerHTTPS(ctx, &pb.UpdateServerHTTPSRequest{
		ServerId:  serverId,
		HttpsJSON: httpsJSON,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleServerAddOrigin(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	var req struct {
		Addr   string `json:"addr"`
		Name   string `json:"name"`
		Weight int32  `json:"weight"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.Addr)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入源站地址")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)

	serverResp, err := rpcClient.ServerRPC().FindEnabledServer(ctx, &pb.FindEnabledServerRequest{ServerId: serverId})
	if err != nil || serverResp.Server == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到网站服务")
		return
	}

	var proto = "http"
	var host = strings.TrimSpace(req.Addr)
	if strings.HasPrefix(host, "https://") {
		proto = "https"
		host = strings.TrimPrefix(host, "https://")
	} else if strings.HasPrefix(host, "http://") {
		host = strings.TrimPrefix(host, "http://")
	}
	var port = "80"
	if proto == "https" {
		port = "443"
	}
	if idx := strings.LastIndex(host, ":"); idx > 0 && !strings.Contains(host[idx+1:], "]") {
		port = host[idx+1:]
		host = host[:idx]
	}

	originResp, err := rpcClient.OriginRPC().CreateOrigin(ctx, &pb.CreateOriginRequest{
		Name: strings.TrimSpace(req.Name),
		Addr: &pb.NetworkAddress{
			Protocol:  proto,
			Host:      host,
			PortRange: port,
		},
		Weight: req.Weight,
		IsOn:   true,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var rpRef = &serverconfigs.ReverseProxyRef{}
	if len(serverResp.Server.ReverseProxyJSON) > 0 {
		_ = json.Unmarshal(serverResp.Server.ReverseProxyJSON, rpRef)
	}
	if rpRef.ReverseProxyId == 0 {
		primaryJSON, _ := json.Marshal([]*serverconfigs.OriginRef{{IsOn: true, OriginId: originResp.OriginId}})
		rpResp, err := rpcClient.ReverseProxyRPC().CreateReverseProxy(ctx, &pb.CreateReverseProxyRequest{
			PrimaryOriginsJSON: primaryJSON,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		rpRef = &serverconfigs.ReverseProxyRef{IsOn: true, ReverseProxyId: rpResp.ReverseProxyId}
		rpRefJSON, _ := json.Marshal(rpRef)
		_, err = rpcClient.ServerRPC().UpdateServerReverseProxy(ctx, &pb.UpdateServerReverseProxyRequest{
			ServerId:         serverId,
			ReverseProxyJSON: rpRefJSON,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
	} else {
		rpCfgResp, err := rpcClient.ReverseProxyRPC().FindEnabledReverseProxyConfig(ctx, &pb.FindEnabledReverseProxyConfigRequest{
			ReverseProxyId: rpRef.ReverseProxyId,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		var rpCfg = &serverconfigs.ReverseProxyConfig{}
		_ = json.Unmarshal(rpCfgResp.ReverseProxyJSON, rpCfg)
		var refs = rpCfg.PrimaryOriginRefs
		refs = append(refs, &serverconfigs.OriginRef{IsOn: true, OriginId: originResp.OriginId})
		refsJSON, _ := json.Marshal(refs)
		_, err = rpcClient.ReverseProxyRPC().UpdateReverseProxyPrimaryOrigins(ctx, &pb.UpdateReverseProxyPrimaryOriginsRequest{
			ReverseProxyId: rpRef.ReverseProxyId,
			OriginsJSON:    refsJSON,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
	}

	respondOK(c, gin.H{"originId": originResp.OriginId})
}

func handleServerDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.ServerRPC().DeleteServer(adminRPCContext(c, rpcClient), &pb.DeleteServerRequest{
		ServerId: serverId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "删除网站服务 #"+strconv.FormatInt(serverId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleServerGroupsList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	resp, err := rpcClient.ServerGroupRPC().FindAllEnabledServerGroups(ctx, &pb.FindAllEnabledServerGroupsRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	for _, g := range resp.ServerGroups {
		var countServers int64
		if r, err := rpcClient.ServerRPC().CountAllEnabledServersWithServerGroupId(ctx, &pb.CountAllEnabledServersWithServerGroupIdRequest{ServerGroupId: g.Id}); err == nil && r != nil {
			countServers = r.Count
		}
		items = append(items, gin.H{
			"id":           g.Id,
			"name":         g.Name,
			"countServers": countServers,
		})
	}
	respondOK(c, gin.H{"items": items})
}

func handleServerGroupCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Name string `json:"name"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.Name)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入分组名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.ServerGroupRPC().CreateServerGroup(adminRPCContext(c, rpcClient), &pb.CreateServerGroupRequest{
		Name: strings.TrimSpace(req.Name),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建网站分组 "+req.Name)
	respondOK(c, gin.H{"id": resp.ServerGroupId})
}

func handleServerGroupUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	groupId, ok := parseInt64Param(c, "groupId")
	if !ok {
		return
	}
	var req struct {
		Name string `json:"name"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.Name)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入分组名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.ServerGroupRPC().UpdateServerGroup(adminRPCContext(c, rpcClient), &pb.UpdateServerGroupRequest{
		ServerGroupId: groupId,
		Name:          strings.TrimSpace(req.Name),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleServerGroupDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	groupId, ok := parseInt64Param(c, "groupId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.ServerGroupRPC().DeleteServerGroup(adminRPCContext(c, rpcClient), &pb.DeleteServerGroupRequest{
		ServerGroupId: groupId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}
