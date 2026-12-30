// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"context"
	"encoding/json"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs"
	"github.com/gin-gonic/gin"
)

func handleServerDomainsStatus(c *gin.Context) {
	serverId, ok := parseInt64Param(c, "serverId")
	if !ok {
		return
	}
	rpcClient, ok := getRPC(c)
	if !ok {
		return
	}
	ctx := adminRPCContext(c, rpcClient)
	serverResp, err := rpcClient.ServerRPC().FindEnabledServer(ctx, &pb.FindEnabledServerRequest{ServerId: serverId})
	if err != nil {
		respondRPCError(c, err)
		return
	}
	if serverResp.Server == nil {
		respondError(c, http.StatusNotFound, errorCodeNotFound, "找不到该网站服务")
		return
	}

	var serverNames = []*serverconfigs.ServerNameConfig{}
	if len(serverResp.Server.ServerNamesJSON) > 0 {
		_ = json.Unmarshal(serverResp.Server.ServerNamesJSON, &serverNames)
	}
	domains := []string{}
	for _, sn := range serverNames {
		if len(sn.Name) > 0 {
			domains = append(domains, sn.Name)
		}
		domains = append(domains, sn.SubNames...)
	}

	cname := ""
	if dnsResp, e := rpcClient.ServerRPC().FindEnabledServerDNS(ctx, &pb.FindEnabledServerDNSRequest{ServerId: serverId}); e == nil && dnsResp != nil && dnsResp.Domain != nil && len(dnsResp.DnsName) > 0 {
		cname = dnsResp.DnsName + "." + dnsResp.Domain.Name
	}

	items := make([]gin.H, len(domains))
	var wg sync.WaitGroup
	for index, domain := range domains {
		wg.Add(1)
		go func(index int, domain string) {
			defer wg.Done()
			status := "error"
			if cname == "" || strings.Contains(domain, "*") {
				status = "pending"
			} else {
				lookupCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
				target, lookupErr := net.DefaultResolver.LookupCNAME(lookupCtx, domain)
				cancel()
				if lookupErr == nil {
					target = strings.TrimSuffix(strings.ToLower(target), ".")
					expected := strings.ToLower(cname)
					if target == expected && target != strings.ToLower(domain) {
						status = "ok"
					}
				}
			}
			items[index] = gin.H{"name": domain, "status": status}
		}(index, domain)
	}
	wg.Wait()
	respondOK(c, gin.H{"cname": cname, "items": items})
}
