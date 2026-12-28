package utils

import (
	"context"
	"net"
	"time"
)

// DigTraceIP 查询域名对应的 IP 列表
func DigTraceIP(domain string) ([]string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	return net.DefaultResolver.LookupHost(ctx, domain)
}
