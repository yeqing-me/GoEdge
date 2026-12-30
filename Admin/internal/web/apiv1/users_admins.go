// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/configloaders"
	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
)

// ==================== Platform Users ====================

func handleUsersList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var keyword = strings.TrimSpace(c.Query("keyword"))
	var isVerifying = parseBoolQuery(c, "isVerifying") || parseBoolQuery(c, "verifying")
	var mobileIsVerified int32 = -1
	if c.Query("mobileIsVerified") != "" {
		mobileIsVerified = parseInt32Query(c, "mobileIsVerified")
	} else if c.Query("mobileVerified") != "" {
		mobileIsVerified = parseInt32Query(c, "mobileVerified")
	}
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.UserRPC().CountAllEnabledUsers(ctx, &pb.CountAllEnabledUsersRequest{
		Keyword:          keyword,
		IsVerifying:      isVerifying,
		MobileIsVerified: mobileIsVerified,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.UserRPC().ListEnabledUsers(ctx, &pb.ListEnabledUsersRequest{
			Keyword:          keyword,
			IsVerifying:      isVerifying,
			MobileIsVerified: mobileIsVerified,
			Offset:           offset,
			Size:             size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, u := range listResp.Users {
			var clusterName = ""
			if u.NodeCluster != nil {
				clusterName = u.NodeCluster.Name
			}
			identitySubmitted := false
			if idResp, e := rpcClient.UserIdentityRPC().CheckUserIdentityIsSubmitted(ctx, &pb.CheckUserIdentityIsSubmittedRequest{UserId: u.Id}); e == nil && idResp != nil {
				identitySubmitted = idResp.IsSubmitted
			}
			items = append(items, gin.H{
				"id":                  u.Id,
				"username":            u.Username,
				"fullname":            u.Fullname,
				"mobile":              u.Mobile,
				"tel":                 u.Tel,
				"email":               u.Email,
				"verifiedMobile":      u.VerifiedMobile,
				"verifiedEmail":       u.VerifiedEmail,
				"remark":              u.Remark,
				"isOn":                u.IsOn,
				"isVerified":          u.IsVerified,
				"isRejected":          u.IsRejected,
				"identityIsSubmitted": identitySubmitted,
				"clusterName":         clusterName,
				"createdTime":         timeutil.FormatTime("Y-m-d H:i:s", u.CreatedAt),
			})
		}
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleUserCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Username  string `json:"username"`
		Password  string `json:"password"`
		Fullname  string `json:"fullname"`
		Mobile    string `json:"mobile"`
		Tel       string `json:"tel"`
		Email     string `json:"email"`
		Remark    string `json:"remark"`
		ClusterId int64  `json:"clusterId"`
		OtpOn     bool   `json:"otpOn"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Username = strings.TrimSpace(req.Username)
	req.Password = strings.TrimSpace(req.Password)
	req.Fullname = strings.TrimSpace(req.Fullname)
	if len(req.Username) == 0 || len(req.Password) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入用户名和密码")
		return
	}
	if len(req.Fullname) == 0 {
		req.Fullname = req.Username
	}

	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	checkResp, err := rpcClient.UserRPC().CheckUserUsername(ctx, &pb.CheckUserUsernameRequest{
		Username: req.Username,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if checkResp.Exists {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "该用户名已存在")
		return
	}

	resp, err := rpcClient.UserRPC().CreateUser(ctx, &pb.CreateUserRequest{
		Username:      req.Username,
		Password:      req.Password,
		Fullname:      req.Fullname,
		Mobile:        strings.TrimSpace(req.Mobile),
		Tel:           strings.TrimSpace(req.Tel),
		Email:         strings.TrimSpace(req.Email),
		Remark:        strings.TrimSpace(req.Remark),
		NodeClusterId: req.ClusterId,
		Source:        "admin",
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if req.OtpOn {
		if err := updateUserOTPLogin(rpcClient, ctx, resp.UserId, true); err != nil {
			respondRPCError(c, err)
			return
		}
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建平台用户 "+req.Username)
	respondOK(c, gin.H{"id": resp.UserId})
}

func handleUserDetail(c *gin.Context) {
	userId, ok := parseInt64Param(c, "userId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	resp, err := rpcClient.UserRPC().FindEnabledUser(ctx, &pb.FindEnabledUserRequest{UserId: userId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if resp.User == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到该用户")
		return
	}
	var u = resp.User
	var clusterId int64
	if u.NodeCluster != nil {
		clusterId = u.NodeCluster.Id
	}

	var accessKeys = []gin.H{}
	if akResp, err := rpcClient.UserAccessKeyRPC().FindAllEnabledUserAccessKeys(ctx, &pb.FindAllEnabledUserAccessKeysRequest{UserId: userId}); err == nil && akResp != nil {
		for _, k := range akResp.UserAccessKeys {
			accessKeys = append(accessKeys, gin.H{
				"id":            k.Id,
				"uniqueId":      k.UniqueId,
				"secret":        k.Secret,
				"description":   k.Description,
				"isOn":          k.IsOn,
				"accessedAt":    k.AccessedAt,
				"accessedTime":  timeutil.FormatTime("Y-m-d H:i:s", k.AccessedAt),
			})
		}
	}

	var otpIsOn = false
	otpSecret := ""
	if u.OtpLogin != nil && u.OtpLogin.IsOn {
		otpIsOn = true
	}
	if loginResp, e := rpcClient.LoginRPC().FindEnabledLogin(ctx, &pb.FindEnabledLoginRequest{UserId: userId, Type: "otp"}); e == nil && loginResp.Login != nil && loginResp.Login.IsOn {
		otpIsOn = true
		otpSecret = stringValue(parseJSONMap(loginResp.Login.ParamsJSON)["secret"])
	}
	respondOK(c, gin.H{
		"id":             u.Id,
		"username":       u.Username,
		"fullname":       u.Fullname,
		"mobile":         u.Mobile,
		"tel":            u.Tel,
		"email":          u.Email,
		"verifiedEmail":  u.VerifiedEmail,
		"verifiedMobile": u.VerifiedMobile,
		"remark":         u.Remark,
		"isOn":           u.IsOn,
		"isVerified":     u.IsVerified,
		"isRejected":     u.IsRejected,
		"rejectReason":   u.RejectReason,
		"registeredIP":   u.RegisteredIP,
		"bandwidthAlgo":  u.BandwidthAlgo,
		"otpIsOn":        otpIsOn,
		"otpSecret":      otpSecret,
		"clusterId":      clusterId,
		"createdTime":    timeutil.FormatTime("Y-m-d H:i:s", u.CreatedAt),
		"accessKeys":     accessKeys,
	})
}

func handleUserUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	userId, ok := parseInt64Param(c, "userId")
	if !ok {
		return
	}
	var req struct {
		Username      string  `json:"username"`
		Password      string  `json:"password"`
		Fullname      string  `json:"fullname"`
		Mobile        string  `json:"mobile"`
		Tel           *string `json:"tel"`
		Email         string  `json:"email"`
		Remark        string  `json:"remark"`
		ClusterId     int64   `json:"clusterId"`
		IsOn          bool    `json:"isOn"`
		BandwidthAlgo *string `json:"bandwidthAlgo"`
		OtpOn         *bool   `json:"otpOn"`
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
	var tel = ""
	var bandwidthAlgo = ""
	if req.Tel == nil || req.BandwidthAlgo == nil {
		existingResp, err := rpcClient.UserRPC().FindEnabledUser(ctx, &pb.FindEnabledUserRequest{UserId: userId})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		if existingResp.User != nil {
			tel = existingResp.User.Tel
			bandwidthAlgo = existingResp.User.BandwidthAlgo
		}
	}
	if req.Tel != nil {
		tel = strings.TrimSpace(*req.Tel)
	}
	if req.BandwidthAlgo != nil {
		bandwidthAlgo = strings.TrimSpace(*req.BandwidthAlgo)
	}
	_, err := rpcClient.UserRPC().UpdateUser(ctx, &pb.UpdateUserRequest{
		UserId:        userId,
		Username:      strings.TrimSpace(req.Username),
		Password:      strings.TrimSpace(req.Password),
		Fullname:      strings.TrimSpace(req.Fullname),
		Mobile:        strings.TrimSpace(req.Mobile),
		Tel:           tel,
		Email:         strings.TrimSpace(req.Email),
		Remark:        strings.TrimSpace(req.Remark),
		NodeClusterId: req.ClusterId,
		IsOn:          req.IsOn,
		BandwidthAlgo: bandwidthAlgo,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if req.OtpOn != nil {
		if err := updateUserOTPLogin(rpcClient, ctx, userId, *req.OtpOn); err != nil {
			respondRPCError(c, err)
			return
		}
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改平台用户 #"+strconv.FormatInt(userId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleUserDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	userId, ok := parseInt64Param(c, "userId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.UserRPC().DeleteUser(adminRPCContext(c, rpcClient), &pb.DeleteUserRequest{UserId: userId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleUserAccessKeyCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	userId, ok := parseInt64Param(c, "userId")
	if !ok {
		return
	}
	var req struct {
		Description string `json:"description"`
	}
	_ = c.ShouldBindJSON(&req)
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.UserAccessKeyRPC().CreateUserAccessKey(adminRPCContext(c, rpcClient), &pb.CreateUserAccessKeyRequest{
		UserId:      userId,
		Description: strings.TrimSpace(req.Description),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": resp.UserAccessKeyId})
}

func handleAccessKeyDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	keyId, ok := parseInt64Param(c, "keyId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.UserAccessKeyRPC().DeleteUserAccessKey(adminRPCContext(c, rpcClient), &pb.DeleteUserAccessKeyRequest{
		UserAccessKeyId: keyId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

// ==================== System Admins ====================

func handleAdminsList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	var keyword = strings.TrimSpace(c.Query("keyword"))
	var hasWeakPassword = parseBoolQuery(c, "hasWeakPassword")
	page, size, offset := parsePagination(c, 20)

	countResp, err := rpcClient.AdminRPC().CountAllEnabledAdmins(ctx, &pb.CountAllEnabledAdminsRequest{
		Keyword:         keyword,
		HasWeakPassword: hasWeakPassword,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}

	var items = []gin.H{}
	if countResp.Count > 0 {
		listResp, err := rpcClient.AdminRPC().ListEnabledAdmins(ctx, &pb.ListEnabledAdminsRequest{
			Keyword:         keyword,
			HasWeakPassword: hasWeakPassword,
			Offset:          offset,
			Size:            size,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, a := range listResp.Admins {
			var modules = []string{}
			for _, m := range a.Modules {
				modules = append(modules, m.Code)
			}
			otpIsOn := a.OtpLogin != nil && a.OtpLogin.IsOn
			items = append(items, gin.H{
				"id":              a.Id,
				"username":        a.Username,
				"fullname":        a.Fullname,
				"isSuper":         a.IsSuper,
				"isOn":            a.IsOn,
				"canLogin":        a.CanLogin,
				"modules":         modules,
				"otpIsOn":         otpIsOn,
				"hasWeakPassword": a.HasWeakPassword,
				"createdTime":     timeutil.FormatTime("Y-m-d H:i:s", a.CreatedAt),
			})
		}
	}

	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleAdminCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Username string   `json:"username"`
		Password string   `json:"password"`
		Fullname string   `json:"fullname"`
		IsSuper  bool     `json:"isSuper"`
		CanLogin bool     `json:"canLogin"`
		Modules  []string `json:"modules"`
		OtpOn    bool     `json:"otpOn"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Username = strings.TrimSpace(req.Username)
	req.Password = strings.TrimSpace(req.Password)
	req.Fullname = strings.TrimSpace(req.Fullname)
	if len(req.Username) == 0 || len(req.Password) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入用户名和密码")
		return
	}
	if len(req.Fullname) == 0 {
		req.Fullname = req.Username
	}

	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	existsResp, err := rpcClient.AdminRPC().CheckAdminUsername(ctx, &pb.CheckAdminUsernameRequest{
		Username: req.Username,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if existsResp.Exists {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "该用户名已存在")
		return
	}

	var moduleObjects = []gin.H{}
	for _, code := range req.Modules {
		moduleObjects = append(moduleObjects, gin.H{"code": code, "allowAll": true})
	}
	modulesJSON, _ := json.Marshal(moduleObjects)

	resp, err := rpcClient.AdminRPC().CreateAdmin(ctx, &pb.CreateAdminRequest{
		Username:    req.Username,
		Password:    req.Password,
		Fullname:    req.Fullname,
		IsSuper:     req.IsSuper,
		CanLogin:    req.CanLogin,
		ModulesJSON: modulesJSON,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if req.OtpOn {
		if err := updateAdminOTPLogin(rpcClient, ctx, resp.AdminId, true); err != nil {
			respondRPCError(c, err)
			return
		}
	}
	_ = configloaders.NotifyAdminModuleMappingChange()
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "创建系统管理员 "+req.Username)
	respondOK(c, gin.H{"id": resp.AdminId})
}

func handleAdminUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	adminId, ok := parseInt64Param(c, "adminId")
	if !ok {
		return
	}
	var req struct {
		Username string   `json:"username"`
		Password string   `json:"password"`
		Fullname string   `json:"fullname"`
		IsSuper  bool     `json:"isSuper"`
		IsOn     bool     `json:"isOn"`
		CanLogin bool     `json:"canLogin"`
		Modules  []string `json:"modules"`
		OtpOn    *bool    `json:"otpOn"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	var moduleObjects = []gin.H{}
	for _, code := range req.Modules {
		moduleObjects = append(moduleObjects, gin.H{"code": code, "allowAll": true})
	}
	modulesJSON, _ := json.Marshal(moduleObjects)

	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	var ctx = adminRPCContext(c, rpcClient)
	_, err := rpcClient.AdminRPC().UpdateAdmin(ctx, &pb.UpdateAdminRequest{
		AdminId:     adminId,
		Username:    strings.TrimSpace(req.Username),
		Password:    strings.TrimSpace(req.Password),
		Fullname:    strings.TrimSpace(req.Fullname),
		IsSuper:     req.IsSuper,
		IsOn:        req.IsOn,
		CanLogin:    req.CanLogin,
		ModulesJSON: modulesJSON,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if req.OtpOn != nil {
		if err := updateAdminOTPLogin(rpcClient, ctx, adminId, *req.OtpOn); err != nil {
			respondRPCError(c, err)
			return
		}
	}
	_ = configloaders.NotifyAdminModuleMappingChange()
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改系统管理员 #"+strconv.FormatInt(adminId, 10))
	respondOK(c, gin.H{"ok": true})
}

func handleAdminDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	adminId, ok := parseInt64Param(c, "adminId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.AdminRPC().DeleteAdmin(adminRPCContext(c, rpcClient), &pb.DeleteAdminRequest{AdminId: adminId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	_ = configloaders.NotifyAdminModuleMappingChange()
	respondOK(c, gin.H{"ok": true})
}

func handleAdminAccessKeysList(c *gin.Context) {
	adminId, ok := parseInt64Param(c, "adminId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.UserAccessKeyRPC().FindAllEnabledUserAccessKeys(adminRPCContext(c, rpcClient), &pb.FindAllEnabledUserAccessKeysRequest{
		AdminId: adminId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	var items = []gin.H{}
	for _, k := range resp.UserAccessKeys {
		items = append(items, gin.H{
			"id":           k.Id,
			"uniqueId":     k.UniqueId,
			"secret":       k.Secret,
			"description":  k.Description,
			"isOn":         k.IsOn,
			"accessedAt":   k.AccessedAt,
			"accessedTime": timeutil.FormatTime("Y-m-d H:i:s", k.AccessedAt),
		})
	}
	respondOK(c, gin.H{"items": items})
}

func handleAdminAccessKeyCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	adminId, ok := parseInt64Param(c, "adminId")
	if !ok {
		return
	}
	var req struct {
		Description string `json:"description"`
	}
	_ = c.ShouldBindJSON(&req)
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.UserAccessKeyRPC().CreateUserAccessKey(adminRPCContext(c, rpcClient), &pb.CreateUserAccessKeyRequest{
		AdminId:     adminId,
		Description: strings.TrimSpace(req.Description),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": resp.UserAccessKeyId})
}
