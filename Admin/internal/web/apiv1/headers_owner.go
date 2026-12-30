// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/shared"
	"github.com/gin-gonic/gin"
)

type headerPayload struct {
	Name            string          `json:"name"`
	Value           string          `json:"value"`
	Status          []int32         `json:"status"`
	Methods         []string        `json:"methods"`
	Domains         []string        `json:"domains"`
	ShouldAppend    bool            `json:"shouldAppend"`
	ShouldReplace   bool            `json:"shouldReplace"`
	DisableRedirect bool            `json:"disableRedirect"`
	ReplaceValues   json.RawMessage `json:"replaceValues"`
}

func loadHeaderPolicyForOwner(c *gin.Context, ownerKind string, ownerId int64, isRequest bool) (int64, *shared.HTTPHeaderPolicy, bool) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return 0, nil, false
	}
	webId, _, err := loadWebOwnerConfig(rpcClient, c, ownerKind, ownerId)
	if err != nil || webId <= 0 {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到 Web 配置")
		return 0, nil, false
	}
	policyId, err := ensureHeaderPolicy(rpcClient, *c, webId, isRequest)
	if err != nil {
		respondRPCError(c, err)
		return 0, nil, false
	}
	policyResp, err := rpcClient.HTTPHeaderPolicyRPC().FindEnabledHTTPHeaderPolicyConfig(adminRPCContext(c, rpcClient), &pb.FindEnabledHTTPHeaderPolicyConfigRequest{HttpHeaderPolicyId: policyId})
	if err != nil {
		respondRPCError(c, err)
		return 0, nil, false
	}
	policy := &shared.HTTPHeaderPolicy{}
	_ = json.Unmarshal(policyResp.HttpHeaderPolicyJSON, policy)
	return policyId, policy, true
}

func handleOwnerHeadersAdd(ownerKind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		ownerId, ok := ownerIdFromContext(c, ownerKind)
		if !ok {
			return
		}
		isRequest, ok := headerKind(c)
		if !ok {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "无效的 Header 类型")
			return
		}
		var req headerPayload
		if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 Header 名称")
			return
		}
		policyId, policy, ok := loadHeaderPolicyForOwner(c, ownerKind, ownerId, isRequest)
		if !ok {
			return
		}
		rpcClient, _ := getRPC(c)
		headerResp, err := rpcClient.HTTPHeaderRPC().CreateHTTPHeader(adminRPCContext(c, rpcClient), &pb.CreateHTTPHeaderRequest{
			Name:              strings.TrimSuffix(strings.TrimSpace(req.Name), ":"),
			Value:             req.Value,
			Status:            req.Status,
			Methods:           req.Methods,
			Domains:           req.Domains,
			ShouldAppend:      req.ShouldAppend,
			DisableRedirect:   req.DisableRedirect,
			ShouldReplace:     req.ShouldReplace,
			ReplaceValuesJSON: jsonBytesRaw(req.ReplaceValues, nil),
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		refs := append(policy.SetHeaderRefs, &shared.HTTPHeaderRef{IsOn: true, HeaderId: headerResp.HeaderId})
		if _, err := rpcClient.HTTPHeaderPolicyRPC().UpdateHTTPHeaderPolicySettingHeaders(adminRPCContext(c, rpcClient), &pb.UpdateHTTPHeaderPolicySettingHeadersRequest{
			HttpHeaderPolicyId: policyId,
			HeadersJSON:        jsonBytes(refs, []any{}),
		}); err != nil {
			respondRPCError(c, err)
			return
		}
		createAuditLog(c, rpcClient, oplogs.LevelInfo, "添加HTTP Header")
		respondOK(c, gin.H{"id": headerResp.HeaderId})
	}
}

func jsonBytesRaw(raw json.RawMessage, fallback any) []byte {
	if len(raw) == 0 || string(raw) == "null" {
		return jsonBytes(fallback, []any{})
	}
	return raw
}

