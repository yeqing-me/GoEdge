package cluster

import (
	"testing"

	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
)

func TestBuildInspectNodeInfo(t *testing.T) {
	info := buildInspectNodeInfo(&pb.InspectNodeResponse{
		CpuModel:    "Intel(R) Xeon(R) Platinum 8255C CPU @ 2.50GHz",
		CpuCores:    4,
		MemoryTotal: 1024 * 1024 * 1024,
		SwapTotal:   1024 * 1024 * 1024,
		Disks: []*pb.InspectNodeDisk{
			{
				Total:      40 * 1024 * 1024 * 1024,
				Available:  39 * 1024 * 1024 * 1024,
				MountPoint: "/",
				Mounted:    true,
			},
			{
				Total:     40 * 1024 * 1024 * 1024,
				Available: 39 * 1024 * 1024 * 1024,
				Mounted:   false,
			},
		},
		OsName:               "Debian",
		OsVersion:            "13.6",
		OsCodename:           "trixie",
		KernelVersion:        "6.12.107+deb13-cloud-amd64",
		IsDebian:             true,
		LatencyMs:            100,
		SupportIPv4:          true,
		SupportIPv6:          true,
		Time:                 "2026-12-30 02:17",
		Timezone:             "+08",
		TimeOffsetSeconds:    -192,
		TcpCongestionControl: "cubic",
	})
	if info["cpu"] != "Intel(R) Xeon(R) Platinum 8255C CPU @ 2.50GHz * 4" {
		t.Fatalf("unexpected cpu: %v", info["cpu"])
	}
	if info["memory"] != "1GB(1GB swap)" {
		t.Fatalf("unexpected memory: %v", info["memory"])
	}
	if info["disks"] != "40G(可用39G)+40G(可用39G 未挂载)" {
		t.Fatalf("unexpected disks: %v", info["disks"])
	}
	if info["os"] != "Debian 13.6(trixie) (6.12.107+deb13-cloud-amd64)" {
		t.Fatalf("unexpected os: %v", info["os"])
	}
	if info["network"] != "100ms IPV4: 支持 IPV6: 支持" {
		t.Fatalf("unexpected network: %v", info["network"])
	}
	if info["tcpCongestion"] != "cubic" {
		t.Fatalf("unexpected tcp congestion: %v", info["tcpCongestion"])
	}
	if info["time"] != "2026-12-30 02:17 +08" {
		t.Fatalf("unexpected time: %v", info["time"])
	}
	if info["timeStatus"] != "偏差 -3m12s" || info["timeStatusRed"] != true {
		t.Fatalf("unexpected time status: %v %v", info["timeStatus"], info["timeStatusRed"])
	}

	info = buildInspectNodeInfo(&pb.InspectNodeResponse{
		MemoryTotal: 1024 * 1024 * 1024,
	})
	if info["memory"] != "1GB" {
		t.Fatalf("unexpected memory without swap: %v", info["memory"])
	}
}
