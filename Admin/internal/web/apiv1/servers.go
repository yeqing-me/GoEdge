// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/sslconfigs"
	"github.com/gin-gonic/gin"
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
			NodeClusterId: clusterId,
			ServerGroupId: groupId,
			UserId:        userId,
			Keyword:       keyword,
			AuditingFlag:  auditingFlag,
			Offset:        offset,
			Size:          size,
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

			items = append(items, gin.H{
				"id":           s.Id,
				"name":         s.Name,
				"type":         s.Type,
				"typeName":     serverconfigs.FindServerType(s.Type).GetString("name"),
				"isOn":         s.IsOn,
				"isAuditing":   s.IsAuditing,
				"clusterId":    sClusterId,
				"clusterName":  clusterName,
				"userId":       s.UserId,
				"userName":     userName,
				"domains":      domains,
				"groupIds":     groupIds,
				"groupNames":   groupNames,
				"dnsName":      s.DnsName,
				"cname":        cname,
				"supportCNAME": s.SupportCNAME,
			})
		}
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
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
		OriginAddr  string   `json:"originAddr"`
		OriginProto string   `json:"originProto"`
		EnableHTTP  bool     `json:"enableHttp"`
		HttpPort    int      `json:"httpPort"`
		EnableHTTPS bool     `json:"enableHttps"`
		HttpsPort   int      `json:"httpsPort"`
		CertIds     []int64  `json:"certIds"`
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
	for _, d := range req.Domains {
		d = strings.TrimSpace(d)
		if len(d) > 0 {
			serverNames = append(serverNames, &serverconfigs.ServerNameConfig{Name: d})
		}
	}
	serverNamesJSON, _ := json.Marshal(serverNames)

	// HTTP config
	var httpJSON []byte
	if req.EnableHTTP || (!req.EnableHTTPS && req.Type == serverconfigs.ServerTypeHTTPProxy) {
		var port = req.HttpPort
		if port <= 0 {
			port = 80
		}
		var httpConfig = &serverconfigs.HTTPProtocolConfig{}
		httpConfig.IsOn = true
		httpConfig.Listen = []*serverconfigs.NetworkAddressConfig{
			{
				Protocol:  serverconfigs.ProtocolHTTP,
				PortRange: strconv.Itoa(port),
			},
		}
		httpJSON, _ = json.Marshal(httpConfig)
	}

	// HTTPS config
	var httpsJSON []byte
	if req.EnableHTTPS {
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
				PortRange: strconv.Itoa(port),
			},
		}
		if sslPolicyId > 0 {
			httpsConfig.SSLPolicyRef = &sslconfigs.SSLPolicyRef{IsOn: true, SSLPolicyId: sslPolicyId}
		}
		httpsJSON, _ = json.Marshal(httpsConfig)
	}

	// Reverse proxy & origin
	var reverseProxyJSON []byte
	req.OriginAddr = strings.TrimSpace(req.OriginAddr)
	if len(req.OriginAddr) > 0 {
		var proto = strings.TrimSpace(req.OriginProto)
		if len(proto) == 0 {
			proto = "http"
		}
		var originHost = req.OriginAddr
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
			Name: req.OriginAddr,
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
		var originRefs = []*serverconfigs.OriginRef{
			{IsOn: true, OriginId: originResp.OriginId},
		}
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

	// Create HTTPWeb
	webResp, err := rpcClient.HTTPWebRPC().CreateHTTPWeb(ctx, &pb.CreateHTTPWebRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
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
		WebId:            webResp.HttpWebId,
		ReverseProxyJSON: reverseProxyJSON,
		NodeClusterId:    req.ClusterId,
		ServerGroupIds:   req.GroupIds,
	})
	if err != nil {
		respondRPCError(c, err)
		return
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
		"groupIds":         groupIds,
		"domains":          domains,
		"dnsName":          s.DnsName,
		"cname":            cname,
		"supportCNAME":     s.SupportCNAME,
		"http":             httpConfig,
		"https":            httpsConfig,
		"reverseProxyId":   reverseProxyId,
		"reverseProxyIsOn": reverseProxyIsOn,
		"origins":          origins,
		"webId":            s.WebId,
		"webConfig":        webConfig,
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
		Name        string  `json:"name"`
		Description string  `json:"description"`
		ClusterId   int64   `json:"clusterId"`
		GroupIds    []int64 `json:"groupIds"`
		IsOn        bool    `json:"isOn"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(strings.TrimSpace(req.Name)) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入网站名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.ServerRPC().UpdateServerBasic(adminRPCContext(c, rpcClient), &pb.UpdateServerBasicRequest{
		ServerId:       serverId,
		Name:           strings.TrimSpace(req.Name),
		Description:    strings.TrimSpace(req.Description),
		NodeClusterId:  req.ClusterId,
		ServerGroupIds: req.GroupIds,
		IsOn:           req.IsOn,
	})
	if err != nil {
		respondRPCError(c, err)
		return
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
		Domains []string `json:"domains"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	var list = []*serverconfigs.ServerNameConfig{}
	for _, d := range req.Domains {
		d = strings.TrimSpace(d)
		if len(d) > 0 {
			list = append(list, &serverconfigs.ServerNameConfig{Name: d})
		}
	}
	dataJSON, _ := json.Marshal(list)

	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.ServerRPC().UpdateServerNames(adminRPCContext(c, rpcClient), &pb.UpdateServerNamesRequest{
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
