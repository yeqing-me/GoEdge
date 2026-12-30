// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package rpc

import (
	"errors"
	"strings"
	"sync"

	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/dao"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

var sharedRPC *RPCClient = nil
var locker = &sync.Mutex{}

// SetSharedRPC 设置全局共享RPC客户端（由API节点启动时注入进程内客户端）
func SetSharedRPC(client *RPCClient) {
	locker.Lock()
	sharedRPC = client
	locker.Unlock()
	if client != nil {
		dao.SetRPC(client)
	}
}

func SharedRPC() (*RPCClient, error) {
	locker.Lock()
	defer locker.Unlock()

	if sharedRPC != nil {
		return sharedRPC, nil
	}

	return nil, errors.New("local RPC client is not initialized")
}

// IsConnError 是否为连接错误
func IsConnError(err error) bool {
	if err == nil {
		return false
	}

	statusErr, ok := status.FromError(err)
	if ok {
		var errorCode = statusErr.Code()
		return errorCode == codes.Unavailable || errorCode == codes.Canceled
	}

	if strings.Contains(err.Error(), "code = Canceled") {
		return true
	}

	return false
}

// IsUnimplementedError 检查是否为未实现错误
func IsUnimplementedError(err error) bool {
	if err == nil {
		return false
	}

	statusErr, ok := status.FromError(err)
	if ok {
		if statusErr.Code() == codes.Unimplemented {
			return true
		}
	}

	return false
}
