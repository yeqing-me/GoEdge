// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"regexp"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/configloaders"
	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/dao"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/ipconfigs"
	"github.com/gin-gonic/gin"
)

// ==================== Server Auth Policy CRUD ====================

func handleAuthPolicyOptions(c *gin.Context) {
	types := serverconfigs.FindAllHTTPAuthTypes("community")
	respondOK(c, gin.H{"items": types, "types": types})
}

func normalizeAuthPolicyParams(policyType string, body map[string]any) (map[string]any, string) {
	params := map[string]any{}
	if raw, ok := body["params"].(map[string]any); ok && raw != nil {
		for k, v := range raw {
			params[k] = v
		}
	} else {
		for _, key := range []string{"users", "realm", "charset", "url", "method", "exts", "domains"} {
			if v, ok := body[key]; ok {
				params[key] = v
			}
		}
	}

	// normalize exts / domains
	exts := []string{}
	seenExt := map[string]bool{}
	for _, ext := range stringSlice(params["exts"]) {
		ext = strings.ToLower(strings.TrimSpace(ext))
		if ext == "" {
			continue
		}
		if !strings.HasPrefix(ext, ".") {
			ext = "." + ext
		}
		if !seenExt[ext] {
			seenExt[ext] = true
			exts = append(exts, ext)
		}
	}
	params["exts"] = exts
	domains := []string{}
	seenDomain := map[string]bool{}
	for _, domain := range stringSlice(params["domains"]) {
		domain = strings.ToLower(strings.TrimSpace(domain))
		if domain != "" && !seenDomain[domain] {
			seenDomain[domain] = true
			domains = append(domains, domain)
		}
	}
	params["domains"] = domains

	switch policyType {
	case serverconfigs.HTTPAuthTypeBasicAuth:
		rows := []any{}
		if rawUsers, ok := params["users"].([]any); ok {
			for _, raw := range rawUsers {
				user, _ := raw.(map[string]any)
				if user == nil {
					continue
				}
				username := strings.TrimSpace(stringValue(user["username"]))
				if username == "" {
					return nil, "请输入用户名"
				}
				rows = append(rows, map[string]any{
					"username": username,
					"password": stringValue(user["password"]),
				})
			}
		}
		if len(rows) == 0 {
			return nil, "请添加至少一个用户"
		}
		params["users"] = rows
		params["realm"] = strings.TrimSpace(stringValue(params["realm"]))
		params["charset"] = strings.TrimSpace(stringValue(params["charset"]))
	case serverconfigs.HTTPAuthTypeSubRequest:
		urlValue := strings.TrimSpace(stringValue(params["url"]))
		if urlValue == "" {
			return nil, "请输入子请求URL"
		}
		params["url"] = urlValue
		params["method"] = strings.ToUpper(strings.TrimSpace(stringValue(params["method"])))
	default:
		return nil, "不支持的鉴权类型'" + policyType + "'"
	}
	return params, ""
}

func loadHTTPAuthConfig(c *gin.Context, rpcClient *rpc.RPCClient, ownerKind string, ownerId int64) (int64, map[string]any, *serverconfigs.HTTPAuthConfig, error) {
	webId, webCfg, err := loadWebOwnerConfig(rpcClient, c, ownerKind, ownerId)
	if err != nil {
		return 0, nil, nil, err
	}
	authCfg := &serverconfigs.HTTPAuthConfig{PolicyRefs: []*serverconfigs.HTTPAuthPolicyRef{}}
	if raw, ok := webCfg["auth"]; ok && raw != nil {
		if data, err := json.Marshal(raw); err == nil {
			_ = json.Unmarshal(data, authCfg)
		}
	}
	if authCfg.PolicyRefs == nil {
		authCfg.PolicyRefs = []*serverconfigs.HTTPAuthPolicyRef{}
	}
	return webId, webCfg, authCfg, nil
}

