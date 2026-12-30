// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"context"
	"encoding/json"
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/dao"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/shared"
	"github.com/gin-gonic/gin"
)

const (
	webOwnerServer   = "server"
	webOwnerGroup    = "group"
	webOwnerLocation = "location"
)

var webSectionFields = map[string]string{
	"compression":  "compression",
	"referers":     "referers",
	"userAgent":    "userAgent",
	"accessLog":    "accessLog",
	"stat":         "statRef",
	"cache":        "cache",
	"remoteAddr":   "remoteAddr",
	"requestLimit": "requestLimit",
	"charset":      "charset",
	"webp":         "webp",
	"redirects":    "hostRedirects",
	"rewrite":      "rewriteRefs",
	"waf":          "firewallRef",
	"access":       "auth",
	"websocket":    "websocketRef",
	"fastcgi":      "fastcgiRef",
}

func parseJSONMap(data []byte) map[string]any {
	var m = map[string]any{}
	if len(data) > 0 {
		_ = json.Unmarshal(data, &m)
	}
	if m == nil {
		m = map[string]any{}
	}
	return m
}

func bindJSONMap(c *gin.Context) (map[string]any, bool) {
	var body = map[string]any{}
	if err := c.ShouldBindJSON(&body); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return nil, false
	}
	return body, true
}

func valueFromBodyBody(body map[string]any, key string) any {
	if v, ok := body[key]; ok {
		return v
	}
	if v, ok := body["value"]; ok {
		return v
	}
	return nil
}

func jsonBytes(v any, fallback any) []byte {
	if v == nil {
		v = fallback
	}
	data, err := json.Marshal(v)
	if err != nil {
		return nil
	}
	return data
}

func loadWebOwnerConfig(rpcClient *rpc.RPCClient, c *gin.Context, ownerKind string, ownerId int64) (int64, map[string]any, error) {
	var webJSON []byte
	var err error
	switch ownerKind {
	case webOwnerServer:
		resp, e := rpcClient.ServerRPC().FindAndInitServerWebConfig(adminRPCContext(c, rpcClient), &pb.FindAndInitServerWebConfigRequest{ServerId: ownerId})
		if e != nil {
			return 0, nil, e
		}
		webJSON = resp.WebJSON
	case webOwnerGroup:
		resp, e := rpcClient.ServerGroupRPC().FindAndInitServerGroupWebConfig(adminRPCContext(c, rpcClient), &pb.FindAndInitServerGroupWebConfigRequest{ServerGroupId: ownerId})
		if e != nil {
			return 0, nil, e
		}
		webJSON = resp.WebJSON
	case webOwnerLocation:
		resp, e := rpcClient.HTTPLocationRPC().FindAndInitHTTPLocationWebConfig(adminRPCContext(c, rpcClient), &pb.FindAndInitHTTPLocationWebConfigRequest{LocationId: ownerId})
		if e != nil {
			return 0, nil, e
		}
		webJSON = resp.WebJSON
	default:
		err = &ownerNotFoundError{kind: ownerKind}
	}
	if err != nil {
		return 0, nil, err
	}
	webCfg := parseJSONMap(webJSON)
	var webId int64
	if v, ok := webCfg["id"].(float64); ok {
		webId = int64(v)
	}
	return webId, webCfg, nil
}

type ownerNotFoundError struct{ kind string }

func (e *ownerNotFoundError) Error() string { return "unknown config owner: " + e.kind }

func ownerIdFromContext(c *gin.Context, ownerKind string) (int64, bool) {
	var param = "serverId"
	if ownerKind == webOwnerGroup {
		param = "groupId"
	} else if ownerKind == webOwnerLocation {
		param = "locationId"
	}
	return parseInt64Param(c, param)
}

func serverConfigById(rpcClient *rpc.RPCClient, ctx *gin.Context, serverId int64) (*pb.Server, map[string]any, bool) {
	resp, err := rpcClient.ServerRPC().FindEnabledServer(adminRPCContext(ctx, rpcClient), &pb.FindEnabledServerRequest{ServerId: serverId})
	if err != nil {
		respondRPCError(ctx, err)
		return nil, nil, false
	}
	if resp.Server == nil {
		respondError(ctx, http.StatusNotFound, errorCodeNotFound, "找不到该网站服务")
		return nil, nil, false
	}
	return resp.Server, parseJSONMap(resp.Server.Config), true
}

func ensureHeaderPolicy(rpcClient *rpc.RPCClient, ctx gin.Context, webId int64, isRequest bool) (int64, error) {
	webResp, err := rpcClient.HTTPWebRPC().FindEnabledHTTPWebConfig(adminRPCContext(&ctx, rpcClient), &pb.FindEnabledHTTPWebConfigRequest{HttpWebId: webId})
	if err != nil {
		return 0, err
	}
	webCfg := parseJSONMap(webResp.HttpWebJSON)
	var refKey = "responseHeaderPolicyRef"
	if isRequest {
		refKey = "requestHeaderPolicyRef"
	}
	if ref, ok := webCfg[refKey].(map[string]any); ok {
		if id, ok := ref["headerPolicyId"].(float64); ok && id > 0 {
			return int64(id), nil
		}
	}
	createResp, err := rpcClient.HTTPHeaderPolicyRPC().CreateHTTPHeaderPolicy(adminRPCContext(&ctx, rpcClient), &pb.CreateHTTPHeaderPolicyRequest{})
	if err != nil {
		return 0, err
	}
	refJSON, _ := json.Marshal(shared.HTTPHeaderPolicyRef{IsOn: true, IsPrior: false, HeaderPolicyId: createResp.HttpHeaderPolicyId})
	if isRequest {
		_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebRequestHeader(adminRPCContext(&ctx, rpcClient), &pb.UpdateHTTPWebRequestHeaderRequest{HttpWebId: webId, HeaderJSON: refJSON})
	} else {
		_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebResponseHeader(adminRPCContext(&ctx, rpcClient), &pb.UpdateHTTPWebResponseHeaderRequest{HttpWebId: webId, HeaderJSON: refJSON})
	}
	return createResp.HttpHeaderPolicyId, err
}

func loadHeaderPolicyDetail(rpcClient *rpc.RPCClient, ctx *gin.Context, webCfg map[string]any, isRequest bool) gin.H {
	var refKey = "responseHeaderPolicyRef"
	var policyKey = "responseHeaderPolicy"
	if isRequest {
		refKey = "requestHeaderPolicyRef"
		policyKey = "requestHeaderPolicy"
	}
	var result = gin.H{"ref": webCfg[refKey], "policy": webCfg[policyKey], "headers": []gin.H{}}
	policyId := int64(0)
	if ref, ok := webCfg[refKey].(map[string]any); ok {
		policyId = int64Number(ref["headerPolicyId"])
	}
	if policyId <= 0 {
		return result
	}
	policyResp, err := rpcClient.HTTPHeaderPolicyRPC().FindEnabledHTTPHeaderPolicyConfig(adminRPCContext(ctx, rpcClient), &pb.FindEnabledHTTPHeaderPolicyConfigRequest{HttpHeaderPolicyId: policyId})
	if err != nil {
		return result
	}
	var policy = &shared.HTTPHeaderPolicy{}
	if json.Unmarshal(policyResp.HttpHeaderPolicyJSON, policy) != nil {
		return result
	}
	result["policy"] = parseJSONMap(policyResp.HttpHeaderPolicyJSON)
	var headers = []gin.H{}
	for _, ref := range policy.SetHeaderRefs {
		if ref == nil || ref.HeaderId <= 0 {
			continue
		}
		headerResp, err := rpcClient.HTTPHeaderRPC().FindEnabledHTTPHeaderConfig(adminRPCContext(ctx, rpcClient), &pb.FindEnabledHTTPHeaderConfigRequest{HeaderId: ref.HeaderId})
		if err == nil && headerResp != nil && len(headerResp.HeaderJSON) > 0 {
			item := parseJSONMap(headerResp.HeaderJSON)
			headers = append(headers, gin.H{"ref": ref, "config": item})
		}
	}
	result["headers"] = headers
	return result
}

