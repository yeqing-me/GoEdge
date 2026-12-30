// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/TeaOSLab/EdgeAdmin/internal/configloaders"
	teaconst "github.com/TeaOSLab/EdgeAdmin/internal/const"
	"github.com/TeaOSLab/EdgeAdmin/internal/nodes"
	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeAdmin/internal/setup"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/index/loginutils"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/helpers"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
	"github.com/iwind/TeaGo/rands"
)

const (
	contextKeyAdminID    = "adminId"
	contextKeySessionSID = "sessionSid"
)

var sharedSessionManager, _ = nodes.NewSessionManager()

func apiSecurityMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		if !helpers.CheckRequestAllowed(c.Request) {
			respondError(c, http.StatusForbidden, errorCodeForbidden, "请求被拒绝")
			return
		}
		c.Next()
	}
}

func requireAuth() gin.HandlerFunc {
	return func(c *gin.Context) {
		if !setup.IsConfigured() {
			respondError(c, http.StatusServiceUnavailable, errorCodeNotConfigured, "系统尚未配置")
			return
		}

		var sid = requestSID(c.Request)
		var values = readSessionValues(sid)
		var adminId, _ = strconv.ParseInt(values[teaconst.SessionAdminId], 10, 64)
		if adminId <= 0 {
			respondError(c, http.StatusUnauthorized, errorCodeUnauthorized, "请先登录")
			return
		}

		securityConfig, _ := configloaders.LoadSecurityConfig()
		if securityConfig != nil && securityConfig.CheckClientFingerprint {
			var oldFingerprint = values["@fingerprint"]
			if len(oldFingerprint) > 0 && oldFingerprint != loginutils.CalculateClientFingerprintFromRequest(c.Request) {
				deleteSession(sid)
				loginutils.UnsetCookieForRequest(c.Writer, c.Request, sid)
				respondError(c, http.StatusUnauthorized, errorCodeUnauthorized, "登录状态已失效，请重新登录")
				return
			}
		}
		var skipRegionCheck = c.Request.URL.Path == Prefix+"/auth/me" || c.Request.URL.Path == Prefix+"/auth/validate"
		if !skipRegionCheck && securityConfig != nil && securityConfig.CheckClientRegion {
			var oldRegion = values["@region"]
			if len(oldRegion) > 0 {
				var currentRegion = loginutils.LookupIPRegion(loginutils.RemoteIPFromRequest(c.Request))
				if currentRegion != oldRegion {
					respondError(c, http.StatusUnauthorized, "region_changed", "客户端区域已发生变化，请重新验证")
					return
				}
			}
		}

		if !configloaders.CheckAdmin(adminId) {
			deleteSession(sid)
			loginutils.UnsetCookieForRequest(c.Writer, c.Request, sid)
			respondError(c, http.StatusUnauthorized, errorCodeUnauthorized, "登录状态已失效，请重新登录")
			return
		}

		c.Set(contextKeyAdminID, adminId)
		c.Set(contextKeySessionSID, sid)
		c.Next()
	}
}

func currentAdminID(c *gin.Context) int64 {
	return c.GetInt64(contextKeyAdminID)
}

func requestSID(request *http.Request) string {
	cookie, err := request.Cookie(teaconst.CookieSID)
	if err != nil || cookie == nil || len(cookie.Value) != 32 {
		return ""
	}
	return cookie.Value
}

func readSessionValues(sid string) map[string]string {
	if len(sid) == 0 {
		return map[string]string{}
	}
	return sharedSessionManager.Read(sid)
}

func writeSessionValues(sid string, values map[string]string) error {
	for key, value := range values {
		if !sharedSessionManager.WriteItem(sid, key, value) {
			return errors.New("failed to write session value '" + key + "'")
		}
	}
	return nil
}

func deleteSession(sid string) {
	if len(sid) == 0 {
		return
	}
	sharedSessionManager.Delete(sid)
}

// readOTPSessionAdminID 读取OTP会话中的管理员ID
func readOTPSessionAdminID(otpSid string) (int64, error) {
	if len(otpSid) == 0 {
		return 0, nil
	}
	rpcClient, err := rpc.SharedRPC()
	if err != nil {
		return 0, err
	}
	resp, err := rpcClient.LoginSessionRPC().FindLoginSession(rpcClient.Context(0), &pb.FindLoginSessionRequest{Sid: otpSid})
	if err != nil {
		return 0, err
	}
	if resp.LoginSession == nil {
		return 0, nil
	}
	return resp.LoginSession.AdminId, nil
}

func writeOTPSessionValue(otpSid string, key string, value string) error {
	rpcClient, err := rpc.SharedRPC()
	if err != nil {
		return err
	}
	_, err = rpcClient.LoginSessionRPC().WriteLoginSessionValue(rpcClient.Context(0), &pb.WriteLoginSessionValueRequest{
		Sid:   otpSid,
		Key:   key,
		Value: value,
	})
	return err
}

func deleteOTPSession(otpSid string) {
	if len(otpSid) == 0 {
		return
	}
	rpcClient, err := rpc.SharedRPC()
	if err != nil {
		return
	}
	_, _ = rpcClient.LoginSessionRPC().DeleteLoginSession(rpcClient.Context(0), &pb.DeleteLoginSessionRequest{Sid: otpSid})
}

func newSessionSID() string {
	return rands.String(32)
}
