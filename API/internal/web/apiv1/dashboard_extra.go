// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"bytes"
	"net/http"
	"os"
	"os/exec"
	"regexp"
	"strings"
	"time"

	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/gin-gonic/gin"
)

func handleDashboardRestartLocalAPINode(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	exePath := strings.TrimSpace(stringValue(body["exePath"]))
	if exePath == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "找不到要重启的 API 节点文件")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	adminResp, err := rpcClient.AdminRPC().FindEnabledAdmin(adminRPCContext(c, rpcClient), &pb.FindEnabledAdminRequest{AdminId: currentAdminID(c)})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if adminResp.Admin == nil || !adminResp.Admin.IsSuper {
		respondError(c, http.StatusForbidden, errorCodeForbidden, "请切换到超级用户进行此操作")
		return
	}
	if stat, err := os.Stat(exePath); err != nil || stat.IsDir() {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "找不到要重启的 API 节点文件")
		return
	}
	var stdoutBuffer bytes.Buffer
	restartCmd := exec.Command(exePath, "restart")
	restartCmd.Stdout = &stdoutBuffer
	restartCmd.Stderr = &stdoutBuffer
	if err := restartCmd.Run(); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "运行失败: "+stdoutBuffer.String())
		return
	}
	time.Sleep(time.Second)
	for tries := 120; tries >= 0; tries-- {
		if tries == 0 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "启动超时, 请尝试手动启动")
			return
		}
		var statusBuffer bytes.Buffer
		statusCmd := exec.Command(exePath, "status")
		statusCmd.Stdout = &statusBuffer
		if err := statusCmd.Run(); err != nil {
			time.Sleep(time.Second)
			continue
		}
		if regexp.MustCompile(`pid:\s*\d+`).MatchString(statusBuffer.String()) {
			break
		}
		time.Sleep(time.Second)
	}
	respondOK(c, gin.H{"ok": true})
}
