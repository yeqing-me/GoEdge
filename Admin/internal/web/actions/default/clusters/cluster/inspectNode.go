package cluster

import (
	"strconv"
	"strings"
	"time"

	"github.com/TeaOSLab/EdgeAdmin/internal/web/actions/actionutils"
	"github.com/TeaOSLab/EdgeCommon/pkg/rpc/pb"
	"github.com/iwind/TeaGo/maps"
)

// InspectNodeAction 检查节点信息
type InspectNodeAction struct {
	actionutils.ParentAction
}

func (this *InspectNodeAction) RunPost(params struct {
	NodeId int64
}) {
	if params.NodeId <= 0 {
		this.Fail("请选择要检查的节点")
		return
	}

	resp, err := this.RPC().NodeRPC().InspectNode(this.AdminContext(), &pb.InspectNodeRequest{NodeId: params.NodeId})
	if err != nil {
		this.Fail(formatInspectRPCError(err))
		return
	}

	this.Data["info"] = buildInspectNodeInfo(resp)
	this.Success()
}

func buildInspectNodeInfo(resp *pb.InspectNodeResponse) maps.Map {
	var cpu = strings.TrimSpace(resp.CpuModel)
	if len(cpu) == 0 {
		cpu = "-"
	}
	if resp.CpuCores > 0 {
		cpu += " * " + strconv.Itoa(int(resp.CpuCores))
	}

	var memory = formatInspectMemory(resp.MemoryTotal)
	if resp.SwapTotal > 0 {
		memory += "(" + formatInspectMemory(resp.SwapTotal) + " swap)"
	}

	var diskTexts = []string{}
	for index, disk := range resp.Disks {
		var text = formatInspectDiskSize(disk.Total) + "(可用" + formatInspectDiskSize(disk.Available)
		if index > 0 {
			if disk.Mounted && len(disk.MountPoint) > 0 {
				text += " " + disk.MountPoint
			} else {
				text += " 未挂载"
			}
		}
		text += ")"
		diskTexts = append(diskTexts, text)
	}
	var disks = strings.Join(diskTexts, "+")
	if len(disks) == 0 {
		disks = "-"
	}

	var osText = strings.TrimSpace(resp.OsName)
	if len(osText) == 0 {
		osText = "未知"
	}
	if version := strings.TrimSpace(resp.OsVersion); len(version) > 0 {
		osText += " " + version
	}
	if codename := strings.TrimSpace(resp.OsCodename); len(codename) > 0 {
		osText += "(" + codename + ")"
	}
	if kernel := strings.TrimSpace(resp.KernelVersion); len(kernel) > 0 {
		osText += " (" + kernel + ")"
	}

	var latency = "-"
	if resp.LatencyMs >= 0 {
		if resp.LatencyMs == 0 {
			latency = "<1ms"
		} else {
			latency = strconv.Itoa(int(resp.LatencyMs)) + "ms"
		}
	}
	var network = latency + " IPV4: " + formatInspectSupport(resp.SupportIPv4) + " IPV6: " + formatInspectSupport(resp.SupportIPv6)

	var timeText = strings.TrimSpace(resp.Time)
	if len(timeText) == 0 {
		timeText = "-"
	} else if timezone := strings.TrimSpace(resp.Timezone); len(timezone) > 0 {
		timeText += " " + timezone
	}
	var timeStatus = ""
	var timeStatusRed = false
	if resp.TimeOffsetSeconds > 1 || resp.TimeOffsetSeconds < -1 {
		timeStatus = "偏差 " + formatInspectTimeOffset(resp.TimeOffsetSeconds)
		timeStatusRed = true
	} else if resp.TimeSyncKnown && !resp.TimeSynced {
		timeStatus = "未同步"
	}

	var tcpCongestionControl = strings.TrimSpace(resp.TcpCongestionControl)
	if len(tcpCongestionControl) == 0 {
		tcpCongestionControl = "-"
	}

	return maps.Map{
		"cpu":           cpu,
		"memory":        memory,
		"disks":         disks,
		"os":            osText,
		"isDebian":      resp.IsDebian,
		"network":       network,
		"tcpCongestion": tcpCongestionControl,
		"time":          timeText,
		"timeStatus":    timeStatus,
		"timeStatusRed": timeStatusRed,
	}
}

func formatInspectSupport(supported bool) string {
	if supported {
		return "支持"
	}
	return "不支持"
}

func formatInspectMemory(bytes uint64) string {
	if bytes == 0 {
		return "0GB"
	}
	if bytes >= 1024*1024*1024 {
		return formatInspectNumber(float64(bytes)/1024/1024/1024) + "GB"
	}
	if bytes >= 1024*1024 {
		return formatInspectNumber(float64(bytes)/1024/1024) + "MB"
	}
	if bytes >= 1024 {
		return formatInspectNumber(float64(bytes)/1024) + "KB"
	}
	return strconv.FormatUint(bytes, 10) + "B"
}

func formatInspectDiskSize(bytes uint64) string {
	if bytes >= 1024*1024*1024*1024 {
		return formatInspectNumber(float64(bytes)/1024/1024/1024/1024) + "T"
	}
	if bytes >= 1024*1024*1024 {
		return formatInspectNumber(float64(bytes)/1024/1024/1024) + "G"
	}
	if bytes >= 1024*1024 {
		return formatInspectNumber(float64(bytes)/1024/1024) + "M"
	}
	if bytes >= 1024 {
		return formatInspectNumber(float64(bytes)/1024) + "K"
	}
	return strconv.FormatUint(bytes, 10) + "B"
}

func formatInspectNumber(value float64) string {
	var s = strconv.FormatFloat(value, 'f', 1, 64)
	s = strings.TrimSuffix(s, ".0")
	return s
}

func formatInspectTimeOffset(seconds int64) string {
	var sign = "+"
	if seconds < 0 {
		sign = "-"
		seconds = -seconds
	}
	return sign + (time.Duration(seconds) * time.Second).String()
}

func formatInspectRPCError(err error) string {
	if err == nil {
		return ""
	}
	var message = err.Error()
	const marker = "desc = "
	if index := strings.LastIndex(message, marker); index >= 0 {
		message = message[index+len(marker):]
	}
	return message
}
