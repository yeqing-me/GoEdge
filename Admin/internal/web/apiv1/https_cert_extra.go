// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"net/mail"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/dns/domains/domainutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
	"github.com/gin-gonic/gin"
)

func handleServerHTTPSRequestCertOptions(c *gin.Context) {
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	serverNamesResp, err := rpcClient.ServerRPC().FindServerNames(ctx, &pb.FindServerNamesRequest{ServerId: serverId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	serverNameConfigs := []*serverconfigs.ServerNameConfig{}
	if len(serverNamesResp.ServerNamesJSON) > 0 {
		_ = json.Unmarshal(serverNamesResp.ServerNamesJSON, &serverNameConfigs)
	}
	serverNames := []string{}
	addName := func(name string) {
		name = strings.TrimSpace(name)
		if name == "" || !domainutils.ValidateDomainFormat(name) {
			return
		}
		for _, existing := range serverNames {
			if existing == name {
				return
			}
		}
		serverNames = append(serverNames, name)
	}
	for _, cfg := range serverNameConfigs {
		addName(cfg.Name)
		for _, subName := range cfg.SubNames {
			addName(subName)
		}
	}
	usersResp, err := rpcClient.ACMEUserRPC().FindAllACMEUsers(ctx, &pb.FindAllACMEUsersRequest{AdminId: currentAdminID(c), UserId: 0})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	users := []gin.H{}
	for _, u := range usersResp.AcmeUsers {
		users = append(users, gin.H{"id": u.Id, "email": u.Email, "description": u.Description, "providerCode": u.AcmeProviderCode})
	}
	providersResp, err := rpcClient.ACMEProviderRPC().FindAllACMEProviders(ctx, &pb.FindAllACMEProvidersRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	providers := []gin.H{}
	for _, provider := range providersResp.AcmeProviders {
		providers = append(providers, gin.H{"code": provider.Code, "name": provider.Name})
	}
	respondOK(c, gin.H{"serverNames": serverNames, "users": users, "providers": providers})
}

func handleServerHTTPSRequestCert(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	serverNames := uniqueNonEmptyStrings(stringSlice(body["serverNames"]))
	if len(serverNames) == 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "必须包含至少一个或多个域名")
		return
	}
	userId := int64Number(body["userId"])
	userEmail := strings.TrimSpace(stringValue(body["userEmail"]))
	asyncCreateCert := boolValue(body["asyncCreateCert"])
	providerCode := strings.TrimSpace(stringValue(body["providerCode"]))
	if providerCode == "" {
		providerCode = "letsencrypt"
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	var acmeUserId = userId
	if acmeUserId <= 0 && userEmail != "" {
		if _, err := mail.ParseAddress(userEmail); err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "Email 格式错误")
			return
		}
		createResp, err := rpcClient.ACMEUserRPC().CreateACMEUser(ctx, &pb.CreateACMEUserRequest{
			Email:            userEmail,
			AcmeProviderCode: providerCode,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		acmeUserId = createResp.AcmeUserId
	}
	if acmeUserId <= 0 {
		if !asyncCreateCert {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择或者填写用户")
			return
		}
		createResp, err := rpcClient.ACMEUserRPC().CreateACMEUser(ctx, &pb.CreateACMEUserRequest{
			Email:            providerCode + "-" + strconv.FormatInt(time.Now().UnixNano(), 10) + "@example.com",
			AcmeProviderCode: providerCode,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		acmeUserId = createResp.AcmeUserId
	}
	if asyncCreateCert {
		domainMap := map[string][]string{}
		for _, domain := range serverNames {
			parts := strings.Split(domain, ".")
			root := domain
			if len(parts) >= 2 {
				root = strings.Join(parts[len(parts)-2:], ".")
			}
			domainMap[root] = append(domainMap[root], domain)
		}
		taskIds := []int64{}
		var mutex sync.Mutex
		var wg sync.WaitGroup
		sem := make(chan struct{}, 10)
		for _, domains := range domainMap {
			domains := domains
			wg.Add(1)
			go func() {
				defer wg.Done()
				sem <- struct{}{}
				defer func() { <-sem }()
				resp, err := rpcClient.ACMETaskRPC().CreateACMETask(ctx, &pb.CreateACMETaskRequest{
					AcmeUserId: acmeUserId,
					Domains:    domains,
					AutoRenew:  true,
					AuthType:   "http",
					Async:      true,
				})
				if err == nil && resp != nil {
					mutex.Lock()
					taskIds = append(taskIds, resp.AcmeTaskId)
					mutex.Unlock()
				}
			}()
		}
		wg.Wait()
		respondOK(c, gin.H{"ok": true, "async": true, "taskIds": taskIds})
		return
	}
	taskResp, err := rpcClient.ACMETaskRPC().CreateACMETask(ctx, &pb.CreateACMETaskRequest{
		AcmeUserId: acmeUserId,
		Domains:    serverNames,
		AutoRenew:  true,
		AuthType:   "http",
		Async:      false,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	runResp, err := rpcClient.ACMETaskRPC().RunACMETask(ctx, &pb.RunACMETaskRequest{AcmeTaskId: taskResp.AcmeTaskId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if !runResp.IsOk {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "证书申请失败: "+runResp.Error)
		return
	}
	respondOK(c, gin.H{"ok": true, "async": false, "certId": runResp.SslCertId, "certRef": gin.H{"isOn": true, "certId": runResp.SslCertId}})
}