func getWebSettingsSection(rpcClient *rpc.RPCClient, ctx *gin.Context, ownerKind string, ownerId int64, section string) (gin.H, bool) {
	webId, webCfg, err := loadWebOwnerConfig(rpcClient, ctx, ownerKind, ownerId)
	if err != nil {
		respondRPCError(ctx, err)
		return nil, false
	}
	if section == "waf" && (ownerKind == webOwnerGroup || ownerKind == webOwnerServer) {
		firewallRefMap := parseJSONMap(jsonBytes(webCfg["firewallRef"], map[string]any{}))
		policyId := int64Number(firewallRefMap["firewallPolicyId"])
		if policyId <= 0 {
			var serverGroupId int64
			var serverId int64
			if ownerKind == webOwnerGroup {
				serverGroupId = ownerId
			} else {
				serverId = ownerId
			}
			newPolicyId, err := dao.SharedHTTPWebDAO.InitEmptyHTTPFirewallPolicy(adminRPCContext(ctx, rpcClient), serverGroupId, serverId, webId, boolValue(firewallRefMap["isOn"]))
			if err == nil && newPolicyId > 0 {
				firewallRefMap["firewallPolicyId"] = newPolicyId
				firewallRefMap["isOn"] = true
				policyId = newPolicyId
			}
		}
		return gin.H{"waf": firewallRefMap, "firewallPolicyId": policyId, "webId": webId}, true
	}
	if ownerKind == webOwnerServer {
		switch section {
		case "http":
			_, serverCfg, ok := serverConfigById(rpcClient, ctx, ownerId)
			if !ok {
				return nil, false
			}
			return gin.H{"http": serverCfg["http"], "redirectToHTTPS": webCfg["redirectToHTTPS"]}, true
		case "https":
			_, serverCfg, ok := serverConfigById(rpcClient, ctx, ownerId)
			if !ok {
				return nil, false
			}
			var httpsCfg = serverCfg["https"]
			var sslPolicy any = nil
			if httpsMap, ok := httpsCfg.(map[string]any); ok {
				var policyId = int64Number(httpsMap["sslPolicyId"])
				if ref, ok := httpsMap["sslPolicyRef"].(map[string]any); ok {
					policyId = int64Number(ref["sslPolicyId"])
				}
				if policyId > 0 {
					if pResp, e := rpcClient.SSLPolicyRPC().FindEnabledSSLPolicyConfig(adminRPCContext(ctx, rpcClient), &pb.FindEnabledSSLPolicyConfigRequest{SslPolicyId: policyId}); e == nil && pResp != nil {
						sslPolicy = parseJSONMap(pResp.SslPolicyJSON)
					}
				}
			}
			return gin.H{"https": httpsCfg, "sslPolicy": sslPolicy}, true
		case "tcp":
			_, serverCfg, ok := serverConfigById(rpcClient, ctx, ownerId)
			if !ok {
				return nil, false
			}
			return gin.H{"tcp": serverCfg["tcp"]}, true
		case "tls":
			_, serverCfg, ok := serverConfigById(rpcClient, ctx, ownerId)
			if !ok {
				return nil, false
			}
			var tlsCfg = serverCfg["tls"]
			var sslPolicy any = nil
			if tlsMap, ok := tlsCfg.(map[string]any); ok {
				var policyId = int64Number(tlsMap["sslPolicyId"])
				if ref, ok := tlsMap["sslPolicyRef"].(map[string]any); ok {
					policyId = int64Number(ref["sslPolicyId"])
				}
				if policyId > 0 {
					if pResp, e := rpcClient.SSLPolicyRPC().FindEnabledSSLPolicyConfig(adminRPCContext(ctx, rpcClient), &pb.FindEnabledSSLPolicyConfigRequest{SslPolicyId: policyId}); e == nil && pResp != nil {
						sslPolicy = parseJSONMap(pResp.SslPolicyJSON)
					}
				}
			}
			return gin.H{"tls": tlsCfg, "sslPolicy": sslPolicy}, true
		case "udp":
			_, serverCfg, ok := serverConfigById(rpcClient, ctx, ownerId)
			if !ok {
				return nil, false
			}
			return gin.H{"udp": serverCfg["udp"]}, true
		case "dns":
			dnsResp, e := rpcClient.ServerRPC().FindEnabledServerDNS(adminRPCContext(ctx, rpcClient), &pb.FindEnabledServerDNSRequest{ServerId: ownerId})
			if e != nil {
				respondRPCError(ctx, e)
				return nil, false
			}
			var domainName = ""
			if dnsResp.Domain != nil {
				domainName = dnsResp.Domain.Name
			}
			return gin.H{"dnsName": dnsResp.DnsName, "domainName": domainName, "supportCNAME": dnsResp.SupportCNAME}, true
		case "traffic":
			resp, e := rpcClient.ServerRPC().FindEnabledServerTrafficLimit(adminRPCContext(ctx, rpcClient), &pb.FindEnabledServerTrafficLimitRequest{ServerId: ownerId})
			if e != nil {
				respondRPCError(ctx, e)
				return nil, false
			}
			return gin.H{"trafficLimit": parseJSONMap(resp.TrafficLimitJSON)}, true
		case "unix":
			return gin.H{"available": false, "unix": gin.H{}}, true
		case "rewrite":
			rules := webCfg["rewriteRules"]
			if rules == nil {
				rules = []any{}
			}
			return gin.H{"rewrite": rules, "rewriteRefs": webCfg["rewriteRefs"], "webId": webId}, true
		case "reverseProxy":
			initResp, e := rpcClient.ServerRPC().FindAndInitServerReverseProxyConfig(adminRPCContext(ctx, rpcClient), &pb.FindAndInitServerReverseProxyConfigRequest{ServerId: ownerId})
			if e != nil {
				respondRPCError(ctx, e)
				return nil, false
			}
			var ref = parseJSONMap(initResp.ReverseProxyRefJSON)
			var rpMap = map[string]any{}
			if rpId := int64Number(ref["reverseProxyId"]); rpId > 0 {
				if cfgResp, e := rpcClient.ReverseProxyRPC().FindEnabledReverseProxyConfig(adminRPCContext(ctx, rpcClient), &pb.FindEnabledReverseProxyConfigRequest{ReverseProxyId: rpId}); e == nil && cfgResp != nil {
					rpMap = parseJSONMap(cfgResp.ReverseProxyJSON)
				}
			}
			return gin.H{"reverseProxyRef": ref, "reverseProxy": rpMap}, true
		}
	}

	if ownerKind == webOwnerLocation && section == "reverseProxy" {
		resp, err := rpcClient.HTTPLocationRPC().FindAndInitHTTPLocationReverseProxyConfig(adminRPCContext(ctx, rpcClient), &pb.FindAndInitHTTPLocationReverseProxyConfigRequest{LocationId: ownerId})
		if err != nil {
			respondRPCError(ctx, err)
			return nil, false
		}
		return gin.H{"reverseProxyRef": parseJSONMap(resp.ReverseProxyRefJSON), "reverseProxy": parseJSONMap(resp.ReverseProxyJSON)}, true
	}
	if ownerKind == webOwnerLocation && section == "http" {
		return gin.H{"redirectToHTTPS": webCfg["redirectToHTTPS"], "webId": webId}, true
	}
	if ownerKind == webOwnerLocation && section == "rewrite" {
		rules := webCfg["rewriteRules"]
		if rules == nil {
			rules = []any{}
		}
		return gin.H{"rewrite": rules, "rewriteRules": rules, "rewriteRefs": webCfg["rewriteRefs"], "webId": webId}, true
	}

	switch section {
	case "locations":
		return gin.H{"locations": webCfg["locations"], "locationRefs": webCfg["locationRefs"], "webId": webId}, true
	case "pages":
		return gin.H{"pages": webCfg["pages"], "shutdown": webCfg["shutdown"], "enableGlobalPages": webCfg["enableGlobalPages"], "webId": webId}, true
	case "headers":
		return gin.H{
			"request":  loadHeaderPolicyDetail(rpcClient, ctx, webCfg, true),
			"response": loadHeaderPolicyDetail(rpcClient, ctx, webCfg, false),
			"webId":    webId,
		}, true
	case "common":
		return gin.H{"mergeSlashes": webCfg["mergeSlashes"], "webId": webId}, true
	case "web":
		return gin.H{"root": webCfg["root"], "webId": webId}, true
	default:
		if field, ok := webSectionFields[section]; ok {
			result := gin.H{section: webCfg[field], "webId": webId}
			switch section {
			case "fastcgi":
				result["fastcgiList"] = webCfg["fastcgiList"]
				result["fastcgiRef"] = webCfg["fastcgiRef"]
			case "websocket":
				result["websocketRef"] = webCfg["websocketRef"]
				result["websocketConfig"] = webCfg["websocket"]
			}
			return result, true
		}
	}
	respondError(ctx, http.StatusNotFound, errorCodeNotFound, "未知的设置项: "+section)
	return nil, false
}

func handleWebSettingsGet(ownerKind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		rpcClient, ok := getRPC(c)
		if !ok {
			return
		}
		ownerId, ok := ownerIdFromContext(c, ownerKind)
		if !ok {
			return
		}
		section := strings.TrimSpace(c.Param("section"))
		if section == "" {
			section = "basic"
		}
		data, ok := getWebSettingsSection(rpcClient, c, ownerKind, ownerId, section)
		if !ok {
			return
		}
		data["section"] = section
		respondOK(c, data)
	}
}

