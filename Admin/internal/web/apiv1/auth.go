// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/configloaders"
	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeAdmin/internal/setup"
	"github.com/TeaOSLab/EdgeAdmin/internal/utils"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/index/loginutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/langs"
	"github.com/TeaOSLab/EdgeCommon/pkg/langs/codes"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/dao"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
	"github.com/iwind/TeaGo/maps"
	"github.com/iwind/TeaGo/rands"
	stringutil "github.com/iwind/TeaGo/utils/string"
	"github.com/xlzd/gotp"
)

type adminInfo struct {
	Id            int64    `json:"id"`
	Fullname      string   `json:"fullname"`
	Username      string   `json:"username"`
	IsSuper       bool     `json:"isSuper"`
	Modules       []string `json:"modules"`
	RegionChanged bool     `json:"regionChanged,omitempty"`
}

type loginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
	Remember bool   `json:"remember"`
}

type loginOTPRequest struct {
	Sid      string `json:"sid"`
	OtpCode  string `json:"otpCode"`
	Remember bool   `json:"remember"`
}

func handleLogin(c *gin.Context) {
	if !setup.IsConfigured() {
		respondError(c, http.StatusServiceUnavailable, errorCodeNotConfigured, "系统尚未配置")
		return
	}

	var req loginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Username = strings.TrimSpace(req.Username)
	req.Password = strings.TrimSpace(req.Password)
	if len(req.Username) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入用户名")
		return
	}
	if len(req.Password) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入密码")
		return
	}

	rpcClient, err := rpc.SharedRPC()
	if err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器出了点小问题："+err.Error())
		return
	}

	var encryptedPassword = stringutil.Md5(req.Password)
	resp, err := rpcClient.AdminRPC().LoginAdmin(rpcClient.Context(0), &pb.LoginAdminRequest{
		Username: req.Username,
		Password: encryptedPassword,
	})
	if err != nil {
		createLoginLog(c, rpcClient, 0, oplogs.LevelError, codes.AdminLogin_LogSystemError, err.Error())
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器出了点小问题："+err.Error())
		return
	}
	if !resp.IsOk {
		createLoginLog(c, rpcClient, 0, oplogs.LevelWarn, codes.AdminLogin_LogFailed, req.Username)
		respondError(c, http.StatusUnauthorized, errorCodeUnauthorized, "请输入正确的用户名密码")
		return
	}
	var adminId = resp.AdminId

	checkOTPResp, err := rpcClient.AdminRPC().CheckAdminOTPWithUsername(rpcClient.Context(0), &pb.CheckAdminOTPWithUsernameRequest{
		Username: req.Username,
	})
	if err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器出了点小问题："+err.Error())
		return
	}
	if checkOTPResp.RequireOTP {
		var sid = newSessionSID()
		err = writeOTPSessionValue(sid+"_otp", "adminId", strconv.FormatInt(adminId, 10))
		if err != nil {
			respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器出了点小问题："+err.Error())
			return
		}
		respondOK(c, gin.H{
			"requireOtp": true,
			"sid":        sid,
		})
		return
	}

	admin, err := completeLogin(c, rpcClient, adminId, req.Remember, codes.AdminLogin_LogSuccess, []any{req.Username})
	if err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器出了点小问题："+err.Error())
		return
	}
	respondOK(c, gin.H{
		"requireOtp": false,
		"admin":      admin,
	})
}

func handleLoginOTP(c *gin.Context) {
	if !setup.IsConfigured() {
		respondError(c, http.StatusServiceUnavailable, errorCodeNotConfigured, "系统尚未配置")
		return
	}

	var req loginOTPRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	req.Sid = strings.TrimSpace(req.Sid)
	req.OtpCode = strings.TrimSpace(req.OtpCode)
	if len(req.Sid) == 0 || len(req.Sid) > 64 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "参数错误，请重新登录")
		return
	}
	if len(req.OtpCode) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入正确的OTP动态密码")
		return
	}

	var otpSid = req.Sid + "_otp"
	var adminId, err = readOTPSessionAdminID(otpSid)
	if err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器出了点小问题："+err.Error())
		return
	}
	if adminId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "参数错误，请重新登录")
		return
	}

	rpcClient, err := rpc.SharedRPC()
	if err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器出了点小问题："+err.Error())
		return
	}

	otpLoginResp, err := rpcClient.LoginRPC().FindEnabledLogin(rpcClient.Context(0), &pb.FindEnabledLoginRequest{
		AdminId: adminId,
		Type:    "otp",
	})
	if err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器出了点小问题："+err.Error())
		return
	}
	if otpLoginResp.Login != nil && otpLoginResp.Login.IsOn {
		var loginParams = maps.Map{}
		err = json.Unmarshal(otpLoginResp.Login.ParamsJSON, &loginParams)
		if err != nil {
			respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器出了点小问题："+err.Error())
			return
		}
		var secret = loginParams.GetString("secret")
		if gotp.NewDefaultTOTP(secret).Now() != req.OtpCode {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入正确的OTP动态密码")
			return
		}
	}

	deleteOTPSession(otpSid)

	admin, err := completeLogin(c, rpcClient, adminId, req.Remember, codes.AdminLogin_LogOtpVerifiedSuccess, nil)
	if err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器出了点小问题："+err.Error())
		return
	}
	respondOK(c, gin.H{
		"admin": admin,
	})
}

