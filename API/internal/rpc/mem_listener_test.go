// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package rpc

import (
	"context"
	"testing"

	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"google.golang.org/grpc"
)

type testPingServer struct {
	pb.UnimplementedPingServiceServer
}

func (s *testPingServer) Ping(_ context.Context, _ *pb.PingRequest) (*pb.PingResponse, error) {
	return &pb.PingResponse{}, nil
}

func TestMemListenerAndLocalRPCClient(t *testing.T) {
	listener := NewMemListener()
	defer func() { _ = listener.Close() }()

	server := grpc.NewServer()
	pb.RegisterPingServiceServer(server, &testPingServer{})
	go func() {
		_ = server.Serve(listener)
	}()
	defer server.Stop()

	client, err := NewLocalRPCClient("test-node", "test-secret", listener.DialContext, false)
	if err != nil {
		t.Fatalf("NewLocalRPCClient failed: %v", err)
	}
	defer func() { _ = client.Close() }()

	resp, err := pb.NewPingServiceClient(client.pickConn()).Ping(context.Background(), &pb.PingRequest{})
	if err != nil {
		t.Fatalf("Ping RPC failed: %v", err)
	}
	if resp == nil {
		t.Fatal("expected non-nil PingResponse")
	}
}