func updateReverseProxySettings(rpcClient *rpc.RPCClient, ctx *gin.Context, reverseProxyId int64, cfg map[string]any) error {
	_, err := rpcClient.ReverseProxyRPC().UpdateReverseProxy(adminRPCContext(ctx, rpcClient), &pb.UpdateReverseProxyRequest{
		ReverseProxyId:           reverseProxyId,
		RequestHostType:          int32(int64Number(cfg["requestHostType"])),
		RequestHost:              stringValue(cfg["requestHost"]),
		RequestHostExcludingPort: boolValue(cfg["requestHostExcludingPort"]),
		RequestURI:               stringValue(cfg["requestURI"]),
		StripPrefix:              stringValue(cfg["stripPrefix"]),
		AutoFlush:                boolValue(cfg["autoFlush"]),
		AddHeaders:               stringSlice(cfg["addHeaders"]),
		ConnTimeoutJSON:          jsonBytes(cfg["connTimeout"], map[string]any{"count": 0, "unit": "second"}),
		ReadTimeoutJSON:          jsonBytes(cfg["readTimeout"], map[string]any{"count": 0, "unit": "second"}),
		IdleTimeoutJSON:          jsonBytes(cfg["idleTimeout"], map[string]any{"count": 0, "unit": "second"}),
		MaxConns:                 int32(int64Number(cfg["maxConns"])),
		MaxIdleConns:             int32(int64Number(cfg["maxIdleConns"])),
		ProxyProtocolJSON:        jsonBytes(cfg["proxyProtocol"], nil),
		FollowRedirects:          boolValue(cfg["followRedirects"]),
		Retry50X:                 boolValue(cfg["retry50X"]),
		Retry40X:                 boolValue(cfg["retry40X"]),
	})
	if err != nil {
		return err
	}
	if scheduling, ok := cfg["scheduling"].(map[string]any); ok && len(scheduling) > 0 {
		_, err = rpcClient.ReverseProxyRPC().UpdateReverseProxyScheduling(adminRPCContext(ctx, rpcClient), &pb.UpdateReverseProxySchedulingRequest{
			ReverseProxyId: reverseProxyId,
			SchedulingJSON: jsonBytes(scheduling, nil),
		})
	}
	return err
}

func applySSLPolicyFromBody(rpcClient *rpc.RPCClient, ctx *gin.Context, rpcCtx context.Context, body map[string]any, protocolMap map[string]any) error {
	policy, ok := body["sslPolicy"].(map[string]any)
	if !ok {
		return nil
	}
	var policyId = int64Number(policy["id"])
	var certRefs = policy["certRefs"]
	if certRefs == nil {
		certRefs = policy["sslCerts"]
	}
	if certRefs == nil && policyId > 0 {
		if existingResp, e := rpcClient.SSLPolicyRPC().FindEnabledSSLPolicyConfig(rpcCtx, &pb.FindEnabledSSLPolicyConfigRequest{SslPolicyId: policyId}); e == nil && existingResp != nil {
			existingMap := parseJSONMap(existingResp.SslPolicyJSON)
			if v, ok := existingMap["certRefs"]; ok {
				certRefs = v
			} else if certs, ok := existingMap["certs"].([]any); ok {
				var refs = []any{}
				for _, raw := range certs {
					if m, ok := raw.(map[string]any); ok && int64Number(m["id"]) > 0 {
						refs = append(refs, map[string]any{"isOn": true, "certId": int64Number(m["id"])})
					}
				}
				if len(refs) > 0 {
					certRefs = refs
				}
			}
		}
	}
	var hsts = policy["hsts"]
	var policyErr error
	if policyId > 0 {
		_, policyErr = rpcClient.SSLPolicyRPC().UpdateSSLPolicy(rpcCtx, &pb.UpdateSSLPolicyRequest{
			SslPolicyId:       policyId,
			Http2Enabled:      boolValue(policy["http2Enabled"]),
			Http3Enabled:      boolValue(policy["http3Enabled"]),
			MinVersion:        stringValue(policy["minVersion"]),
			SslCertsJSON:      jsonBytes(certRefs, nil),
			HstsJSON:          jsonBytes(hsts, nil),
			ClientAuthType:    int32(int64Number(policy["clientAuthType"])),
			ClientCACertsJSON: jsonBytes(policy["clientCARefs"], nil),
			CipherSuites:      stringSlice(policy["cipherSuites"]),
			CipherSuitesIsOn:  boolValue(policy["cipherSuitesIsOn"]),
			OcspIsOn:          boolValue(policy["ocspIsOn"]),
		})
	} else if certRefs != nil {
		var createResp *pb.CreateSSLPolicyResponse
		createResp, policyErr = rpcClient.SSLPolicyRPC().CreateSSLPolicy(rpcCtx, &pb.CreateSSLPolicyRequest{
			Http2Enabled:      boolValue(policy["http2Enabled"]),
			Http3Enabled:      boolValue(policy["http3Enabled"]),
			MinVersion:        stringValue(policy["minVersion"]),
			SslCertsJSON:      jsonBytes(certRefs, nil),
			HstsJSON:          jsonBytes(hsts, nil),
			ClientAuthType:    int32(int64Number(policy["clientAuthType"])),
			ClientCACertsJSON: jsonBytes(policy["clientCARefs"], nil),
			CipherSuites:      stringSlice(policy["cipherSuites"]),
			CipherSuitesIsOn:  boolValue(policy["cipherSuitesIsOn"]),
			OcspIsOn:          boolValue(policy["ocspIsOn"]),
		})
		if createResp != nil {
			policyId = createResp.SslPolicyId
		}
	}
	if policyErr != nil {
		return policyErr
	}
	if policyId > 0 {
		protocolMap["sslPolicyRef"] = map[string]any{"isOn": true, "sslPolicyId": policyId}
	}
	return nil
}

func updateRewriteRulesSection(rpcClient *rpc.RPCClient, ctx *gin.Context, ownerKind string, ownerId int64, body map[string]any) bool {
	rpcCtx := adminRPCContext(ctx, rpcClient)
	webId, _, err := loadWebOwnerConfig(rpcClient, ctx, ownerKind, ownerId)
	if err != nil {
		respondRPCError(ctx, err)
		return false
	}
	rawRules, _ := body["value"].([]any)
	if rawRules == nil {
		rawRules, _ = body["rewrite"].([]any)
	}
	if rawRules == nil {
		rawRules, _ = body["rewriteRules"].([]any)
	}
	refs := []gin.H{}
	for _, raw := range rawRules {
		rule, _ := raw.(map[string]any)
		if rule == nil {
			continue
		}
		pattern := stringValue(rule["pattern"])
		replace := stringValue(rule["replace"])
		if strings.TrimSpace(pattern) == "" || strings.TrimSpace(replace) == "" {
			respondError(ctx, http.StatusBadRequest, errorCodeBadRequest, "请填写重写规则的匹配规则和目标 URL")
			return false
		}
		mode := stringValue(rule["mode"])
		if mode == "" {
			mode = "proxy"
		}
		redirectStatus := int32(int64Number(rule["redirectStatus"]))
		if redirectStatus <= 0 {
			redirectStatus = 307
		}
		var ruleId = int64Number(rule["id"])
		withQuery := true
		if _, ok := rule["withQuery"]; ok {
			withQuery = boolValue(rule["withQuery"])
		}
		if ruleId > 0 {
			if _, err := rpcClient.HTTPRewriteRuleRPC().UpdateHTTPRewriteRule(rpcCtx, &pb.UpdateHTTPRewriteRuleRequest{
				RewriteRuleId:  ruleId,
				Pattern:        pattern,
				Replace:        replace,
				Mode:           mode,
				RedirectStatus: redirectStatus,
				ProxyHost:      stringValue(rule["proxyHost"]),
				WithQuery:      withQuery,
				IsBreak:        boolValue(rule["isBreak"]),
				IsOn:           rule["isOn"] == nil || boolValue(rule["isOn"]),
				CondsJSON:      jsonBytes(rule["conds"], nil),
			}); err != nil {
				respondRPCError(ctx, err)
				return false
			}
		} else {
			createResp, err := rpcClient.HTTPRewriteRuleRPC().CreateHTTPRewriteRule(rpcCtx, &pb.CreateHTTPRewriteRuleRequest{
				Pattern:        pattern,
				Replace:        replace,
				Mode:           mode,
				RedirectStatus: redirectStatus,
				ProxyHost:      stringValue(rule["proxyHost"]),
				WithQuery:      withQuery,
				IsBreak:        boolValue(rule["isBreak"]),
				IsOn:           rule["isOn"] == nil || boolValue(rule["isOn"]),
				CondsJSON:      jsonBytes(rule["conds"], nil),
			})
			if err != nil {
				respondRPCError(ctx, err)
				return false
			}
			ruleId = createResp.RewriteRuleId
		}
		refs = append(refs, gin.H{"isOn": rule["isOn"] == nil || boolValue(rule["isOn"]), "rewriteRuleId": ruleId})
	}
	if _, err := rpcClient.HTTPWebRPC().UpdateHTTPWebRewriteRules(rpcCtx, &pb.UpdateHTTPWebRewriteRulesRequest{
		HttpWebId:        webId,
		RewriteRulesJSON: jsonBytes(refs, []any{}),
	}); err != nil {
		respondRPCError(ctx, err)
		return false
	}
	return true
}

type portInterval struct {
	start int
	end   int
}

func parsePortRange(portRange string) (portInterval, bool) {
	portRange = strings.TrimSpace(portRange)
	if portRange == "" {
		return portInterval{}, false
	}
	parts := strings.Split(portRange, "-")
	if len(parts) == 1 {
		port, err := strconv.Atoi(parts[0])
		if err != nil {
			return portInterval{}, false
		}
		return portInterval{start: port, end: port}, true
	}
	if len(parts) == 2 {
		start, err1 := strconv.Atoi(parts[0])
		end, err2 := strconv.Atoi(parts[1])
		if err1 != nil || err2 != nil || end < start {
			return portInterval{}, false
		}
		return portInterval{start: start, end: end}, true
	}
	return portInterval{}, false
}