func handleOwnerHeadersUpdate(ownerKind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		if _, ok := ownerIdFromContext(c, ownerKind); !ok {
			return
		}
		headerId, ok := parseInt64Param(c, "headerId")
		if !ok {
			return
		}
		var req headerPayload
		if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入 Header 名称")
			return
		}
		rpcClient, ok := getRPC(c)
		if !ok {
			return
		}
		_, err := rpcClient.HTTPHeaderRPC().UpdateHTTPHeader(adminRPCContext(c, rpcClient), &pb.UpdateHTTPHeaderRequest{
			HeaderId:          headerId,
			Name:              strings.TrimSuffix(strings.TrimSpace(req.Name), ":"),
			Value:             req.Value,
			Status:            req.Status,
			Methods:           req.Methods,
			Domains:           req.Domains,
			ShouldAppend:      req.ShouldAppend,
			DisableRedirect:   req.DisableRedirect,
			ShouldReplace:     req.ShouldReplace,
			ReplaceValuesJSON: jsonBytesRaw(req.ReplaceValues, nil),
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		respondOK(c, gin.H{"ok": true})
	}
}

func handleOwnerHeadersDeleteSet(ownerKind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		ownerId, ok := ownerIdFromContext(c, ownerKind)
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
		policyId, policy, ok := loadHeaderPolicyForOwner(c, ownerKind, ownerId, isRequest)
		if !ok {
			return
		}
		rpcClient, _ := getRPC(c)
		refs := make([]*shared.HTTPHeaderRef, 0, len(policy.SetHeaderRefs))
		for _, ref := range policy.SetHeaderRefs {
			if ref != nil && ref.HeaderId != headerId {
				refs = append(refs, ref)
			}
		}
		if _, err := rpcClient.HTTPHeaderPolicyRPC().UpdateHTTPHeaderPolicySettingHeaders(adminRPCContext(c, rpcClient), &pb.UpdateHTTPHeaderPolicySettingHeadersRequest{
			HttpHeaderPolicyId: policyId,
			HeadersJSON:        jsonBytes(refs, []any{}),
		}); err != nil {
			respondRPCError(c, err)
			return
		}
		respondOK(c, gin.H{"ok": true})
	}
}

func handleOwnerHeadersDeleteName(ownerKind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		ownerId, ok := ownerIdFromContext(c, ownerKind)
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
		policyId, policy, ok := loadHeaderPolicyForOwner(c, ownerKind, ownerId, isRequest)
		if !ok {
			return
		}
		rpcClient, _ := getRPC(c)
		var result = []string{}
		if c.Request.Method == http.MethodDelete {
			for _, name := range policy.DeleteHeaders {
				if name != strings.TrimSpace(req.Name) {
					result = append(result, name)
				}
			}
		} else {
			result = append(append(result, policy.DeleteHeaders...), strings.TrimSpace(req.Name))
		}
		if _, err := rpcClient.HTTPHeaderPolicyRPC().UpdateHTTPHeaderPolicyDeletingHeaders(adminRPCContext(c, rpcClient), &pb.UpdateHTTPHeaderPolicyDeletingHeadersRequest{
			HttpHeaderPolicyId: policyId,
			HeaderNames:        result,
		}); err != nil {
			respondRPCError(c, err)
			return
		}
		respondOK(c, gin.H{"ok": true})
	}
}

func handleOwnerHeadersCORS(ownerKind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		ownerId, ok := ownerIdFromContext(c, ownerKind)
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
		policyId, _, ok := loadHeaderPolicyForOwner(c, ownerKind, ownerId, isRequest)
		if !ok {
			return
		}
		rpcClient, _ := getRPC(c)
		if _, err := rpcClient.HTTPHeaderPolicyRPC().UpdateHTTPHeaderPolicyCORS(adminRPCContext(c, rpcClient), &pb.UpdateHTTPHeaderPolicyCORSRequest{
			HttpHeaderPolicyId: policyId,
			CorsJSON:           jsonBytes(body["cors"], nil),
		}); err != nil {
			respondRPCError(c, err)
			return
		}
		respondOK(c, gin.H{"ok": true})
	}
}

func handleOwnerHeadersNonStandard(ownerKind string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		ownerId, ok := ownerIdFromContext(c, ownerKind)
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
		policyId, _, ok := loadHeaderPolicyForOwner(c, ownerKind, ownerId, isRequest)
		if !ok {
			return
		}
		rpcClient, _ := getRPC(c)
		names := stringSlice(body["headerNames"])
		if _, err := rpcClient.HTTPHeaderPolicyRPC().UpdateHTTPHeaderPolicyNonStandardHeaders(adminRPCContext(c, rpcClient), &pb.UpdateHTTPHeaderPolicyNonStandardHeadersRequest{
			HttpHeaderPolicyId: policyId,
			HeaderNames:        names,
		}); err != nil {
			respondRPCError(c, err)
			return
		}
		respondOK(c, gin.H{"ok": true})
	}
}
