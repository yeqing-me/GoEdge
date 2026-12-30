// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package rpc

import (
	"context"
	"errors"
	"net"
	"sync"
)

type memAddr string

func (a memAddr) Network() string { return "mem" }
func (a memAddr) String() string  { return string(a) }

// MemListener is an in-process net.Listener backed by net.Pipe().
type MemListener struct {
	ch     chan net.Conn
	closed chan struct{}
	once   sync.Once
}

func NewMemListener() *MemListener {
	return &MemListener{
		ch:     make(chan net.Conn, 64),
		closed: make(chan struct{}),
	}
}

func (l *MemListener) Accept() (net.Conn, error) {
	select {
	case conn := <-l.ch:
		return conn, nil
	case <-l.closed:
		return nil, net.ErrClosed
	}
}

func (l *MemListener) Close() error {
	l.once.Do(func() {
		close(l.closed)
	})
	return nil
}

func (l *MemListener) Addr() net.Addr {
	return memAddr("in-process-grpc")
}

func (l *MemListener) DialContext(ctx context.Context, _ string) (net.Conn, error) {
	clientConn, serverConn := net.Pipe()
	select {
	case l.ch <- serverConn:
		return clientConn, nil
	case <-l.closed:
		_ = clientConn.Close()
		_ = serverConn.Close()
		return nil, errors.New("in-process grpc listener closed")
	case <-ctx.Done():
		_ = clientConn.Close()
		_ = serverConn.Close()
		return nil, ctx.Err()
	}
}
