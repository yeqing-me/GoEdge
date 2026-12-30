// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"net/http"
	"regexp"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeAdmin/internal/setup"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/systemconfigs"
	"github.com/gin-gonic/gin"
)

func isStandaloneInstanceNotInitialized(rpcClient *rpc.RPCClient) (bool, error) {
	resp, err := rpcClient.SysSettingRPC().ReadSysSetting(rpcClient.Context(0), &pb.ReadSysSettingRequest{
		Code: systemconfigs.SettingCodeStandaloneInstanceInitialized,
	})
	if err != nil {
		return false, err
	}
	return string(resp.ValueJSON) == "0", nil
}

func handleInitPasswordStatus(c *gin.Context) {
	if !setup.IsConfigured() {
		respondOK(c, gin.H{"needInitPassword": false})
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	needInit, err := isStandaloneInstanceNotInitialized(rpcClient)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"needInitPassword": needInit})
}

func handleInitPasswordPost(c *gin.Context) {
	if !setup.IsConfigured() {
		respondError(c, http.StatusServiceUnavailable, errorCodeNotConfigured, "系统尚未配置")
		return
	}
	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Username = strings.TrimSpace(req.Username)
	req.Password = strings.TrimSpace(req.Password)
	if req.Username == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入登录用户名")
		return
	}
	if !regexp.MustCompile(`^[a-zA-Z0-9_]+$`).MatchString(req.Username) {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "用户名中只能包含英文、数字或下划线")
		return
	}
	if req.Password == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入密码")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	needInit, err := isStandaloneInstanceNotInitialized(rpcClient)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if !needInit {
		respondError(c, http.StatusForbidden, errorCodeForbidden, "系统已完成初始化")
		return
	}
	ctx := rpcClient.Context(0)
	adminResp, err := rpcClient.AdminRPC().FindAdminWithUsername(ctx, &pb.FindAdminWithUsernameRequest{Username: "admin"})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if adminResp.Admin == nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "数据错误，请将数据库中的 edgeAdmins 表中的用户名修改为 admin 后再试")
		return
	}
	if _, err := rpcClient.AdminRPC().UpdateAdminLogin(ctx, &pb.UpdateAdminLoginRequest{
		AdminId:  adminResp.Admin.Id,
		Username: req.Username,
		Password: req.Password,
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	if _, err := rpcClient.SysSettingRPC().UpdateSysSetting(ctx, &pb.UpdateSysSettingRequest{
		Code:      systemconfigs.SettingCodeStandaloneInstanceInitialized,
		ValueJSON: []byte("1"),
	}); err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}
