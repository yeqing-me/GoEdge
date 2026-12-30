// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"net/http"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
)

func handleUserFeaturesGet(c *gin.Context) {
	userId, ok := parseInt64Param(c, "userId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	defsResp, err := rpcClient.UserRPC().FindAllUserFeatureDefinitions(ctx, &pb.FindAllUserFeatureDefinitionsRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	userResp, err := rpcClient.UserRPC().FindUserFeatures(ctx, &pb.FindUserFeaturesRequest{UserId: userId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	enabled := map[string]bool{}
	for _, f := range userResp.Features {
		enabled[f.Code] = true
	}
	items := []gin.H{}
	for _, f := range defsResp.Features {
		items = append(items, gin.H{
			"code": f.Code, "name": f.Name, "description": f.Description,
			"supportPlan": f.SupportPlan, "isOn": enabled[f.Code],
		})
	}
	respondOK(c, gin.H{"items": items})
}

func handleUserFeaturesUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	userId, ok := parseInt64Param(c, "userId")
	if !ok {
		return
	}
	var req struct {
		Codes    []string `json:"codes"`
		Features []string `json:"features"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	codes := req.Codes
	if codes == nil {
		codes = req.Features
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.UserRPC().UpdateUserFeatures(adminRPCContext(c, rpcClient), &pb.UpdateUserFeaturesRequest{UserId: userId, FeatureCodes: codes})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改用户功能权限")
	respondOK(c, gin.H{"ok": true})
}

func handleUserVerify(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	userId, ok := parseInt64Param(c, "userId")
	if !ok {
		return
	}
	var req struct {
		Result       string `json:"result"`
		RejectReason string `json:"rejectReason"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	var reject = req.Result == "reject" || req.Result == "delete"
	_, err := rpcClient.UserRPC().VerifyUser(ctx, &pb.VerifyUserRequest{UserId: userId, IsRejected: reject, RejectReason: strings.TrimSpace(req.RejectReason)})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if req.Result == "delete" {
		_, err = rpcClient.UserRPC().DeleteUser(ctx, &pb.DeleteUserRequest{UserId: userId})
		if err != nil {
			respondRPCError(c, err)
			return
		}
	}
	respondOK(c, gin.H{"ok": true})
}

func handleAccessKeyToggle(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	keyId, ok := parseInt64Param(c, "keyId")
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
	_, err := rpcClient.UserAccessKeyRPC().UpdateUserAccessKeyIsOn(adminRPCContext(c, rpcClient), &pb.UpdateUserAccessKeyIsOnRequest{
		UserAccessKeyId: keyId, IsOn: boolValue(body["isOn"]),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleAdminDetail(c *gin.Context) {
	adminId, ok := parseInt64Param(c, "adminId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.AdminRPC().FindEnabledAdmin(ctx, &pb.FindEnabledAdminRequest{AdminId: adminId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.Admin == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到系统用户")
		return
	}
	admin := resp.Admin
	modules := []string{}
	for _, m := range admin.Modules {
		modules = append(modules, m.Code)
	}
	accessKeys := []gin.H{}
	if akResp, err := rpcClient.UserAccessKeyRPC().FindAllEnabledUserAccessKeys(ctx, &pb.FindAllEnabledUserAccessKeysRequest{AdminId: adminId}); err == nil && akResp != nil {
		for _, k := range akResp.UserAccessKeys {
			accessKeys = append(accessKeys, gin.H{
				"id": k.Id, "uniqueId": k.UniqueId, "secret": k.Secret, "description": k.Description, "isOn": k.IsOn,
				"accessedAt": k.AccessedAt, "accessedTime": timeutil.FormatTime("Y-m-d H:i:s", k.AccessedAt),
			})
		}
	}
	otpIsOn := false
	otpSecret := ""
	if admin.OtpLogin != nil {
		otpIsOn = admin.OtpLogin.IsOn
	}
	if loginResp, e := rpcClient.LoginRPC().FindEnabledLogin(ctx, &pb.FindEnabledLoginRequest{AdminId: adminId, Type: "otp"}); e == nil && loginResp.Login != nil && loginResp.Login.IsOn {
		otpIsOn = true
		otpSecret = stringValue(parseJSONMap(loginResp.Login.ParamsJSON)["secret"])
	}
	respondOK(c, gin.H{
		"id": admin.Id, "username": admin.Username, "fullname": admin.Fullname, "isSuper": admin.IsSuper,
		"isOn": admin.IsOn, "canLogin": admin.CanLogin, "modules": modules, "otpIsOn": otpIsOn,
		"otpSecret": otpSecret, "hasWeakPassword": admin.HasWeakPassword,
		"accessKeys": accessKeys,
	})
}
