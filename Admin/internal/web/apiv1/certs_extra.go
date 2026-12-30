// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"context"
	"crypto/tls"
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"github.com/TeaOSLab/EdgeAdmin/internal/oplogs"
	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/default/dns/domains/domainutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/sslconfigs"
	"github.com/gin-gonic/gin"
	timeutil "github.com/iwind/TeaGo/utils/time"
)

// ==================== SSL Cert Detail / Update / Batch ====================

func handleCertDetail(c *gin.Context) {
	certId, ok := parseInt64Param(c, "certId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.SSLCertRPC().FindEnabledSSLCertConfig(ctx, &pb.FindEnabledSSLCertConfigRequest{SslCertId: certId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	cfg := &sslconfigs.SSLCertConfig{}
	if len(resp.SslCertJSON) == 0 || json.Unmarshal(resp.SslCertJSON, cfg) != nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到证书")
		return
	}
	servers := []gin.H{}
	if sResp, err := rpcClient.ServerRPC().FindAllEnabledServersWithSSLCertId(ctx, &pb.FindAllEnabledServersWithSSLCertIdRequest{SslCertId: certId}); err == nil && sResp != nil {
		for _, s := range sResp.Servers {
			servers = append(servers, gin.H{"id": s.Id, "name": s.Name})
		}
	}
	var countAPINodes int64
	if aResp, err := rpcClient.APINodeRPC().CountAllEnabledAPINodesWithSSLCertId(ctx, &pb.CountAllEnabledAPINodesWithSSLCertIdRequest{SslCertId: certId}); err == nil && aResp != nil {
		countAPINodes = aResp.Count
	}
	var userId int64
	var userName = ""
	if uResp, err := rpcClient.SSLCertRPC().FindSSLCertUser(ctx, &pb.FindSSLCertUserRequest{SslCertId: certId}); err == nil && uResp != nil && uResp.User != nil {
		userId = uResp.User.Id
		userName = uResp.User.Fullname
		if userName == "" {
			userName = uResp.User.Username
		}
	}
	var topIssuer = ""
	if len(cfg.CommonNames) > 0 {
		topIssuer = cfg.CommonNames[len(cfg.CommonNames)-1]
	}
	respondOK(c, gin.H{
		"id": cfg.Id, "isOn": cfg.IsOn, "name": cfg.Name, "description": cfg.Description,
		"certData": string(cfg.CertData), "keyData": string(cfg.KeyData),
		"dnsNames": cfg.DNSNames, "commonNames": cfg.CommonNames, "topIssuer": topIssuer, "isCA": cfg.IsCA, "isACME": cfg.IsACME,
		"userId": userId, "userName": userName,
		"beginTime": timeutil.FormatTime("Y-m-d", cfg.TimeBeginAt), "endTime": timeutil.FormatTime("Y-m-d", cfg.TimeEndAt),
		"timeBeginAt": cfg.TimeBeginAt, "timeEndAt": cfg.TimeEndAt, "servers": servers, "countAPINodes": countAPINodes,
	})
}

func handleCertUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	certId, ok := parseInt64Param(c, "certId")
	if !ok {
		return
	}
	var req struct {
		Name        string `json:"name"`
		Description string `json:"description"`
		IsOn        bool   `json:"isOn"`
		IsCA        bool   `json:"isCA"`
		CertData    string `json:"certData"`
		KeyData     string `json:"keyData"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入证书名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	resp, err := rpcClient.SSLCertRPC().FindEnabledSSLCertConfig(ctx, &pb.FindEnabledSSLCertConfigRequest{SslCertId: certId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	cfg := &sslconfigs.SSLCertConfig{}
	if len(resp.SslCertJSON) == 0 || json.Unmarshal(resp.SslCertJSON, cfg) != nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到证书")
		return
	}
	cfg.Name = strings.TrimSpace(req.Name)
	cfg.Description = strings.TrimSpace(req.Description)
	cfg.IsOn = req.IsOn
	cfg.IsCA = req.IsCA
	if strings.TrimSpace(req.CertData) != "" {
		cfg.CertData = []byte(req.CertData)
	}
	if strings.TrimSpace(req.KeyData) != "" {
		cfg.KeyData = []byte(req.KeyData)
	}
	if err := cfg.Init(context.Background()); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "证书解析失败："+err.Error())
		return
	}
	_, err = rpcClient.SSLCertRPC().UpdateSSLCert(ctx, &pb.UpdateSSLCertRequest{
		SslCertId: certId, IsOn: cfg.IsOn, Name: cfg.Name, Description: cfg.Description,
		IsCA: cfg.IsCA, CertData: cfg.CertData, KeyData: cfg.KeyData,
		TimeBeginAt: cfg.TimeBeginAt, TimeEndAt: cfg.TimeEndAt, DnsNames: cfg.DNSNames, CommonNames: cfg.CommonNames,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	createAuditLog(c, rpcClient, oplogs.LevelInfo, "修改SSL证书 "+cfg.Name)
	respondOK(c, gin.H{"ok": true})
}

func handleCertBatchCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var userId int64
	var pbCerts []*pb.CreateSSLCertsRequestCert
	if strings.HasPrefix(strings.ToLower(c.ContentType()), "multipart/form-data") {
		form, err := c.MultipartForm()
		if err != nil {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "读取上传文件失败")
			return
		}
		if values := form.Value["userId"]; len(values) > 0 {
			userId = int64Number(values[0])
		}
		var files = form.File["files"]
		if len(files) == 0 {
			files = form.File["certFiles"]
		}
		if len(files) == 0 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请选择要上传的证书和私钥文件")
			return
		}
		type certFile struct {
			filename string
			data     []byte
		}
		var certFiles = []certFile{}
		var keyFiles = [][]byte{}
		for _, fileHeader := range files {
			f, openErr := fileHeader.Open()
			if openErr != nil {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "文件"+fileHeader.Filename+"读取失败")
				return
			}
			data, readErr := io.ReadAll(f)
			_ = f.Close()
			if readErr != nil {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "文件"+fileHeader.Filename+"读取失败")
				return
			}
			upperData := strings.ToUpper(string(data))
			if strings.Contains(upperData, "CERTIFICATE-") {
				certFiles = append(certFiles, certFile{filename: fileHeader.Filename, data: data})
			} else if strings.Contains(upperData, "PRIVATE KEY-") {
				keyFiles = append(keyFiles, data)
			} else {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "文件"+fileHeader.Filename+"格式错误，无法识别是证书还是私钥")
				return
			}
		}
		if len(certFiles) != len(keyFiles) {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "证书文件和私钥文件数量不一致")
			return
		}
		var keyUsed = make([]bool, len(keyFiles))
		for _, certFile := range certFiles {
			var matched = -1
			for keyIndex, keyData := range keyFiles {
				if keyUsed[keyIndex] {
					continue
				}
				if _, err := tls.X509KeyPair(certFile.data, keyData); err == nil {
					matched = keyIndex
					break
				}
			}
			if matched < 0 {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "找不到"+certFile.filename+"对应的私钥")
				return
			}
			keyUsed[matched] = true
			cfg := &sslconfigs.SSLCertConfig{CertData: certFile.data, KeyData: keyFiles[matched]}
			if err := cfg.Init(context.Background()); err != nil {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "证书"+certFile.filename+"校验失败："+err.Error())
				return
			}
			name := certFile.filename
			if idx := strings.LastIndexAny(name, "./\\"); idx >= 0 {
				name = name[idx+1:]
			}
			if len(cfg.DNSNames) > 0 {
				name = cfg.DNSNames[0]
				if len(cfg.DNSNames) > 1 {
					name += "等" + strconv.Itoa(len(cfg.DNSNames)) + "个域名"
				}
			}
			cfg.Name = name
			pbCerts = append(pbCerts, &pb.CreateSSLCertsRequestCert{
				IsOn: true, Name: cfg.Name, Description: "", IsCA: false,
				CertData: cfg.CertData, KeyData: cfg.KeyData, TimeBeginAt: cfg.TimeBeginAt, TimeEndAt: cfg.TimeEndAt,
				DnsNames: cfg.DNSNames, CommonNames: cfg.CommonNames,
			})
		}
	} else {
		var req struct {
			UserId int64 `json:"userId"`
			Certs  []struct {
				Name        string `json:"name"`
				Description string `json:"description"`
				CertData    string `json:"certData"`
				KeyData     string `json:"keyData"`
				IsCA        bool   `json:"isCA"`
				IsOn        *bool  `json:"isOn"`
			} `json:"certs"`
		}
		if err := c.ShouldBindJSON(&req); err != nil || len(req.Certs) == 0 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请提交要上传的证书")
			return
		}
		userId = req.UserId
		for _, item := range req.Certs {
			if strings.TrimSpace(item.Name) == "" || strings.TrimSpace(item.CertData) == "" {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "证书名称和证书内容不能为空")
				return
			}
			var isOn = true
			if item.IsOn != nil {
				isOn = *item.IsOn
			}
			cfg := &sslconfigs.SSLCertConfig{Name: item.Name, Description: item.Description, IsCA: item.IsCA, CertData: []byte(item.CertData), KeyData: []byte(item.KeyData)}
			if err := cfg.Init(context.Background()); err != nil {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "证书「"+item.Name+"」解析失败："+err.Error())
				return
			}
			pbCerts = append(pbCerts, &pb.CreateSSLCertsRequestCert{
				IsOn: isOn, Name: cfg.Name, Description: cfg.Description, IsCA: cfg.IsCA,
				CertData: cfg.CertData, KeyData: cfg.KeyData, TimeBeginAt: cfg.TimeBeginAt, TimeEndAt: cfg.TimeEndAt,
				DnsNames: cfg.DNSNames, CommonNames: cfg.CommonNames,
			})
		}
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.SSLCertRPC().CreateSSLCerts(adminRPCContext(c, rpcClient), &pb.CreateSSLCertsRequest{SSLCerts: pbCerts, UserId: userId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ids": resp.SslCertIds})
}


func validateACMETaskParams(authType string, acmeUserId int64, dnsProviderId int64, dnsDomain string, domains []string) ([]string, string) {
	if authType != "dns" && authType != "http" {
		return nil, "无法识别的认证方式"
	}
	if acmeUserId <= 0 {
		return nil, "请选择一个申请证书的用户"
	}
	dnsDomain = strings.ToLower(strings.TrimSpace(dnsDomain))
	if authType == "dns" {
		if dnsProviderId <= 0 {
			return nil, "请选择DNS服务商"
		}
		if dnsDomain == "" {
			return nil, "请输入顶级域名"
		}
		if !domainutils.ValidateDomainFormat(dnsDomain) {
			return nil, "请输入正确的顶级域名"
		}
	}
	if len(domains) == 0 {
		return nil, "请输入证书域名列表"
	}
	var realDomains = make([]string, 0, len(domains))
	for _, domain := range domains {
		domain = strings.ToLower(strings.TrimSpace(domain))
		if domain == "" {
			continue
		}
		if authType == "dns" {
			if !strings.HasSuffix(domain, "."+dnsDomain) && domain != dnsDomain {
				return nil, "证书域名中的" + domain + "和顶级域名不一致"
			}
		} else if strings.Contains(domain, "*") {
			return nil, "在HTTP认证时域名" + domain + "不能包含通配符"
		}
		realDomains = append(realDomains, domain)
	}
	if len(realDomains) == 0 {
		return nil, "请输入证书域名列表"
	}
	return realDomains, ""
}

// ==================== ACME ====================

func handleACMEProviders(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.ACMEProviderRPC().FindAllACMEProviders(adminRPCContext(c, rpcClient), &pb.FindAllACMEProvidersRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	for _, p := range resp.AcmeProviders {
		items = append(items, gin.H{
			"code": p.Code, "name": p.Name, "description": p.Description, "apiURL": p.ApiURL,
			"requireEAB": p.RequireEAB, "eabDescription": p.EabDescription,
		})
	}
	respondOK(c, gin.H{"items": items})
}

func acmeUserItem(u *pb.ACMEUser) gin.H {
	providerName := ""
	providerCode := u.AcmeProviderCode
	if u.AcmeProvider != nil {
		providerName = u.AcmeProvider.Name
		providerCode = u.AcmeProvider.Code
	}
	accountName := ""
	accountId := int64(0)
	if u.AcmeProviderAccount != nil {
		accountName = u.AcmeProviderAccount.Name
		accountId = u.AcmeProviderAccount.Id
	}
	return gin.H{
		"id": u.Id, "email": u.Email, "description": u.Description, "createdTime": timeutil.FormatTime("Y-m-d H:i:s", u.CreatedAt),
		"providerCode": providerCode, "providerName": providerName, "accountId": accountId, "accountName": accountName,
	}
}

func handleACMEUsersList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	page, size, offset := parsePagination(c, 20)
	ctx := adminRPCContext(c, rpcClient)
	countResp, err := rpcClient.ACMEUserRPC().CountACMEUsers(ctx, &pb.CountAcmeUsersRequest{AdminId: currentAdminID(c), UserId: parseInt64Query(c, "userId")})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	if countResp.Count > 0 {
		resp, err := rpcClient.ACMEUserRPC().ListACMEUsers(ctx, &pb.ListACMEUsersRequest{AdminId: currentAdminID(c), UserId: parseInt64Query(c, "userId"), Offset: offset, Size: size})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, u := range resp.AcmeUsers {
			items = append(items, acmeUserItem(u))
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleACMEUserCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		UserId       int64  `json:"userId"`
		Email        string `json:"email"`
		Description  string `json:"description"`
		ProviderCode string `json:"providerCode"`
		AccountId    int64  `json:"accountId"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Email) == "" || strings.TrimSpace(req.ProviderCode) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入邮箱并选择服务商")
		return
	}
	req.Email = strings.TrimSpace(req.Email)
	if !regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`).MatchString(req.Email) {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入正确的邮箱格式")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	providerResp, err := rpcClient.ACMEProviderRPC().FindACMEProviderWithCode(ctx, &pb.FindACMEProviderWithCodeRequest{AcmeProviderCode: req.ProviderCode})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if providerResp.AcmeProvider == nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "找不到要选择的服务商")
		return
	}
	if providerResp.AcmeProvider.RequireEAB && req.AccountId <= 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此服务商要求必须选择或创建服务商账号")
		return
	}
	if req.AccountId > 0 {
		countResp, err := rpcClient.ACMEUserRPC().CountACMEUsers(ctx, &pb.CountAcmeUsersRequest{AcmeProviderAccountId: req.AccountId})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		if countResp.Count > 0 {
			respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此服务商账号已被别的用户使用，请换成别的账号")
			return
		}
	}
	resp, err := rpcClient.ACMEUserRPC().CreateACMEUser(ctx, &pb.CreateACMEUserRequest{
		UserId: req.UserId, Email: req.Email, Description: strings.TrimSpace(req.Description), AcmeProviderCode: req.ProviderCode, AcmeProviderAccountId: req.AccountId,
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": resp.AcmeUserId})
}

func handleACMEUserUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	userId, ok := parseInt64Param(c, "acmeUserId")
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
	_, err := rpcClient.ACMEUserRPC().UpdateACMEUser(adminRPCContext(c, rpcClient), &pb.UpdateACMEUserRequest{AcmeUserId: userId, Description: strings.TrimSpace(req.Description)})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleACMEUserDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	userId, ok := parseInt64Param(c, "acmeUserId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	if countResp, err := rpcClient.ACMETaskRPC().CountAllEnabledACMETasksWithACMEUserId(ctx, &pb.CountAllEnabledACMETasksWithACMEUserIdRequest{AcmeUserId: userId}); err == nil && countResp != nil && countResp.Count > 0 {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "此 ACME 用户下还有任务，不能删除")
		return
	}
	_, err := rpcClient.ACMEUserRPC().DeleteACMEUser(ctx, &pb.DeleteACMEUserRequest{AcmeUserId: userId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func acmeAccountItem(a *pb.ACMEProviderAccount) gin.H {
	providerName := ""
	if a.AcmeProvider != nil {
		providerName = a.AcmeProvider.Name
	}
	return gin.H{
		"id": a.Id, "name": a.Name, "isOn": a.IsOn, "providerCode": a.ProviderCode, "providerName": providerName,
		"eabKid": a.EabKid, "error": a.Error,
	}
}

func handleACMEAccountsList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	page, size, offset := parsePagination(c, 20)
	ctx := adminRPCContext(c, rpcClient)
	countResp, err := rpcClient.ACMEProviderAccountRPC().CountAllEnabledACMEProviderAccounts(ctx, &pb.CountAllEnabledACMEProviderAccountsRequest{})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	if countResp.Count > 0 {
		resp, err := rpcClient.ACMEProviderAccountRPC().ListEnabledACMEProviderAccounts(ctx, &pb.ListEnabledACMEProviderAccountsRequest{Offset: offset, Size: size})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, a := range resp.AcmeProviderAccounts {
			items = append(items, acmeAccountItem(a))
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleACMEAccountCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		Name         string `json:"name"`
		ProviderCode string `json:"providerCode"`
		EabKid       string `json:"eabKid"`
		EabKey       string `json:"eabKey"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" || strings.TrimSpace(req.ProviderCode) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入账号名称并选择服务商")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.ACMEProviderAccountRPC().CreateACMEProviderAccount(adminRPCContext(c, rpcClient), &pb.CreateACMEProviderAccountRequest{
		Name: strings.TrimSpace(req.Name), ProviderCode: req.ProviderCode, EabKid: strings.TrimSpace(req.EabKid), EabKey: strings.TrimSpace(req.EabKey),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": resp.AcmeProviderAccountId})
}

func handleACMEAccountUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	accountId, ok := parseInt64Param(c, "accountId")
	if !ok {
		return
	}
	var req struct {
		Name   string `json:"name"`
		EabKid string `json:"eabKid"`
		EabKey string `json:"eabKey"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请输入账号名称")
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.ACMEProviderAccountRPC().UpdateACMEProviderAccount(adminRPCContext(c, rpcClient), &pb.UpdateACMEProviderAccountRequest{
		AcmeProviderAccountId: accountId, Name: strings.TrimSpace(req.Name), EabKid: strings.TrimSpace(req.EabKid), EabKey: strings.TrimSpace(req.EabKey),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleACMEAccountDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	accountId, ok := parseInt64Param(c, "accountId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.ACMEProviderAccountRPC().DeleteACMEProviderAccount(adminRPCContext(c, rpcClient), &pb.DeleteACMEProviderAccountRequest{AcmeProviderAccountId: accountId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func acmeTaskItem(t *pb.ACMETask) gin.H {
	email := ""
	acmeUserId := int64(0)
	if t.AcmeUser != nil {
		email = t.AcmeUser.Email
		acmeUserId = t.AcmeUser.Id
	}
	dnsProviderName := ""
	dnsProviderId := int64(0)
	if t.DnsProvider != nil {
		dnsProviderName = t.DnsProvider.Name
		dnsProviderId = t.DnsProvider.Id
	}
	certId := int64(0)
	beginTime := ""
	endTime := ""
	if t.SslCert != nil {
		certId = t.SslCert.Id
		beginTime = timeutil.FormatTime("Y-m-d", t.SslCert.TimeBeginAt)
		endTime = timeutil.FormatTime("Y-m-d", t.SslCert.TimeEndAt)
	}
	var latestLog = gin.H(nil)
	if t.LatestACMETaskLog != nil {
		latestLog = gin.H{
			"id": t.LatestACMETaskLog.Id, "isOk": t.LatestACMETaskLog.IsOk,
			"error": t.LatestACMETaskLog.Error, "createdTime": timeutil.FormatTime("Y-m-d H:i:s", t.LatestACMETaskLog.CreatedAt),
		}
	}
	return gin.H{
		"id": t.Id, "isOn": t.IsOn, "authType": t.AuthType, "authURL": t.AuthURL, "dnsDomain": t.DnsDomain,
		"domains": t.Domains, "autoRenew": t.AutoRenew, "acmeUserId": acmeUserId, "acmeUserEmail": email,
		"dnsProviderId": dnsProviderId, "dnsProviderName": dnsProviderName, "certId": certId,
		"beginTime": beginTime, "endTime": endTime, "createdTime": timeutil.FormatTime("Y-m-d H:i:s", t.CreatedAt),
		"latestLog": latestLog,
	}
}

func handleACMETasksList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 20)
	var taskType = strings.TrimSpace(c.Query("type"))
	var keyword = strings.TrimSpace(c.Query("keyword"))
	var userId = parseInt64Query(c, "userId")
	var userType = strings.TrimSpace(c.Query("userType"))
	var userOnly = userType == "user" || userId > 0
	var req = &pb.CountAllEnabledACMETasksRequest{Keyword: keyword, UserId: userId, UserOnly: userOnly}
	switch taskType {
	case "available":
		req.IsAvailable = true
	case "expired":
		req.IsExpired = true
	case "expiring7", "7days":
		req.ExpiringDays = 7
	case "expiring30", "30days":
		req.ExpiringDays = 30
	}
	countResp, err := rpcClient.ACMETaskRPC().CountAllEnabledACMETasks(ctx, req)
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	if countResp.Count > 0 {
		resp, err := rpcClient.ACMETaskRPC().ListEnabledACMETasks(ctx, &pb.ListEnabledACMETasksRequest{
			Offset: offset, Size: size, Keyword: keyword, IsAvailable: req.IsAvailable, IsExpired: req.IsExpired, ExpiringDays: req.ExpiringDays,
			UserId: userId, UserOnly: userOnly,
		})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, t := range resp.AcmeTasks {
			row := acmeTaskItem(t)
			if uResp, e := rpcClient.ACMETaskRPC().FindACMETaskUser(ctx, &pb.FindACMETaskUserRequest{AcmeTaskId: t.Id}); e == nil && uResp != nil && uResp.User != nil {
				row["userId"] = uResp.User.Id
				row["userName"] = uResp.User.Fullname
				if uResp.User.Fullname == "" {
					row["userName"] = uResp.User.Username
				}
			}
			items = append(items, row)
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleACMETaskCreate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	var req struct {
		UserId        int64    `json:"userId"`
		AcmeUserId    int64    `json:"acmeUserId"`
		DnsProviderId int64    `json:"dnsProviderId"`
		DnsDomain     string   `json:"dnsDomain"`
		Domains       []string `json:"domains"`
		AutoRenew     bool     `json:"autoRenew"`
		AuthType      string   `json:"authType"`
		AuthURL       string   `json:"authURL"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	if req.AuthType == "" {
		req.AuthType = "http"
	}
	domains, errMsg := validateACMETaskParams(req.AuthType, req.AcmeUserId, req.DnsProviderId, req.DnsDomain, req.Domains)
	if errMsg != "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, errMsg)
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.ACMETaskRPC().CreateACMETask(adminRPCContext(c, rpcClient), &pb.CreateACMETaskRequest{
		UserId: req.UserId, AcmeUserId: req.AcmeUserId, DnsProviderId: req.DnsProviderId, DnsDomain: strings.ToLower(strings.TrimSpace(req.DnsDomain)),
		Domains: domains, AutoRenew: req.AutoRenew, AuthType: req.AuthType, AuthURL: strings.TrimSpace(req.AuthURL),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"id": resp.AcmeTaskId})
}

func handleACMETaskUpdate(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	taskId, ok := parseInt64Param(c, "taskId")
	if !ok {
		return
	}
	var req struct {
		AuthType      string   `json:"authType"`
		AcmeUserId    int64    `json:"acmeUserId"`
		DnsProviderId int64    `json:"dnsProviderId"`
		DnsDomain     string   `json:"dnsDomain"`
		Domains       []string `json:"domains"`
		AutoRenew     bool     `json:"autoRenew"`
		AuthURL       string   `json:"authURL"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
		return
	}
	if req.AuthType == "" {
		req.AuthType = "http"
	}
	domains, errMsg := validateACMETaskParams(req.AuthType, req.AcmeUserId, req.DnsProviderId, req.DnsDomain, req.Domains)
	if errMsg != "" {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, errMsg)
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.ACMETaskRPC().UpdateACMETask(adminRPCContext(c, rpcClient), &pb.UpdateACMETaskRequest{
		AcmeTaskId: taskId, AcmeUserId: req.AcmeUserId, DnsProviderId: req.DnsProviderId, DnsDomain: strings.ToLower(strings.TrimSpace(req.DnsDomain)),
		Domains: domains, AutoRenew: req.AutoRenew, AuthURL: strings.TrimSpace(req.AuthURL),
	})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleACMETaskDelete(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	taskId, ok := parseInt64Param(c, "taskId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	_, err := rpcClient.ACMETaskRPC().DeleteACMETask(adminRPCContext(c, rpcClient), &pb.DeleteACMETaskRequest{AcmeTaskId: taskId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"ok": true})
}

func handleACMETaskRun(c *gin.Context) {
	if denyDemoMode(c) {
		return
	}
	taskId, ok := parseInt64Param(c, "taskId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	resp, err := rpcClient.ACMETaskRPC().RunACMETask(adminRPCContext(c, rpcClient), &pb.RunACMETaskRequest{AcmeTaskId: taskId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	respondOK(c, gin.H{"isOk": resp.IsOk, "error": resp.Error, "certId": resp.SslCertId})
}

// ==================== OCSP ====================

func handleCertOCSPList(c *gin.Context) {
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	page, size, offset := parsePagination(c, 20)
	keyword := strings.TrimSpace(c.Query("keyword"))
	countResp, err := rpcClient.SSLCertRPC().CountAllSSLCertsWithOCSPError(ctx, &pb.CountAllSSLCertsWithOCSPErrorRequest{Keyword: keyword})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	items := []gin.H{}
	if countResp.Count > 0 {
		resp, err := rpcClient.SSLCertRPC().ListSSLCertsWithOCSPError(ctx, &pb.ListSSLCertsWithOCSPErrorRequest{Keyword: keyword, Offset: offset, Size: size})
		if err != nil {
			respondRPCError(c, err)
			return
		}
		for _, cert := range resp.SslCerts {
			items = append(items, gin.H{
				"id": cert.Id, "name": cert.Name, "isOn": cert.IsOn, "isCA": cert.IsCA, "isACME": cert.IsACME,
				"dnsNames": cert.DnsNames, "commonNames": cert.CommonNames, "ocspError": cert.OcspError,
				"ocspIsUpdated": cert.OcspIsUpdated, "hasOCSP": len(cert.Ocsp) > 0,
				"beginTime": timeutil.FormatTime("Y-m-d", cert.TimeBeginAt), "endTime": timeutil.FormatTime("Y-m-d", cert.TimeEndAt),
			})
		}
	}
	respondOK(c, pagedResponse(items, countResp.Count, page, size))
}

func handleCertOCSPAction(action string) gin.HandlerFunc {
	return func(c *gin.Context) {
		if denyDemoMode(c) {
			return
		}
		rpcClient, ok := getRPC(c)
		if !ok {
			return
		}
		ctx := adminRPCContext(c, rpcClient)
		var err error
		switch action {
		case "reset":
			var req struct {
				Ids []int64 `json:"ids"`
			}
			if bindErr := c.ShouldBindJSON(&req); bindErr != nil {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
				return
			}
			_, err = rpcClient.SSLCertRPC().ResetSSLCertsWithOCSPError(ctx, &pb.ResetSSLCertsWithOCSPErrorRequest{SslCertIds: req.Ids})
		case "ignore":
			var req struct {
				Ids []int64 `json:"ids"`
			}
			if bindErr := c.ShouldBindJSON(&req); bindErr != nil {
				respondError(c, http.StatusBadRequest, errorCodeBadRequest, "请求参数错误")
				return
			}
			_, err = rpcClient.SSLCertRPC().IgnoreSSLCertsWithOCSPError(ctx, &pb.IgnoreSSLCertsWithOCSPErrorRequest{SslCertIds: req.Ids})
		case "reset-all":
			_, err = rpcClient.SSLCertRPC().ResetAllSSLCertsWithOCSPError(ctx, &pb.ResetAllSSLCertsWithOCSPErrorRequest{})
		}
		if err != nil {
			respondRPCError(c, err)
			return
		}
		respondOK(c, gin.H{"ok": true})
	}
}

// 避免 strconv 未使用
var _ = strconv.FormatInt