func extractListenPorts(cfg map[string]any) ([]portInterval, string) {
	if cfg == nil {
		return nil, ""
	}
	if cfg["isOn"] != nil && !boolValue(cfg["isOn"]) {
		return nil, ""
	}
	rawList, _ := cfg["listen"].([]any)
	result := []portInterval{}
	for _, raw := range rawList {
		m, _ := raw.(map[string]any)
		if m == nil {
			continue
		}
		interval, ok := parsePortRange(stringValue(m["portRange"]))
		if !ok {
			continue
		}
		if interval.start < 1 || interval.end > 65535 {
			return nil, "绑定的端口地址必须在 1-65535 之间"
		}
		result = append(result, interval)
	}
	return result, ""
}

func validateWebListenConfig(cfg map[string]any, isHTTPS bool, otherCfg map[string]any) string {
	ports, errMsg := extractListenPorts(cfg)
	if errMsg != "" {
		return errMsg
	}
	for _, interval := range ports {
		if isHTTPS && interval.start <= 80 && interval.end >= 80 {
			return "端口80通常是HTTP的端口，不能用在HTTPS上"
		}
	}
	if otherCfg == nil {
		return ""
	}
	otherPorts, _ := extractListenPorts(otherCfg)
	for _, a := range ports {
		for _, b := range otherPorts {
			if a.start <= b.end && b.start <= a.end {
				return "HTTP和HTTPS监听端口不能冲突"
			}
		}
	}
	return ""
}

