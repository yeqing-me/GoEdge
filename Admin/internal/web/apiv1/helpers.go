// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"context"
	"net/http"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/configloaders"
	teaconst "github.com/TeaOSLab/EdgeAdmin/internal/const"
	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeAdmin/internal/rpc"
	"github.com/TeaOSLab/EdgeAdmin/internal/utils"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/index/loginutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/dao"
	"github.com/gin-gonic/gin"
)

func requireModule(module string) gin.HandlerFunc {
	return func(c *gin.Context) {
		var adminId = currentAdminID(c)
		if len(module) > 0 && !configloaders.AllowModule(adminId, module) {
			respondError(c, http.StatusForbidden, errorCodeForbidden, "没有该模块的操作权限")
			return
		}
		c.Next()
	}
}

func denyDemoMode(c *gin.Context) bool {
	if teaconst.IsDemoMode {
		respondError(c, http.StatusForbidden, errorCodeForbidden, teaconst.ErrorDemoOperation)
		return true
	}
	return false
}

func getRPC(c *gin.Context) (*rpc.RPCClient, bool) {
	rpcClient, err := rpc.SharedRPC()
	if err != nil {
		respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器出了点小问题："+err.Error())
		return nil, false
	}
	return rpcClient, true
}

func adminRPCContext(c *gin.Context, rpcClient *rpc.RPCClient) context.Context {
	return rpcClient.Context(currentAdminID(c))
}

func respondRPCError(c *gin.Context, err error) {
	if err == nil {
		return
	}
	respondError(c, http.StatusInternalServerError, errorCodeInternal, "服务器出了点小问题："+err.Error())
}

func parsePagination(c *gin.Context, defaultSize int64) (page int64, size int64, offset int64) {
	if defaultSize <= 0 {
		defaultSize = 20
	}
	page, _ = strconv.ParseInt(c.Query("page"), 10, 64)
	if page < 1 {
		page = 1
	}
	var sizeStr = c.Query("size")
	if len(sizeStr) == 0 {
		sizeStr = c.Query("pageSize")
	}
	size, _ = strconv.ParseInt(sizeStr, 10, 64)
	if size <= 0 {
		size = defaultSize
	}
	if size > 200 {
		size = 200
	}
	offset = (page - 1) * size
	return
}

func parseInt64Param(c *gin.Context, name string) (int64, bool) {
	var raw = strings.TrimSpace(c.Param(name))
	val, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || val <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "无效的参数: "+name)
		return 0, false
	}
	return val, true
}

func parseInt64Query(c *gin.Context, name string) int64 {
	val, _ := strconv.ParseInt(strings.TrimSpace(c.Query(name)), 10, 64)
	return val
}

func parseInt32Query(c *gin.Context, name string) int32 {
	val, _ := strconv.ParseInt(strings.TrimSpace(c.Query(name)), 10, 32)
	return int32(val)
}

func parseBoolQuery(c *gin.Context, name string) bool {
	var v = strings.ToLower(strings.TrimSpace(c.Query(name)))
	return v == "1" || v == "true" || v == "yes"
}

func pagedResponse(items any, total int64, page int64, size int64) gin.H {
	return gin.H{
		"items": items,
		"total": total,
		"page":  page,
		"size":  size,
	}
}

func createAuditLog(c *gin.Context, rpcClient *rpc.RPCClient, level string, description string) {
	if rpcClient == nil {
		return
	}
	if len(level) == 0 {
		level = oplogs.LevelInfo
	}
	err := dao.SharedLogDAO.CreateAdminLog(
		rpcClient.Context(currentAdminID(c)),
		level,
		c.Request.URL.Path,
		description,
		loginutils.RemoteIPFromRequest(c.Request),
		"",
		nil,
	)
	if err != nil {
		utils.PrintError(err)
	}
}