func handleAuthPolicyCreate(ownerKind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		ownerId, ok := ownerIdFromContext(c, ownerKind)
		if !ok {
			return
		}
		body, ok := bindJSONMap(c)
		if !ok {
			return
		}
		name := strings.TrimSpace(stringValue(body["name"]))
		if name == "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入名称")
			return
		}
		policyType := strings.TrimSpace(stringValue(body["type"]))
		if policyType == "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入鉴权类型")
			return
		}
		params, msg := normalizeAuthPolicyParams(policyType, body)
		if msg != "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, msg)
			return
		}
		isOn := true
		if v, ok := body["isOn"]; ok {
			isOn = boolValue(v)
		}
		rpcClient, ok := getRPC(c)
		if !ok {
			return
		}
		ctx := adminRPCContext(c, rpcClient)
		paramsJSON, _ := json.Marshal(params)
		createResp, err := rpcClient.HTTPAuthPolicyRPC().CreateHTTPAuthPolicy(ctx, &pb.CreateHTTPAuthPolicyRequest{
			Name: name, Type: policyType, ParamsJSON: paramsJSON,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		webId, _, authCfg, err := loadHTTPAuthConfig(c, rpcClient, ownerKind, ownerId)
		if err != nil {
			respondRPCError(c, err)
			return
		}
		paramsMap := map[string]any{}
		_ = json.Unmarshal(paramsJSON, &paramsMap)
		ref := &serverconfigs.HTTPAuthPolicyRef{
			IsOn:         true,
			AuthPolicyId: createResp.HttpAuthPolicyId,
			AuthPolicy: &serverconfigs.HTTPAuthPolicy{
				Id:     createResp.HttpAuthPolicyId,
				Name:   name,
				IsOn:   isOn,
				Type:   policyType,
				Params: paramsMap,
			},
		}
		authCfg.PolicyRefs = append(authCfg.PolicyRefs, ref)
		authJSON, _ := json.Marshal(authCfg)
		if _, err := rpcClient.HTTPWebRPC().UpdateHTTPWebAuth(ctx, &pb.UpdateHTTPWebAuthRequest{
			HttpWebId: webId, AuthJSON: authJSON,
		}); err != nil {
			respondRPCError(c, err)
			return
		}
		createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建HTTP认证策略 "+name)
		refMap := map[string]any{}
		if data, err := json.Marshal(ref); err == nil {
			_ = json.Unmarshal(data, &refMap)
		}
		respondOK(c, gin.H{"id": createResp.HttpAuthPolicyId, "policyId": createResp.HttpAuthPolicyId, "ref": refMap})
	}
}

func handleAuthPolicyUpdate(ownerKind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		ownerId, ok := ownerIdFromContext(c, ownerKind)
		if !ok {
			return
		}
		policyId, ok := parseInt64Param(c, "policyId")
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
		policyResp, err := rpcClient.HTTPAuthPolicyRPC().FindEnabledHTTPAuthPolicy(ctx, &pb.FindEnabledHTTPAuthPolicyRequest{HttpAuthPolicyId: policyId})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		if policyResp.HttpAuthPolicy == nil {
			respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到鉴权策略")
			return
		}
		existing := policyResp.HttpAuthPolicy
		name := strings.TrimSpace(stringValue(body["name"]))
		if name == "" {
			name = existing.Name
		}
		if name == "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入名称")
			return
		}
		params, msg := normalizeAuthPolicyParams(existing.Type, body)
		if msg != "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, msg)
			return
		}
		isOn := existing.IsOn
		if v, ok := body["isOn"]; ok {
			isOn = boolValue(v)
		}
		paramsJSON, _ := json.Marshal(params)
		if _, err := rpcClient.HTTPAuthPolicyRPC().UpdateHTTPAuthPolicy(ctx, &pb.UpdateHTTPAuthPolicyRequest{
			HttpAuthPolicyId: policyId, Name: name, ParamsJSON: paramsJSON, IsOn: isOn,
		}); err != nil {
			respondRPCError(c, err)
			return
		}
		webId, _, authCfg, err := loadHTTPAuthConfig(c, rpcClient, ownerKind, ownerId)
		if err != nil {
			respondRPCError(c, err)
			return
		}
		paramsMap := map[string]any{}
		_ = json.Unmarshal(paramsJSON, &paramsMap)
		for _, ref := range authCfg.PolicyRefs {
			if ref == nil {
				continue
			}
			if ref.AuthPolicyId == policyId || (ref.AuthPolicy != nil && ref.AuthPolicy.Id == policyId) {
				ref.AuthPolicy = &serverconfigs.HTTPAuthPolicy{
					Id: policyId, Name: name, IsOn: isOn, Type: existing.Type, Params: paramsMap,
				}
			}
		}
		authJSON, _ := json.Marshal(authCfg)
		if _, err := rpcClient.HTTPWebRPC().UpdateHTTPWebAuth(ctx, &pb.UpdateHTTPWebAuthRequest{
			HttpWebId: webId, AuthJSON: authJSON,
		}); err != nil {
			respondRPCError(c, err)
			return
		}
		createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改HTTP认证策略 "+name)
		respondOK(c, gin.H{"ok": true})
	}
}