func updateWebSettingsSection(rpcClient *rpc.RPCClient, ctx *gin.Context, ownerKind string, ownerId int64, section string, body map[string]any) bool {
	rpcCtx := adminRPCContext(ctx, rpcClient)

	if section == "rewrite" && (ownerKind == webOwnerServer || ownerKind == webOwnerLocation) {
		return updateRewriteRulesSection(rpcClient, ctx, ownerKind, ownerId, body)
	}

	if ownerKind == webOwnerServer {
		switch section {
		case "http":
			httpMap, _ := body["http"].(map[string]any)
			if httpMap == nil {
				httpMap = body
			}
			if errMsg := validateWebListenConfig(httpMap, false, nil); errMsg != "" {
				respondError(ctx, http.StatusBadRequest, errorCodeBadRequest, errMsg)
				return false
			}
			if _, serverCfg, ok := serverConfigById(rpcClient, ctx, ownerId); ok {
				if existingHTTPS, ok := serverCfg["https"].(map[string]any); ok {
					if errMsg := validateWebListenConfig(httpMap, false, existingHTTPS); errMsg != "" {
						respondError(ctx, http.StatusBadRequest, errorCodeBadRequest, errMsg)
						return false
					}
				}
			}
			_, err := rpcClient.ServerRPC().UpdateServerHTTP(rpcCtx, &pb.UpdateServerHTTPRequest{ServerId: ownerId, HttpJSON: jsonBytes(body["http"], nil)})
			if err != nil {
				respondRPCError(ctx, err)
				return false
			}
			webId, _, err := loadWebOwnerConfig(rpcClient, ctx, ownerKind, ownerId)
			if err == nil && webId > 0 {
				_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebRedirectToHTTPS(rpcCtx, &pb.UpdateHTTPWebRedirectToHTTPSRequest{HttpWebId: webId, RedirectToHTTPSJSON: jsonBytes(body["redirectToHTTPS"], nil)})
				if err != nil {
					respondRPCError(ctx, err)
					return false
				}
			}
			return true
		case "https":
			httpsMap, _ := body["https"].(map[string]any)
			if httpsMap == nil {
				httpsMap = body
			}
			if errMsg := validateWebListenConfig(httpsMap, true, nil); errMsg != "" {
				respondError(ctx, http.StatusBadRequest, errorCodeBadRequest, errMsg)
				return false
			}
			if _, serverCfg, ok := serverConfigById(rpcClient, ctx, ownerId); ok {
				if existingHTTP, ok := serverCfg["http"].(map[string]any); ok {
					if errMsg := validateWebListenConfig(httpsMap, true, existingHTTP); errMsg != "" {
						respondError(ctx, http.StatusBadRequest, errorCodeBadRequest, errMsg)
						return false
					}
				}
			}
			if policy, ok := body["sslPolicy"].(map[string]any); ok {
				var policyId = int64Number(policy["id"])
				var certRefs = policy["certRefs"]
				if certRefs == nil {
					certRefs = policy["sslCerts"]
				}
				if certRefs == nil && policyId > 0 {
					if existingResp, e := rpcClient.SSLPolicyRPC().FindEnabledSSLPolicyConfig(rpcCtx, &pb.FindEnabledSSLPolicyConfigRequest{SslPolicyId: policyId}); e == nil && existingResp != nil {
						existingMap := parseJSONMap(existingResp.SslPolicyJSON)
						if v, ok := existingMap["certRefs"]; ok {
							certRefs = v
						} else if certs, ok := existingMap["certs"].([]any); ok {
							var refs = []any{}
							for _, raw := range certs {
								if m, ok := raw.(map[string]any); ok && int64Number(m["id"]) > 0 {
									refs = append(refs, map[string]any{"isOn": true, "certId": int64Number(m["id"])})
								}
							}
							if len(refs) > 0 {
								certRefs = refs
							}
						}
					}
				}
				var hsts = policy["hsts"]
				var policyErr error
				if policyId > 0 {
					_, policyErr = rpcClient.SSLPolicyRPC().UpdateSSLPolicy(rpcCtx, &pb.UpdateSSLPolicyRequest{
						SslPolicyId:       policyId,
						Http2Enabled:      boolValue(policy["http2Enabled"]),
						Http3Enabled:      boolValue(policy["http3Enabled"]),
						MinVersion:        stringValue(policy["minVersion"]),
						SslCertsJSON:      jsonBytes(certRefs, nil),
						HstsJSON:          jsonBytes(hsts, nil),
						ClientAuthType:    int32(int64Number(policy["clientAuthType"])),
						ClientCACertsJSON: jsonBytes(policy["clientCARefs"], nil),
						CipherSuites:      stringSlice(policy["cipherSuites"]),
						CipherSuitesIsOn:  boolValue(policy["cipherSuitesIsOn"]),
						OcspIsOn:          boolValue(policy["ocspIsOn"]),
					})
				} else if certRefs != nil {
					var createResp *pb.CreateSSLPolicyResponse
					createResp, policyErr = rpcClient.SSLPolicyRPC().CreateSSLPolicy(rpcCtx, &pb.CreateSSLPolicyRequest{
						Http2Enabled:      boolValue(policy["http2Enabled"]),
						Http3Enabled:      boolValue(policy["http3Enabled"]),
						MinVersion:        stringValue(policy["minVersion"]),
						SslCertsJSON:      jsonBytes(certRefs, nil),
						HstsJSON:          jsonBytes(hsts, nil),
						ClientAuthType:    int32(int64Number(policy["clientAuthType"])),
						ClientCACertsJSON: jsonBytes(policy["clientCARefs"], nil),
						CipherSuites:      stringSlice(policy["cipherSuites"]),
						CipherSuitesIsOn:  boolValue(policy["cipherSuitesIsOn"]),
						OcspIsOn:          boolValue(policy["ocspIsOn"]),
					})
					if createResp != nil {
						policyId = createResp.SslPolicyId
					}
				}
				if policyErr != nil {
					respondRPCError(ctx, policyErr)
					return false
				}
				if policyId > 0 {
					httpsMap["sslPolicyRef"] = map[string]any{"isOn": true, "sslPolicyId": policyId}
				}
			}
			_, err := rpcClient.ServerRPC().UpdateServerHTTPS(rpcCtx, &pb.UpdateServerHTTPSRequest{ServerId: ownerId, HttpsJSON: jsonBytes(httpsMap, nil)})
			if err != nil {
				respondRPCError(ctx, err)
				return false
			}
			return true
		case "tcp":
			_, err := rpcClient.ServerRPC().UpdateServerTCP(rpcCtx, &pb.UpdateServerTCPRequest{ServerId: ownerId, TcpJSON: jsonBytes(body["tcp"], nil)})
			if err != nil {
				respondRPCError(ctx, err)
				return false
			}
			return true
		case "tls":
			tlsMap, _ := body["tls"].(map[string]any)
			if tlsMap == nil {
				tlsMap = body
			}
			if err := applySSLPolicyFromBody(rpcClient, ctx, rpcCtx, body, tlsMap); err != nil {
				respondRPCError(ctx, err)
				return false
			}
			_, err := rpcClient.ServerRPC().UpdateServerTLS(rpcCtx, &pb.UpdateServerTLSRequest{ServerId: ownerId, TlsJSON: jsonBytes(tlsMap, nil)})
			if err != nil {
				respondRPCError(ctx, err)
				return false
			}
			return true
		case "udp":
			_, err := rpcClient.ServerRPC().UpdateServerUDP(rpcCtx, &pb.UpdateServerUDPRequest{ServerId: ownerId, UdpJSON: jsonBytes(body["udp"], nil)})
			if err != nil {
				respondRPCError(ctx, err)
				return false
			}
			return true
		case "dns":
			dnsName := strings.ToLower(strings.TrimSpace(stringValue(body["dnsName"])))
			if dnsName != "" {
				if len(dnsName) > 30 {
					respondError(ctx, http.StatusBadRequest, errorCodeBadRequest, "CNAME长度不能超过30个字符")
					return false
				}
				if !regexp.MustCompile(`^[a-z0-9]{1,30}$`).MatchString(dnsName) {
					respondError(ctx, http.StatusBadRequest, errorCodeBadRequest, "CNAME中只能包含数字、英文字母")
					return false
				}
				if serverResp, e := rpcClient.ServerRPC().FindEnabledServer(rpcCtx, &pb.FindEnabledServerRequest{ServerId: ownerId, IgnoreSSLCerts: true}); e == nil && serverResp.Server != nil {
					if serverResp.Server.DnsName != dnsName && serverResp.Server.NodeCluster != nil {
						if idResp, e2 := rpcClient.ServerRPC().FindServerIdWithDNSName(rpcCtx, &pb.FindServerIdWithDNSNameRequest{NodeClusterId: serverResp.Server.NodeCluster.Id, DnsName: dnsName}); e2 == nil && idResp.ServerId > 0 && idResp.ServerId != ownerId {
							respondError(ctx, http.StatusBadRequest, errorCodeBadRequest, "当前CNAME已被别的服务占用，请换一个")
							return false
						}
					}
				}
			}
			_, err := rpcClient.ServerRPC().UpdateServerDNSName(rpcCtx, &pb.UpdateServerDNSNameRequest{ServerId: ownerId, DnsName: dnsName})
			if err != nil {
				respondRPCError(ctx, err)
				return false
			}
			_, err = rpcClient.ServerRPC().UpdateServerDNS(rpcCtx, &pb.UpdateServerDNSRequest{ServerId: ownerId, SupportCNAME: boolValue(body["supportCNAME"])})
			if err != nil {
				respondRPCError(ctx, err)
				return false
			}
			return true
		case "traffic":
			val := body["trafficLimit"]
			if val == nil {
				val = body
			}
			if _, err := rpcClient.ServerRPC().UpdateServerTrafficLimit(rpcCtx, &pb.UpdateServerTrafficLimitRequest{
				ServerId:         ownerId,
				TrafficLimitJSON: jsonBytes(val, nil),
			}); err != nil {
				respondRPCError(ctx, err)
				return false
			}
			return true
		case "unix":
			respondError(ctx, http.StatusBadRequest, errorCodeBadRequest, "Unix 监听功能暂未开放")
			return false
		case "rewrite":
			webId, _, err := loadWebOwnerConfig(rpcClient, ctx, ownerKind, ownerId)
			if err != nil {
				respondRPCError(ctx, err)
				return false
			}
			rawRules, _ := body["value"].([]any)
			if rawRules == nil {
				rawRules, _ = body["rewrite"].([]any)
			}
			refs := []gin.H{}
			for _, raw := range rawRules {
				rule, _ := raw.(map[string]any)
				if rule == nil {
					continue
				}
				pattern := stringValue(rule["pattern"])
				replace := stringValue(rule["replace"])
				if strings.TrimSpace(pattern) == "" || strings.TrimSpace(replace) == "" {
					respondError(ctx, http.StatusBadRequest, errorCodeBadRequest, "请填写重写规则的匹配规则和目标 URL")
					return false
				}
				mode := stringValue(rule["mode"])
				if mode == "" {
					mode = "proxy"
				}
				redirectStatus := int32(int64Number(rule["redirectStatus"]))
				if redirectStatus <= 0 {
					redirectStatus = 307
				}
				var ruleId = int64Number(rule["id"])
				if ruleId > 0 {
					if _, err := rpcClient.HTTPRewriteRuleRPC().UpdateHTTPRewriteRule(rpcCtx, &pb.UpdateHTTPRewriteRuleRequest{
						RewriteRuleId:  ruleId,
						Pattern:        pattern,
						Replace:        replace,
						Mode:           mode,
						RedirectStatus: redirectStatus,
						ProxyHost:      stringValue(rule["proxyHost"]),
						WithQuery:      boolValue(rule["withQuery"]),
						IsBreak:        boolValue(rule["isBreak"]),
						IsOn:           boolValue(rule["isOn"]),
						CondsJSON:      jsonBytes(rule["conds"], nil),
					}); err != nil {
						respondRPCError(ctx, err)
						return false
					}
				} else {
					createResp, err := rpcClient.HTTPRewriteRuleRPC().CreateHTTPRewriteRule(rpcCtx, &pb.CreateHTTPRewriteRuleRequest{
						Pattern:        pattern,
						Replace:        replace,
						Mode:           mode,
						RedirectStatus: redirectStatus,
						ProxyHost:      stringValue(rule["proxyHost"]),
						WithQuery:      boolValue(rule["withQuery"]),
						IsBreak:        boolValue(rule["isBreak"]),
						IsOn:           boolValue(rule["isOn"]),
						CondsJSON:      jsonBytes(rule["conds"], nil),
					})
					if err != nil {
						respondRPCError(ctx, err)
						return false
					}
					ruleId = createResp.RewriteRuleId
				}
				refs = append(refs, gin.H{"isOn": rule["isOn"] == nil || boolValue(rule["isOn"]), "rewriteRuleId": ruleId})
			}
			if _, err := rpcClient.HTTPWebRPC().UpdateHTTPWebRewriteRules(rpcCtx, &pb.UpdateHTTPWebRewriteRulesRequest{
				HttpWebId:        webId,
				RewriteRulesJSON: jsonBytes(refs, []any{}),
			}); err != nil {
				respondRPCError(ctx, err)
				return false
			}
			return true
		case "reverseProxy":
			if _, err := rpcClient.ServerRPC().UpdateServerReverseProxy(rpcCtx, &pb.UpdateServerReverseProxyRequest{ServerId: ownerId, ReverseProxyJSON: jsonBytes(body["reverseProxyRef"], nil)}); err != nil {
				respondRPCError(ctx, err)
				return false
			}
			if rp, ok := body["reverseProxy"].(map[string]any); ok {
				if rpId := int64Number(rp["id"]); rpId > 0 {
					if err := updateReverseProxySettings(rpcClient, ctx, rpId, rp); err != nil {
						respondRPCError(ctx, err)
						return false
					}
				}
			}
			return true
		}
	}

	// 位置规则的反向代理独立处理
	if ownerKind == webOwnerLocation && section == "reverseProxy" {
		_, err := rpcClient.HTTPLocationRPC().UpdateHTTPLocationReverseProxy(rpcCtx, &pb.UpdateHTTPLocationReverseProxyRequest{
			LocationId:       ownerId,
			ReverseProxyJSON: jsonBytes(body["reverseProxyRef"], nil),
		})
		if err != nil {
			respondRPCError(ctx, err)
			return false
		}
		reverseProxyId := int64Number(body["reverseProxyId"])
		if reverseProxyId <= 0 {
			if rp, ok := body["reverseProxy"].(map[string]any); ok {
				reverseProxyId = int64Number(rp["id"])
			}
		}
		if reverseProxyId > 0 {
			if rp, ok := body["reverseProxy"].(map[string]any); ok {
				if err := updateReverseProxySettings(rpcClient, ctx, reverseProxyId, rp); err != nil {
					respondRPCError(ctx, err)
					return false
				}
			}
		}
		return true
	}

	webId, webCfg, err := loadWebOwnerConfig(rpcClient, ctx, ownerKind, ownerId)
	if err != nil {
		respondRPCError(ctx, err)
		return false
	}
	if webId <= 0 {
		respondError(ctx, http.StatusNotFound, errorCodeNotFound, "找不到 Web 配置")
		return false
	}
	if ownerKind == webOwnerLocation && section == "http" {
		_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebRedirectToHTTPS(rpcCtx, &pb.UpdateHTTPWebRedirectToHTTPSRequest{HttpWebId: webId, RedirectToHTTPSJSON: jsonBytes(valueFromBodyBody(body, "redirectToHTTPS"), nil)})
		if err != nil {
			respondRPCError(ctx, err)
			return false
		}
		return true
	}

	var sectionJSON = jsonBytes(nil, nil)
	var valueFromBody = func(key string) any {
		if v, ok := body[key]; ok {
			return v
		}
		if key == "fastcgiRef" {
			if v, ok := body["fastcgi"]; ok {
				return v
			}
		}
		if v, ok := body["value"]; ok {
			return v
		}
		return nil
	}

	// WebSocket 配置的创建与更新
	if section == "websocket" {
		if rawCfg, ok := body["websocketConfig"].(map[string]any); ok {
			var websocketId = int64Number(rawCfg["id"])
			var handshakeTimeout = jsonBytes(rawCfg["handshakeTimeout"], map[string]any{"count": 0, "unit": "second"})
			var allowAllOrigins = boolValue(rawCfg["allowAllOrigins"])
			var allowedOrigins = stringSlice(rawCfg["allowedOrigins"])
			var requestSameOrigin = boolValue(rawCfg["requestSameOrigin"])
			var requestOrigin = stringValue(rawCfg["requestOrigin"])
			if websocketId <= 0 {
				createResp, createErr := rpcClient.HTTPWebsocketRPC().CreateHTTPWebsocket(rpcCtx, &pb.CreateHTTPWebsocketRequest{
					HandshakeTimeoutJSON: handshakeTimeout,
					AllowAllOrigins:      allowAllOrigins,
					AllowedOrigins:       allowedOrigins,
					RequestSameOrigin:    requestSameOrigin,
					RequestOrigin:        requestOrigin,
				})
				if createErr != nil {
					respondRPCError(ctx, createErr)
					return false
				}
				websocketId = createResp.WebsocketId
			} else {
				if _, updateErr := rpcClient.HTTPWebsocketRPC().UpdateHTTPWebsocket(rpcCtx, &pb.UpdateHTTPWebsocketRequest{
					WebsocketId:          websocketId,
					HandshakeTimeoutJSON: handshakeTimeout,
					AllowAllOrigins:      allowAllOrigins,
					AllowedOrigins:       allowedOrigins,
					RequestSameOrigin:    requestSameOrigin,
					RequestOrigin:        requestOrigin,
				}); updateErr != nil {
					respondRPCError(ctx, updateErr)
					return false
				}
			}
			if rawRef, ok := body["websocketRef"].(map[string]any); ok {
				rawRef["websocketId"] = websocketId
				body["websocketRef"] = rawRef
			} else if rawRef, ok := body["websocket"].(map[string]any); ok {
				rawRef["websocketId"] = websocketId
				body["websocketRef"] = rawRef
			}
		}
	}

	switch section {
	case "compression", "referers", "userAgent", "accessLog", "stat", "cache", "remoteAddr", "requestLimit", "charset", "webp", "redirects", "rewrite", "waf", "access", "websocket", "fastcgi":
		field := webSectionFields[section]
		sectionJSON = jsonBytes(valueFromBody(field), nil)
		switch section {
		case "compression":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebCompression(rpcCtx, &pb.UpdateHTTPWebCompressionRequest{HttpWebId: webId, CompressionJSON: sectionJSON})
		case "referers":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebReferers(rpcCtx, &pb.UpdateHTTPWebReferersRequest{HttpWebId: webId, ReferersJSON: sectionJSON})
		case "userAgent":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebUserAgent(rpcCtx, &pb.UpdateHTTPWebUserAgentRequest{HttpWebId: webId, UserAgentJSON: sectionJSON})
		case "accessLog":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebAccessLog(rpcCtx, &pb.UpdateHTTPWebAccessLogRequest{HttpWebId: webId, AccessLogJSON: sectionJSON})
		case "stat":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebStat(rpcCtx, &pb.UpdateHTTPWebStatRequest{HttpWebId: webId, StatJSON: sectionJSON})
		case "cache":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebCache(rpcCtx, &pb.UpdateHTTPWebCacheRequest{HttpWebId: webId, CacheJSON: sectionJSON})
		case "remoteAddr":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebRemoteAddr(rpcCtx, &pb.UpdateHTTPWebRemoteAddrRequest{HttpWebId: webId, RemoteAddrJSON: sectionJSON})
		case "requestLimit":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebRequestLimit(rpcCtx, &pb.UpdateHTTPWebRequestLimitRequest{HttpWebId: webId, RequestLimitJSON: sectionJSON})
		case "charset":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebCharset(rpcCtx, &pb.UpdateHTTPWebCharsetRequest{HttpWebId: webId, CharsetJSON: sectionJSON})
		case "webp":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebWebP(rpcCtx, &pb.UpdateHTTPWebWebPRequest{HttpWebId: webId, WebpJSON: sectionJSON})
		case "redirects":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebHostRedirects(rpcCtx, &pb.UpdateHTTPWebHostRedirectsRequest{HttpWebId: webId, HostRedirectsJSON: sectionJSON})
		case "rewrite":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebRewriteRules(rpcCtx, &pb.UpdateHTTPWebRewriteRulesRequest{HttpWebId: webId, RewriteRulesJSON: sectionJSON})
		case "waf":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebFirewall(rpcCtx, &pb.UpdateHTTPWebFirewallRequest{HttpWebId: webId, FirewallJSON: sectionJSON})
		case "access":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebAuth(rpcCtx, &pb.UpdateHTTPWebAuthRequest{HttpWebId: webId, AuthJSON: sectionJSON})
		case "websocket":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebWebsocket(rpcCtx, &pb.UpdateHTTPWebWebsocketRequest{HttpWebId: webId, WebsocketJSON: sectionJSON})
		case "fastcgi":
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebFastcgi(rpcCtx, &pb.UpdateHTTPWebFastcgiRequest{HttpWebId: webId, FastcgiJSON: sectionJSON})
		}
		if err != nil {
			respondRPCError(ctx, err)
			return false
		}
		return true
	case "web":
		_, err = rpcClient.HTTPWebRPC().UpdateHTTPWeb(rpcCtx, &pb.UpdateHTTPWebRequest{HttpWebId: webId, RootJSON: jsonBytes(valueFromBody("root"), nil)})
	case "pages":
		if _, ok := body["enableGlobalPages"]; ok {
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebGlobalPagesEnabled(rpcCtx, &pb.UpdateHTTPWebGlobalPagesEnabledRequest{HttpWebId: webId, IsEnabled: boolValue(body["enableGlobalPages"])})
			if err != nil {
				respondRPCError(ctx, err)
				return false
			}
		}
		if _, ok := body["pages"]; ok {
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebPages(rpcCtx, &pb.UpdateHTTPWebPagesRequest{HttpWebId: webId, PagesJSON: jsonBytes(body["pages"], []any{})})
			if err != nil {
				respondRPCError(ctx, err)
				return false
			}
		}
		if _, ok := body["shutdown"]; ok {
			_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebShutdown(rpcCtx, &pb.UpdateHTTPWebShutdownRequest{HttpWebId: webId, ShutdownJSON: jsonBytes(body["shutdown"], nil)})
		}
	case "common":
		_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebCommon(rpcCtx, &pb.UpdateHTTPWebCommonRequest{HttpWebId: webId, MergeSlashes: boolValue(body["mergeSlashes"])})
	case "headers":
		// 使用专用 Header 接口修改具体条目, 此处支持开关/优先级引用
		if req, ok := body["request"].(map[string]any); ok {
			if ref, ok := req["ref"].(map[string]any); ok {
				_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebRequestHeader(rpcCtx, &pb.UpdateHTTPWebRequestHeaderRequest{HttpWebId: webId, HeaderJSON: jsonBytes(ref, nil)})
				if err != nil {
					respondRPCError(ctx, err)
					return false
				}
			}
		}
		if resp, ok := body["response"].(map[string]any); ok {
			if ref, ok := resp["ref"].(map[string]any); ok {
				_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebResponseHeader(rpcCtx, &pb.UpdateHTTPWebResponseHeaderRequest{HttpWebId: webId, HeaderJSON: jsonBytes(ref, nil)})
			}
		}
	default:
		respondError(ctx, http.StatusNotFound, errorCodeNotFound, "未知的设置项: "+section)
		return false
	}
	if err != nil {
		respondRPCError(ctx, err)
		return false
	}
	_ = webCfg
	return true
}

