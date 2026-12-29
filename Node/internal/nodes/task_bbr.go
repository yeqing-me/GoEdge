//go:build linux

package nodes

import (
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/TeaOSLab/EdgeCommon/pkg/nodeconfigs"
	teaconst "github.com/TeaOSLab/EdgeNode/internal/const"
	"github.com/TeaOSLab/EdgeNode/internal/events"
	"github.com/TeaOSLab/EdgeNode/internal/remotelogs"
	executils "github.com/TeaOSLab/EdgeNode/internal/utils/exec"
	"github.com/TeaOSLab/EdgeNode/internal/utils/goman"
	"github.com/iwind/TeaGo/logs"
)

func init() {
	if !teaconst.IsMain {
		return
	}

	events.On(events.EventReload, func() {
		if os.Getgid() != 0 { // root user only
			return
		}

		nodeConfig, err := nodeconfigs.SharedNodeConfig()
		if err != nil {
			return
		}
		if nodeConfig == nil || !nodeConfig.AutoEnableBBR {
			return
		}

		goman.New(func() {
			err := enableBBRAndFQ()
			if err != nil {
				// 不需要传到API节点
				logs.Println("[BBR] enable BBR and FQ failed: " + err.Error())
			}
		})
	})
}

// enableBBRAndFQ 启用BBR并将默认队列设置为FQ
func enableBBRAndFQ() error {
	const qdiscFile = "/proc/sys/net/core/default_qdisc"
	const congestionFile = "/proc/sys/net/ipv4/tcp_congestion_control"
	const availableFile = "/proc/sys/net/ipv4/tcp_available_congestion_control"

	qdiscData, err := os.ReadFile(qdiscFile)
	if err != nil {
		return err
	}
	qdisc := strings.TrimSpace(string(qdiscData))

	congestionData, err := os.ReadFile(congestionFile)
	if err != nil {
		return err
	}
	congestion := strings.TrimSpace(string(congestionData))

	if qdisc == "fq" && congestion == "bbr" {
		return nil
	}

	if qdisc != "fq" {
		loadKernelModule("sch_fq")
		err = os.WriteFile(qdiscFile, []byte("fq"), 0666)
		if err != nil {
			return fmt.Errorf("set net.core.default_qdisc=fq failed: %w", err)
		}
		remotelogs.Println("BBR", "changed kernel parameter 'net.core.default_qdisc' from '"+qdisc+"' to 'fq'")
	}

	if congestion != "bbr" {
		availableData, _ := os.ReadFile(availableFile)
		var hasBBR = false
		for _, item := range strings.Fields(string(availableData)) {
			if item == "bbr" {
				hasBBR = true
				break
			}
		}
		if !hasBBR {
			loadKernelModule("tcp_bbr")
		}

		err = os.WriteFile(congestionFile, []byte("bbr"), 0666)
		if err != nil {
			return fmt.Errorf("set net.ipv4.tcp_congestion_control=bbr failed: %w", err)
		}
		remotelogs.Println("BBR", "changed kernel parameter 'net.ipv4.tcp_congestion_control' from '"+congestion+"' to 'bbr'")
	}

	return nil
}

func loadKernelModule(moduleName string) {
	modprobeExe, err := executils.LookPath("modprobe")
	if err != nil {
		return
	}
	var cmd = executils.NewTimeoutCmd(10*time.Second, modprobeExe, moduleName)
	cmd.WithStderr()
	_ = cmd.Run()
}