func handleAuthPolicyDelete(ownerKind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		ownerId, ok := ownerIdFromContext(c, ownerKind)
		if !ok {
			return
		}
		policyId, ok := parseInt64Param(c, "policyId")
		if !ok {
			return
		}
		rpcClient, ok := getRPC(c)
		if !ok {
			return
		}
		ctx := adminRPCContext(c, rpcClient)
		webId, _, authCfg, err := loadHTTPAuthConfig(c, rpcClient, ownerKind, ownerId)
		if err != nil {
			respondRPCError(c, err)
			return
		}
		refs := make([]*serverconfigs.HTTPAuthPolicyRef, 0, len(authCfg.PolicyRefs))
		for _, ref := range authCfg.PolicyRefs {
			if ref == nil {
				continue
			}
			if ref.AuthPolicyId == policyId || (ref.AuthPolicy != nil && ref.AuthPolicy.Id == policyId) {
				continue
			}
			refs = append(refs, ref)
		}
		authCfg.PolicyRefs = refs
		authJSON, _ := json.Marshal(authCfg)
		if _, err := rpcClient.HTTPWebRPC().UpdateHTTPWebAuth(ctx, &pb.UpdateHTTPWebAuthRequest{
			HttpWebId: webId, AuthJSON: authJSON,
		}); err != nil {
			respondRPCError(c, err)
			return
		}
		createAuditLog(c, rpcClient, oplogs.LevelInfo, "移除HTTP认证策略")
		respondOK(c, gin.H{"ok": true})
	}
}

// ==================== HTTP Page CRUD ====================

func parseHTTPPageBody(body map[string]any) (statusList []string, bodyType string, urlValue string, pageBody string, newStatus int32, exceptJSON []byte, onlyJSON []byte, errMsg string) {
	status := strings.TrimSpace(stringValue(body["status"]))
	if status == "" {
		if list := stringSlice(body["statusList"]); len(list) > 0 {
			status = strings.TrimSpace(list[0])
		}
	}
	if status == "" {
		return nil, "", "", "", 0, nil, nil, "请输入响应状态码"
	}
	if len(status) != 3 {
		return nil, "", "", "", 0, nil, nil, "状态码长度必须为3位"
	}
	bodyType = strings.TrimSpace(stringValue(body["bodyType"]))
	if bodyType == "" {
		bodyType = serverconfigs.HTTPPageBodyTypeHTML
	}
	urlValue = strings.TrimSpace(stringValue(body["url"]))
	pageBody = stringValue(body["body"])
	switch bodyType {
	case serverconfigs.HTTPPageBodyTypeHTML:
		if pageBody == "" {
			return nil, "", "", "", 0, nil, nil, "请输入要显示的HTML内容"
		}
		if len(pageBody) > 32*1024 {
			return nil, "", "", "", 0, nil, nil, "自定义页面内容不能超过32K"
		}
	case serverconfigs.HTTPPageBodyTypeURL, serverconfigs.HTTPPageBodyTypeRedirectURL:
		if urlValue == "" {
			return nil, "", "", "", 0, nil, nil, "请输入要显示或跳转的URL"
		}
		if !regexp.MustCompile(`^(?i)(http|https)://`).MatchString(urlValue) {
			return nil, "", "", "", 0, nil, nil, "请输入正确的URL"
		}
	default:
		return nil, "", "", "", 0, nil, nil, "不支持的页面类型'" + bodyType + "'"
	}
	newStatus = int32(int64Number(body["newStatus"]))
	exceptJSON = jsonBytes(body["exceptURLPatterns"], []any{})
	onlyJSON = jsonBytes(body["onlyURLPatterns"], []any{})
	return []string{status}, bodyType, urlValue, pageBody, newStatus, exceptJSON, onlyJSON, ""
}

func loadWebPagesList(webId int64, webCfg map[string]any) []any {
	if raw, ok := webCfg["pages"]; ok {
		if list, ok := raw.([]any); ok {
			return list
		}
	}
	return []any{}
}