func handleWebSettingsUpdate(ownerKind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		rpcClient, ok := getRPC(c)
		if !ok {
			return
		}
		ownerId, ok := ownerIdFromContext(c, ownerKind)
		if !ok {
			return
		}
		section := strings.TrimSpace(c.Param("section"))
		body, ok := bindJSONMap(c)
		if !ok {
			return
		}
		if !updateWebSettingsSection(rpcClient, c, ownerKind, ownerId, section, body) {
			return
		}
		createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改网站设置("+ownerKind+":"+strconv.FormatInt(ownerId, 10)+"/"+section+")")
		respondOK(c, gin.H{"ok": true})
	}
}

// ==================== Server Origins ====================

func findServerReverseProxy(rpcClient *rpc.RPCClient, ctx *gin.Context, serverId int64) (int64, *serverconfigs.ReverseProxyConfig, *pb.ReverseProxy, error) {
	serverResp, err := rpcClient.ServerRPC().FindEnabledServer(adminRPCContext(ctx, rpcClient), &pb.FindEnabledServerRequest{ServerId: serverId})
	if err != nil {
		return 0, nil, nil, err
	}
	if serverResp.Server == nil {
		return 0, nil, nil, errNotFound
	}
	var rpRef = &serverconfigs.ReverseProxyRef{}
	if len(serverResp.Server.ReverseProxyJSON) > 0 {
		_ = json.Unmarshal(serverResp.Server.ReverseProxyJSON, rpRef)
	}
	if rpRef.ReverseProxyId <= 0 {
		initResp, e := rpcClient.ServerRPC().FindAndInitServerReverseProxyConfig(adminRPCContext(ctx, rpcClient), &pb.FindAndInitServerReverseProxyConfigRequest{ServerId: serverId})
		if e != nil {
			return 0, nil, nil, e
		}
		_ = json.Unmarshal(initResp.ReverseProxyRefJSON, rpRef)
		if rpRef.ReverseProxyId <= 0 {
			return 0, nil, nil, errNotFound
		}
	}
	rpResp, err := rpcClient.ReverseProxyRPC().FindEnabledReverseProxy(adminRPCContext(ctx, rpcClient), &pb.FindEnabledReverseProxyRequest{ReverseProxyId: rpRef.ReverseProxyId})
	if err != nil {
		return 0, nil, nil, err
	}
	if rpResp.ReverseProxy == nil {
		return 0, nil, nil, errNotFound
	}
	cfgResp, err := rpcClient.ReverseProxyRPC().FindEnabledReverseProxyConfig(adminRPCContext(ctx, rpcClient), &pb.FindEnabledReverseProxyConfigRequest{ReverseProxyId: rpRef.ReverseProxyId})
	if err != nil {
		return 0, nil, nil, err
	}
	rpCfg := serverconfigs.NewReverseProxyConfig()
	_ = json.Unmarshal(cfgResp.ReverseProxyJSON, rpCfg)
	return rpRef.ReverseProxyId, rpCfg, rpResp.ReverseProxy, nil
}