func handleLogout(c *gin.Context) {
	var sid = requestSID(c.Request)
	if len(sid) > 0 {
		deleteSession(sid)
	}
	loginutils.UnsetCookieForRequest(c.Writer, c.Request, sid)
	respondOK(c, nil)
}

func handleMe(c *gin.Context) {
	var adminId = currentAdminID(c)
	rpcClient, err := rpc.SharedRPC()
	if err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器出了点小问题："+err.Error())
		return
	}
	admin, err := loadAdminInfo(rpcClient, adminId)
	if err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器出了点小问题："+err.Error())
		return
	}
	if admin == nil {
		respondError(c, http.StatusUnauthorized, errorCodeUnauthorized, "请先登录")
		return
	}
	if securityConfig, _ := configloaders.LoadSecurityConfig(); securityConfig != nil && securityConfig.CheckClientRegion {
		var sid = c.GetString(contextKeySessionSID)
		var values = readSessionValues(sid)
		var oldRegion = values["@region"]
		var currentRegion = loginutils.LookupIPRegion(loginutils.RemoteIPFromRequest(c.Request))
		if len(oldRegion) > 0 && currentRegion != oldRegion {
			admin.RegionChanged = true
		}
	}
	respondOK(c, admin)
}

func handleAuthValidate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var sid = c.GetString(contextKeySessionSID)
	if len(sid) == 0 {
		respondError(c, http.StatusUnauthorized, errorCodeUnauthorized, "请先登录")
		return
	}
	var ip = loginutils.RemoteIPFromRequest(c.Request)
	var region = loginutils.LookupIPRegion(ip)
	if err := writeSessionValues(sid, map[string]string{
		"@ip":     ip,
		"@region": region,
	}); err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "更新登录状态失败")
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func completeLogin(c *gin.Context, rpcClient *rpc.RPCClient, adminId int64, remember bool, logCode langs.MessageCode, logArgs []any) (*adminInfo, error) {
	var sid = newSessionSID()
	var ip = loginutils.RemoteIPFromRequest(c.Request)
	var fingerprint = loginutils.CalculateClientFingerprintFromRequest(c.Request)
	err := writeSessionValues(sid, map[string]string{
		"adminId":      strconv.FormatInt(adminId, 10),
		"@fingerprint": fingerprint,
		"@ip":          ip,
		"@region":      loginutils.LookupIPRegion(ip),
		"@localSid":    rands.HexString(32),
	})
	if err != nil {
		deleteSession(sid)
		return nil, err
	}

	_, err = rpcClient.LoginSessionRPC().ClearOldLoginSessions(rpcClient.Context(adminId), &pb.ClearOldLoginSessionsRequest{
		Sid: sid,
		Ip:  ip,
	})
	if err != nil {
		deleteSession(sid)
		return nil, err
	}

	loginutils.SetCookieForRequest(c.Writer, c.Request, sid, remember)

	createLoginLog(c, rpcClient, adminId, oplogs.LevelInfo, logCode, logArgs...)

	return loadAdminInfo(rpcClient, adminId)
}

func loadAdminInfo(rpcClient *rpc.RPCClient, adminId int64) (*adminInfo, error) {
	resp, err := rpcClient.AdminRPC().FindEnabledAdmin(rpcClient.Context(adminId), &pb.FindEnabledAdminRequest{AdminId: adminId})
	if err != nil {
		return nil, err
	}
	if resp.Admin == nil {
		return nil, nil
	}

	var modules = []string{}
	for _, module := range resp.Admin.Modules {
		modules = append(modules, module.Code)
	}

	return &adminInfo{
		Id:       resp.Admin.Id,
		Fullname: resp.Admin.Fullname,
		Username: resp.Admin.Username,
		IsSuper:  resp.Admin.IsSuper,
		Modules:  modules,
	}, nil
}

func createLoginLog(c *gin.Context, rpcClient *rpc.RPCClient, adminId int64, level string, messageCode langs.MessageCode, args ...any) {
	var description = langs.DefaultMessage(messageCode, args...)
	err := dao.SharedLogDAO.CreateAdminLog(rpcClient.Context(adminId), level, c.Request.URL.Path, description, loginutils.RemoteIPFromRequest(c.Request), messageCode, args)
	if err != nil {
		utils.PrintError(err)
	}
}