func handleHTTPPageCreate(ownerKind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		ownerId, ok := ownerIdFromContext(c, ownerKind)
		if !ok {
			return
		}
		body, ok := bindJSONMap(c)
		if !ok {
			return
		}
		statusList, bodyType, urlValue, pageBody, newStatus, exceptJSON, onlyJSON, msg := parseHTTPPageBody(body)
		if msg != "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, msg)
			return
		}
		rpcClient, ok := getRPC(c)
		if !ok {
			return
		}
		ctx := adminRPCContext(c, rpcClient)
		createResp, err := rpcClient.HTTPPageRPC().CreateHTTPPage(ctx, &pb.CreateHTTPPageRequest{
			StatusList: statusList, BodyType: bodyType, Url: urlValue, Body: pageBody, NewStatus: newStatus,
			ExceptURLPatternsJSON: exceptJSON, OnlyURLPatternsJSON: onlyJSON,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		pageId := createResp.HttpPageId
		configResp, err := rpcClient.HTTPPageRPC().FindEnabledHTTPPageConfig(ctx, &pb.FindEnabledHTTPPageConfigRequest{HttpPageId: pageId})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		pageCfg := &serverconfigs.HTTPPageConfig{}
		if err := json.Unmarshal(configResp.PageJSON, pageCfg); err != nil {
			respondRPCError(c, err)
			return
		}
		if err := pageCfg.Init(); err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "配置校验失败："+err.Error())
			return
		}
		webId, webCfg, err := loadWebOwnerConfig(rpcClient, c, ownerKind, ownerId)
		if err != nil {
			respondRPCError(c, err)
			return
		}
		pages := loadWebPagesList(webId, webCfg)
		pageMap := parseJSONMap(configResp.PageJSON)
		pages = append(pages, pageMap)
		if _, err := rpcClient.HTTPWebRPC().UpdateHTTPWebPages(ctx, &pb.UpdateHTTPWebPagesRequest{
			HttpWebId: webId, PagesJSON: jsonBytes(pages, []any{}),
		}); err != nil {
			respondRPCError(c, err)
			return
		}
		createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建自定义页面")
		respondOK(c, gin.H{"id": pageId, "pageId": pageId, "page": pageMap, "pageConfig": pageMap})
	}
}

func handleHTTPPageUpdate(ownerKind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		ownerId, ok := ownerIdFromContext(c, ownerKind)
		if !ok {
			return
		}
		pageId, ok := parseInt64Param(c, "pageId")
		if !ok {
			return
		}
		body, ok := bindJSONMap(c)
		if !ok {
			return
		}
		statusList, bodyType, urlValue, pageBody, newStatus, exceptJSON, onlyJSON, msg := parseHTTPPageBody(body)
		if msg != "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, msg)
			return
		}
		rpcClient, ok := getRPC(c)
		if !ok {
			return
		}
		ctx := adminRPCContext(c, rpcClient)
		if _, err := rpcClient.HTTPPageRPC().UpdateHTTPPage(ctx, &pb.UpdateHTTPPageRequest{
			HttpPageId: pageId, StatusList: statusList, BodyType: bodyType, Url: urlValue, Body: pageBody, NewStatus: newStatus,
			ExceptURLPatternsJSON: exceptJSON, OnlyURLPatternsJSON: onlyJSON,
		}); err != nil {
			respondRPCError(c, err)
			return
		}
		configResp, err := rpcClient.HTTPPageRPC().FindEnabledHTTPPageConfig(ctx, &pb.FindEnabledHTTPPageConfigRequest{HttpPageId: pageId})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		pageCfg := &serverconfigs.HTTPPageConfig{}
		if err := json.Unmarshal(configResp.PageJSON, pageCfg); err != nil {
			respondRPCError(c, err)
			return
		}
		if err := pageCfg.Init(); err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "配置校验失败："+err.Error())
			return
		}
		webId, webCfg, err := loadWebOwnerConfig(rpcClient, c, ownerKind, ownerId)
		if err != nil {
			respondRPCError(c, err)
			return
		}
		pages := loadWebPagesList(webId, webCfg)
		pageMap := parseJSONMap(configResp.PageJSON)
		replaced := false
		for i, raw := range pages {
			if m, ok := raw.(map[string]any); ok && int64Number(m["id"]) == pageId {
				pages[i] = pageMap
				replaced = true
				break
			}
		}
		if !replaced {
			pages = append(pages, pageMap)
		}
		if _, err := rpcClient.HTTPWebRPC().UpdateHTTPWebPages(ctx, &pb.UpdateHTTPWebPagesRequest{
			HttpWebId: webId, PagesJSON: jsonBytes(pages, []any{}),
		}); err != nil {
			respondRPCError(c, err)
			return
		}
		createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改自定义页面")
		respondOK(c, gin.H{"ok": true, "page": pageMap, "pageConfig": pageMap})
	}
}

