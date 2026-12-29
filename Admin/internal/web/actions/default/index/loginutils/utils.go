// Copyright 2023 GoEdge CDN goedge.cdn@gmail.com. All rights reserved. Official site: https://goedge.cloud .

package loginutils

import (
	"net"
	"net/http"
	"regexp"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/configloaders"
	teaconst "github.com/TeaOSLab/EdgeAdmin/internal/const"
	"github.com/TeaOSLab/EdgeCommon/pkg/iplibrary"
	"github.com/iwind/TeaGo/actions"
	stringutil "github.com/iwind/TeaGo/utils/string"
)

// CalculateClientFingerprint 计算客户端指纹
func CalculateClientFingerprint(action *actions.ActionObject) string {
	return CalculateClientFingerprintFromRequest(action.Request)
}

// CalculateClientFingerprintFromRequest 计算客户端指纹
func CalculateClientFingerprintFromRequest(request *http.Request) string {
	return stringutil.Md5(RemoteIPFromRequest(request) + "@" + request.UserAgent())
}

// RemoteIP 获取客户端IP
func RemoteIP(action *actions.ActionObject) string {
	return RemoteIPFromRequest(action.Request)
}

// RemoteIPFromRequest 获取客户端IP
func RemoteIPFromRequest(request *http.Request) string {
	securityConfig, _ := configloaders.LoadSecurityConfig()

	if securityConfig != nil {
		if len(securityConfig.ClientIPHeaderNames) > 0 {
			var headerNames = regexp.MustCompile(`[,;\s，、；]`).Split(securityConfig.ClientIPHeaderNames, -1)
			for _, headerName := range headerNames {
				headerName = http.CanonicalHeaderKey(strings.TrimSpace(headerName))
				if len(headerName) == 0 {
					continue
				}

				var ipValue = request.Header.Get(headerName)
				if net.ParseIP(ipValue) != nil {
					return ipValue
				}
			}

			if securityConfig.ClientIPHeaderOnly {
				return ""
			}
		}
	}

	ip, _, _ := net.SplitHostPort(request.RemoteAddr)
	return ip
}

// LookupIPRegion 查找登录区域
func LookupIPRegion(ip string) string {
	if len(ip) == 0 {
		return ""
	}

	var result = iplibrary.LookupIP(ip)
	if result != nil && result.IsOk() {
		// 这里不需要网络运营商信息
		return result.CountryName() + "@" + result.ProvinceName() + "@" + result.CityName() + "@" + result.TownName()
	}

	return ""
}

// SetCookie 设置Cookie
func SetCookie(action *actions.ActionObject, remember bool) {
	SetCookieForRequest(action.ResponseWriter, action.Request, action.Session().Sid, remember)
}

// SetCookieForRequest 设置Cookie
func SetCookieForRequest(writer http.ResponseWriter, request *http.Request, sid string, remember bool) {
	var maxAge = 0
	if remember {
		maxAge = 14 * 86400
	}
	var cookie = &http.Cookie{
		Name:     teaconst.CookieSID,
		Value:    sid,
		Path:     "/",
		MaxAge:   maxAge,
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	}
	if request.TLS != nil {
		cookie.SameSite = http.SameSiteStrictMode
		cookie.Secure = true
	}
	http.SetCookie(writer, cookie)
}

// UnsetCookie 重置Cookie
func UnsetCookie(action *actions.ActionObject) {
	var cookie = &http.Cookie{
		Name:     teaconst.CookieSID,
		Value:    action.Session().Sid,
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
	}
	if action.Request.TLS != nil {
		cookie.SameSite = http.SameSiteStrictMode
		cookie.Secure = true
	}
	action.AddCookie(cookie)
}

// UnsetCookieForRequest 重置Cookie
func UnsetCookieForRequest(writer http.ResponseWriter, request *http.Request, sid string) {
	var cookie = &http.Cookie{
		Name:     teaconst.CookieSID,
		Value:    sid,
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	}
	if request.TLS != nil {
		cookie.SameSite = http.SameSiteStrictMode
		cookie.Secure = true
	}
	http.SetCookie(writer, cookie)
}