var errNotFound = &apiSimpleError{message: "not found"}

type apiSimpleError struct{ message string }

func (e *apiSimpleError) Error() string { return e.message }

func parseOriginAddress(addr string, protocol string) (host string, port string, proto string) {
	addr = strings.TrimSpace(addr)
	proto = strings.TrimSpace(protocol)
	if strings.HasPrefix(addr, "https://") {
		proto = "https"
		addr = strings.TrimPrefix(addr, "https://")
	} else if strings.HasPrefix(addr, "http://") {
		proto = "http"
		addr = strings.TrimPrefix(addr, "http://")
	}
	if proto == "" {
		proto = "http"
	}
	if idx := strings.LastIndex(addr, ":"); idx > 0 && !strings.Contains(addr[idx+1:], "]") {
		port = addr[idx+1:]
		host = addr[:idx]
	} else {
		host = addr
		if proto == "https" {
			port = "443"
		} else {
			port = "80"
		}
	}
	return host, port, proto
}

func handleServerOriginUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	originId, ok := parseInt64Param(c, "originId")
	if !ok {
		return
	}
	var req struct {
		Protocol    string `json:"protocol"`
		Addr        string `json:"addr"`
		Name        string `json:"name"`
		Description string `json:"description"`
		Weight      int32  `json:"weight"`
		Host        string `json:"host"`
		IsOn        bool   `json:"isOn"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	host, port, proto := parseOriginAddress(req.Addr, req.Protocol)
	if host == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入源站地址")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var rpcCtx = adminRPCContext(c, rpcClient)
	existingResp, err := rpcClient.OriginRPC().FindEnabledOriginConfig(rpcCtx, &pb.FindEnabledOriginConfigRequest{OriginId: originId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	existing := parseJSONMap(existingResp.OriginJSON)
	description := strings.TrimSpace(req.Description)
	if description == "" {
		description = stringValue(existing["description"])
	}
	requestHost := strings.TrimSpace(req.Host)
	if requestHost == "" {
		requestHost = stringValue(existing["requestHost"])
		if requestHost == "" {
			requestHost = stringValue(existing["host"])
		}
	}
	_, err = rpcClient.OriginRPC().UpdateOrigin(rpcCtx, &pb.UpdateOriginRequest{
		OriginId:    originId,
		Name:        strings.TrimSpace(req.Name),
		Addr:        &pb.NetworkAddress{Protocol: proto, Host: host, PortRange: port},
		Description: description,
		Weight:      req.Weight,
		IsOn:        req.IsOn,
		Host:        requestHost,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	_ = serverId
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改源站 #"+strconv.FormatInt(originId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleServerOriginDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	originId, ok := parseInt64Param(c, "originId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	rpId, _, rp, err := findServerReverseProxy(rpcClient, c, serverId)
	if err != nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到反向代理配置")
		return
	}
	var refs = []*serverconfigs.OriginRef{}
	_ = json.Unmarshal(rp.PrimaryOriginsJSON, &refs)
	var result = make([]*serverconfigs.OriginRef, 0, len(refs))
	for _, ref := range refs {
		if ref.OriginId != originId {
			result = append(result, ref)
		}
	}
	refsJSON, _ := json.Marshal(result)
	if _, err = rpcClient.ReverseProxyRPC().UpdateReverseProxyPrimaryOrigins(adminRPCContext(c, rpcClient), &pb.UpdateReverseProxyPrimaryOriginsRequest{ReverseProxyId: rpId, OriginsJSON: refsJSON}); err != nil {
		respondRPCError(c, err)
		return
	}
	_, _ = rpcClient.OriginRPC().UpdateOriginIsOn(adminRPCContext(c, rpcClient), &pb.UpdateOriginIsOnRequest{OriginId: originId, IsOn: false})
	respondOK(c, gin.H{"ok": true})
}

// ==================== HTTP Headers ====================

func headerKind(c *gin.Context) (bool, bool) {
	switch strings.TrimSpace(c.Param("kind")) {
	case "request":
		return true, true
	case "response":
		return false, true
	default:
		return false, false
	}
}

func handleServerHeadersAdd(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	isRequest, ok := headerKind(c)
	if !ok {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "无效的 Header 类型")
		return
	}
	var req struct {
		Name            string   `json:"name"`
		Value           string   `json:"value"`
		Status          []int32  `json:"status"`
		Methods         []string `json:"methods"`
		Domains         []string `json:"domains"`
		ShouldAppend    bool     `json:"shouldAppend"`
		ShouldReplace   bool     `json:"shouldReplace"`
		DisableRedirect bool     `json:"disableRedirect"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 Header 名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	webId, _, err := loadWebOwnerConfig(rpcClient, c, webOwnerServer, serverId)
	if err != nil || webId <= 0 {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到网站配置")
		return
	}
	policyId, err := ensureHeaderPolicy(rpcClient, *c, webId, isRequest)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	headerResp, err := rpcClient.HTTPHeaderRPC().CreateHTTPHeader(adminRPCContext(c, rpcClient), &pb.CreateHTTPHeaderRequest{
		Name:            strings.TrimSuffix(strings.TrimSpace(req.Name), ":"),
		Value:           req.Value,
		Status:          req.Status,
		Methods:         req.Methods,
		Domains:         req.Domains,
		ShouldAppend:    req.ShouldAppend,
		DisableRedirect: req.DisableRedirect,
		ShouldReplace:   req.ShouldReplace,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	policyResp, err := rpcClient.HTTPHeaderPolicyRPC().FindEnabledHTTPHeaderPolicyConfig(adminRPCContext(c, rpcClient), &pb.FindEnabledHTTPHeaderPolicyConfigRequest{HttpHeaderPolicyId: policyId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var policy = &shared.HTTPHeaderPolicy{}
	_ = json.Unmarshal(policyResp.HttpHeaderPolicyJSON, policy)
	refs := append(policy.SetHeaderRefs, &shared.HTTPHeaderRef{IsOn: true, HeaderId: headerResp.HeaderId})
	refsJSON, _ := json.Marshal(refs)
	_, err = rpcClient.HTTPHeaderPolicyRPC().UpdateHTTPHeaderPolicySettingHeaders(adminRPCContext(c, rpcClient), &pb.UpdateHTTPHeaderPolicySettingHeadersRequest{HttpHeaderPolicyId: policyId, HeadersJSON: refsJSON})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": headerResp.HeaderId})
}

func handleServerHeadersDeleteSet(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	headerId, ok := parseInt64Param(c, "headerId")
	if !ok {
		return
	}
	isRequest, ok := headerKind(c)
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	webId, _, err := loadWebOwnerConfig(rpcClient, c, webOwnerServer, serverId)
	if err != nil || webId <= 0 {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到网站配置")
		return
	}
	policyId, err := ensureHeaderPolicy(rpcClient, *c, webId, isRequest)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	policyResp, err := rpcClient.HTTPHeaderPolicyRPC().FindEnabledHTTPHeaderPolicyConfig(adminRPCContext(c, rpcClient), &pb.FindEnabledHTTPHeaderPolicyConfigRequest{HttpHeaderPolicyId: policyId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var policy = &shared.HTTPHeaderPolicy{}
	_ = json.Unmarshal(policyResp.HttpHeaderPolicyJSON, policy)
	var refs = make([]*shared.HTTPHeaderRef, 0, len(policy.SetHeaderRefs))
	for _, ref := range policy.SetHeaderRefs {
		if ref.HeaderId != headerId {
			refs = append(refs, ref)
		}
	}
	refsJSON, _ := json.Marshal(refs)
	_, err = rpcClient.HTTPHeaderPolicyRPC().UpdateHTTPHeaderPolicySettingHeaders(adminRPCContext(c, rpcClient), &pb.UpdateHTTPHeaderPolicySettingHeadersRequest{HttpHeaderPolicyId: policyId, HeadersJSON: refsJSON})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleServerHeadersDeleteName(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	isRequest, ok := headerKind(c)
	if !ok {
		return
	}
	var req struct {
		Name string `json:"name"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 Header 名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	webId, _, err := loadWebOwnerConfig(rpcClient, c, webOwnerServer, serverId)
	if err != nil || webId <= 0 {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到网站配置")
		return
	}
	policyId, err := ensureHeaderPolicy(rpcClient, *c, webId, isRequest)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	policyResp, err := rpcClient.HTTPHeaderPolicyRPC().FindEnabledHTTPHeaderPolicyConfig(adminRPCContext(c, rpcClient), &pb.FindEnabledHTTPHeaderPolicyConfigRequest{HttpHeaderPolicyId: policyId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var policy = &shared.HTTPHeaderPolicy{}
	_ = json.Unmarshal(policyResp.HttpHeaderPolicyJSON, policy)
	if c.Request.Method == http.MethodDelete {
		var result = []string{}
		for _, name := range policy.DeleteHeaders {
			if name != strings.TrimSpace(req.Name) {
				result = append(result, name)
			}
		}
		_, err = rpcClient.HTTPHeaderPolicyRPC().UpdateHTTPHeaderPolicyDeletingHeaders(adminRPCContext(c, rpcClient), &pb.UpdateHTTPHeaderPolicyDeletingHeadersRequest{HttpHeaderPolicyId: policyId, HeaderNames: result})
	} else {
		names := append(policy.DeleteHeaders, strings.TrimSpace(req.Name))
		_, err = rpcClient.HTTPHeaderPolicyRPC().UpdateHTTPHeaderPolicyDeletingHeaders(adminRPCContext(c, rpcClient), &pb.UpdateHTTPHeaderPolicyDeletingHeadersRequest{HttpHeaderPolicyId: policyId, HeaderNames: names})
	}
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleServerHeadersCORS(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	isRequest, ok := headerKind(c)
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
	webId, _, err := loadWebOwnerConfig(rpcClient, c, webOwnerServer, serverId)
	if err != nil || webId <= 0 {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到网站配置")
		return
	}
	policyId, err := ensureHeaderPolicy(rpcClient, *c, webId, isRequest)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	_, err = rpcClient.HTTPHeaderPolicyRPC().UpdateHTTPHeaderPolicyCORS(adminRPCContext(c, rpcClient), &pb.UpdateHTTPHeaderPolicyCORSRequest{HttpHeaderPolicyId: policyId, CorsJSON: jsonBytes(body["cors"], nil)})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== HTTP Locations ====================

func handleServerLocationsList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	_, webCfg, err := loadWebOwnerConfig(rpcClient, c, webOwnerServer, serverId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"locations": webCfg["locations"], "locationRefs": webCfg["locationRefs"]})
}

func handleServerLocationCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	var req struct {
		Name              string   `json:"name"`
		Description       string   `json:"description"`
		Pattern           string   `json:"pattern"`
		PatternType       int      `json:"patternType"`
		IsBreak           bool     `json:"isBreak"`
		IsCaseInsensitive bool     `json:"isCaseInsensitive"`
		IsReverse         bool     `json:"isReverse"`
		Conds             any      `json:"conds"`
		Domains           []string `json:"domains"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Pattern) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入路径匹配规则")
		return
	}
	if req.PatternType == 0 {
		req.PatternType = serverconfigs.HTTPLocationPatternTypePrefix
	}
	if req.PatternType == serverconfigs.HTTPLocationPatternTypePrefix || req.PatternType == serverconfigs.HTTPLocationPatternTypeExact {
		req.Pattern = "/" + strings.TrimLeft(req.Pattern, "/")
	}
	var location = &serverconfigs.HTTPLocationConfig{}
	location.SetPattern(req.Pattern, req.PatternType, req.IsCaseInsensitive, req.IsReverse)
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	condsJSON := jsonBytes(req.Conds, nil)
	createResp, err := rpcClient.HTTPLocationRPC().CreateHTTPLocation(adminRPCContext(c, rpcClient), &pb.CreateHTTPLocationRequest{
		Name:        strings.TrimSpace(req.Name),
		Description: strings.TrimSpace(req.Description),
		Pattern:     location.Pattern,
		IsBreak:     req.IsBreak,
		CondsJSON:   condsJSON,
		Domains:     req.Domains,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	webId, webCfg, err := loadWebOwnerConfig(rpcClient, c, webOwnerServer, serverId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var refs = []*serverconfigs.HTTPLocationRef{}
	if raw, ok := webCfg["locationRefs"]; ok {
		b, _ := json.Marshal(raw)
		_ = json.Unmarshal(b, &refs)
	}
	refs = append(refs, &serverconfigs.HTTPLocationRef{IsOn: true, LocationId: createResp.LocationId})
	refsJSON, _ := json.Marshal(refs)
	_, err = rpcClient.HTTPWebRPC().UpdateHTTPWebLocations(adminRPCContext(c, rpcClient), &pb.UpdateHTTPWebLocationsRequest{HttpWebId: webId, LocationsJSON: refsJSON})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": createResp.LocationId})
}

func handleServerLocationGet(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	locationId, ok := parseInt64Param(c, "locationId")
	if !ok {
		return
	}
	resp, err := rpcClient.HTTPLocationRPC().FindEnabledHTTPLocationConfig(adminRPCContext(c, rpcClient), &pb.FindEnabledHTTPLocationConfigRequest{LocationId: locationId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	result := parseJSONMap(resp.LocationJSON)
	cfg := &serverconfigs.HTTPLocationConfig{}
	if json.Unmarshal(resp.LocationJSON, cfg) == nil {
		_ = cfg.ExtractPattern()
		var pattern = cfg.PatternString()
		if pattern == "" {
			pattern = cfg.Pattern
		}
		result["pattern"] = pattern
		result["patternType"] = cfg.PatternType()
		result["isCaseInsensitive"] = cfg.IsCaseInsensitive()
		result["isReverse"] = cfg.IsReverse()
	}
	respondOK(c, result)
}

func handleServerLocationUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	locationId, ok := parseInt64Param(c, "locationId")
	if !ok {
		return
	}
	var req struct {
		Name              string   `json:"name"`
		Description       string   `json:"description"`
		Pattern           string   `json:"pattern"`
		PatternType       int      `json:"patternType"`
		IsOn              bool     `json:"isOn"`
		IsBreak           bool     `json:"isBreak"`
		IsCaseInsensitive bool     `json:"isCaseInsensitive"`
		IsReverse         bool     `json:"isReverse"`
		Conds             any      `json:"conds"`
		Domains           []string `json:"domains"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Pattern) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入路径匹配规则")
		return
	}
	if req.PatternType == 0 {
		req.PatternType = serverconfigs.HTTPLocationPatternTypePrefix
	}
	if req.PatternType == serverconfigs.HTTPLocationPatternTypePrefix || req.PatternType == serverconfigs.HTTPLocationPatternTypeExact {
		req.Pattern = "/" + strings.TrimLeft(req.Pattern, "/")
	}
	var location = &serverconfigs.HTTPLocationConfig{}
	location.SetPattern(req.Pattern, req.PatternType, req.IsCaseInsensitive, req.IsReverse)
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.HTTPLocationRPC().UpdateHTTPLocation(adminRPCContext(c, rpcClient), &pb.UpdateHTTPLocationRequest{
		LocationId:  locationId,
		Name:        strings.TrimSpace(req.Name),
		Description: strings.TrimSpace(req.Description),
		Pattern:     location.Pattern,
		IsOn:        req.IsOn,
		IsBreak:     req.IsBreak,
		CondsJSON:   jsonBytes(req.Conds, nil),
		Domains:     req.Domains,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleServerLocationDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	locationId, ok := parseInt64Param(c, "locationId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	webId, webCfg, err := loadWebOwnerConfig(rpcClient, c, webOwnerServer, serverId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var refs = []*serverconfigs.HTTPLocationRef{}
	if raw, ok := webCfg["locationRefs"]; ok {
		b, _ := json.Marshal(raw)
		_ = json.Unmarshal(b, &refs)
	}
	var remaining = make([]*serverconfigs.HTTPLocationRef, 0, len(refs))
	for _, ref := range refs {
		if ref.LocationId != locationId {
			remaining = append(remaining, ref)
		}
	}
	refsJSON, _ := json.Marshal(remaining)
	if _, err = rpcClient.HTTPWebRPC().UpdateHTTPWebLocations(adminRPCContext(c, rpcClient), &pb.UpdateHTTPWebLocationsRequest{HttpWebId: webId, LocationsJSON: refsJSON}); err != nil {
		respondRPCError(c, err)
		return
	}
	_, _ = rpcClient.HTTPLocationRPC().DeleteHTTPLocation(adminRPCContext(c, rpcClient), &pb.DeleteHTTPLocationRequest{LocationId: locationId})
	respondOK(c, gin.H{"ok": true})
}

// ==================== Helpers for JSON maps ====================

func int64Number(v any) int64 {
	switch value := v.(type) {
	case float64:
		return int64(value)
	case int64:
		return value
	case int:
		return int64(value)
	case json.Number:
		n, _ := value.Int64()
		return n
	case string:
		n, _ := strconv.ParseInt(strings.TrimSpace(value), 10, 64)
		return n
	default:
		return 0
	}
}

func boolValue(v any) bool {
	switch value := v.(type) {
	case bool:
		return value
	case float64:
		return value != 0
	case string:
		return value == "1" || strings.EqualFold(value, "true")
	default:
		return false
	}
}

func stringValue(v any) string {
	switch value := v.(type) {
	case string:
		return value
	case float64:
		return strconv.FormatInt(int64(value), 10)
	case bool:
		if value {
			return "true"
		}
		return "false"
	default:
		return ""
	}
}

func stringSlice(v any) []string {
	if list, ok := v.([]any); ok {
		result := make([]string, 0, len(list))
		for _, item := range list {
			if s, ok := item.(string); ok && s != "" {
				result = append(result, s)
			}
		}
		return result
	}
	if list, ok := v.([]string); ok {
		return list
	}
	return []string{}
}

// 保持 strconv 引用，避免 API 扩展时被误删
var _ = strconv.FormatInt