func handleHTTPPageDelete(ownerKind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		ownerId, ok := ownerIdFromContext(c, ownerKind)
		if !ok {
			return
		}
		pageId, ok := parseInt64Param(c, "pageId")
		if !ok {
			return
		}
		rpcClient, ok := getRPC(c)
		if !ok {
			return
		}
		ctx := adminRPCContext(c, rpcClient)
		webId, webCfg, err := loadWebOwnerConfig(rpcClient, c, ownerKind, ownerId)
		if err != nil {
			respondRPCError(c, err)
			return
		}
		pages := loadWebPagesList(webId, webCfg)
		remaining := []any{}
		for _, raw := range pages {
			if m, ok := raw.(map[string]any); ok && int64Number(m["id"]) == pageId {
				continue
			}
			remaining = append(remaining, raw)
		}
		if _, err := rpcClient.HTTPWebRPC().UpdateHTTPWebPages(ctx, &pb.UpdateHTTPWebPagesRequest{
			HttpWebId: webId, PagesJSON: jsonBytes(remaining, []any{}),
		}); err != nil {
			respondRPCError(c, err)
			return
		}
		createAuditLog(c, rpcClient, oplogs.LevelInfo, "删除自定义页面")
		respondOK(c, gin.H{"ok": true})
	}
}

// ==================== Server WAF Policy Context ====================

func handleServerWAFPolicyGet(c *gin.Context) {
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	webId, webCfg, err := loadWebOwnerConfig(rpcClient, c, webOwnerServer, serverId)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	ref := parseJSONMap(jsonBytes(webCfg["firewallRef"], map[string]any{}))
	policyId := int64Number(ref["firewallPolicyId"])
	if policyId <= 0 {
		policyId, err = dao.SharedHTTPWebDAO.InitEmptyHTTPFirewallPolicy(ctx, 0, serverId, webId, boolValue(ref["isOn"]))
		if err != nil {
			respondRPCError(c, err)
			return
		}
	}
	policyName := ""
	if pResp, e := rpcClient.HTTPFirewallPolicyRPC().FindEnabledHTTPFirewallPolicy(ctx, &pb.FindEnabledHTTPFirewallPolicyRequest{HttpFirewallPolicyId: policyId}); e == nil && pResp != nil && pResp.HttpFirewallPolicy != nil {
		policyName = pResp.HttpFirewallPolicy.Name
	}
	respondOK(c, gin.H{
		"serverId": serverId, "webId": webId, "policyId": policyId,
		"firewallPolicyId": policyId, "policyName": policyName, "firewallRef": ref,
	})
}

// ==================== Theme Switch ====================

func handleUISwitchTheme(c *gin.Context) {
	adminId := currentAdminID(c)
	theme := configloaders.FindAdminTheme(adminId)
	themes := []string{"theme1", "theme2", "theme3", "theme4", "theme5", "theme6", "theme7"}
	nextTheme := "theme1"
	if theme != "" {
		for i, item := range themes {
			if item == theme {
				if i < len(themes)-1 {
					nextTheme = themes[i+1]
				}
				break
			}
		}
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	if _, err := rpcClient.AdminRPC().UpdateAdminTheme(adminRPCContext(c, rpcClient), &pb.UpdateAdminThemeRequest{
		AdminId: adminId, Theme: nextTheme,
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	configloaders.UpdateAdminTheme(adminId, nextTheme)
	respondOK(c, gin.H{"theme": nextTheme})
}

func handleUIThemeGet(c *gin.Context) {
	adminId := currentAdminID(c)
	theme := configloaders.FindAdminTheme(adminId)
	if theme == "" {
		theme = "theme1"
	}
	respondOK(c, gin.H{"theme": theme})
}

// ==================== Server WAF Private IP Lists ====================

func handleServerWAFIPListGet(c *gin.Context) {
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	listType := strings.TrimSpace(c.Param("type"))
	if listType != ipconfigs.IPListTypeWhite && listType != ipconfigs.IPListTypeBlack && listType != ipconfigs.IPListTypeGrey {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "无效的 IP 名单类型")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	var listId int64
	var err error
	switch listType {
	case ipconfigs.IPListTypeWhite:
		listId, err = dao.SharedIPListDAO.FindAllowIPListIdWithServerId(ctx, serverId)
	case ipconfigs.IPListTypeBlack:
		listId, err = dao.SharedIPListDAO.FindDenyIPListIdWithServerId(ctx, serverId)
	case ipconfigs.IPListTypeGrey:
		listId, err = dao.SharedIPListDAO.FindGreyIPListIdWithServerId(ctx, serverId)
	}
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if listId == 0 {
		listId, err = dao.SharedIPListDAO.CreateIPListForServerId(ctx, serverId, listType)
		if err != nil {
			respondRPCError(c, err)
			return
		}
	}
	respondOK(c, gin.H{"serverId": serverId, "type": listType, "listId": listId})
}
