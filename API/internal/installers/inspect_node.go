package installers

import (
	"errors"
	"fmt"
	"math"
	"net"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/TeaOSLab/EdgeAPI/internal/db/models"
	"github.com/TeaOSLab/EdgeCommon/pkg/nodeconfigs"
)

type NodeInspectInfo struct {
	CpuModel             string
	CpuCores             int32
	MemoryTotal          uint64
	SwapTotal            uint64
	Disks                []*NodeInspectDisk
	OsName               string
	OsVersion            string
	OsCodename           string
	KernelVersion        string
	IsDebian             bool
	LatencyMs            int32
	SupportIPv4          bool
	SupportIPv6          bool
	Time                 string
	Timezone             string
	TimeOffsetSeconds    int64
	TimeSynced           bool
	TimeSyncKnown        bool
	TcpCongestionControl string
}

type NodeInspectDisk struct {
	Total      uint64
	Available  uint64
	MountPoint string
	Mounted    bool
}

// InspectNode 检查节点信息
func (this *NodeQueue) InspectNode(nodeId int64) (*NodeInspectInfo, error) {
	node, err := models.SharedNodeDAO.FindEnabledNode(nil, nodeId)
	if err != nil {
		return nil, err
	}
	if node == nil {
		return nil, errors.New("找不到要检查的节点")
	}

	installer, err := this.loginNodeForInspect(node)
	if err != nil {
		return nil, err
	}
	defer func() {
		_ = installer.Close()
	}()

	return inspectNodeWithClient(installer.client)
}

func (this *NodeQueue) loginNodeForInspect(node *models.Node) (*NodeInstaller, error) {
	var nodeId = int64(node.Id)

	login, err := models.SharedNodeLoginDAO.FindEnabledNodeLoginWithNodeId(nil, nodeconfigs.NodeRoleNode, nodeId)
	if err != nil {
		return nil, err
	}
	var loginParams = &models.NodeLoginSSHParams{}
	if login != nil {
		sshLoginParams, err := login.DecodeSSHParams()
		if err != nil {
			return nil, err
		}
		if sshLoginParams != nil {
			loginParams = sshLoginParams
		}
	}

	if len(loginParams.Host) == 0 {
		ip, _, err := models.SharedNodeIPAddressDAO.FindFirstNodeAccessIPAddress(nil, nodeId, false, nodeconfigs.NodeRoleNode)
		if err != nil {
			return nil, err
		}
		if len(ip) > 0 {
			loginParams.Host = ip
		} else {
			return nil, errors.New("节点未设置SSH主机地址")
		}
	}

	if loginParams.Port <= 0 {
		sshParams, err := models.SharedNodeClusterDAO.FindClusterSSHParams(nil, int64(node.ClusterId))
		if err != nil {
			return nil, err
		}
		if sshParams != nil && sshParams.Port > 0 {
			loginParams.Port = sshParams.Port
		} else {
			return nil, errors.New("节点未设置SSH主机端口")
		}
	}

	if loginParams.GrantId == 0 {
		grantId, err := models.SharedNodeClusterDAO.FindClusterGrantId(nil, int64(node.ClusterId))
		if err != nil {
			return nil, err
		}
		if grantId == 0 {
			return nil, errors.New("节点未设置SSH登录认证")
		}
		loginParams.GrantId = grantId
	}

	grant, err := models.SharedNodeGrantDAO.FindEnabledNodeGrant(nil, loginParams.GrantId)
	if err != nil {
		return nil, err
	}
	if grant == nil {
		return nil, errors.New("找不到节点SSH登录认证")
	}

	var installer = &NodeInstaller{}
	err = installer.Login(&Credentials{
		Host:       loginParams.Host,
		Port:       loginParams.Port,
		Username:   grant.Username,
		Password:   grant.Password,
		PrivateKey: grant.PrivateKey,
		Passphrase: grant.Passphrase,
		Method:     grant.Method,
		Sudo:       grant.Su == 1,
	})
	if err != nil {
		return nil, fmt.Errorf("SSH登录失败：%w", err)
	}

	return installer, nil
}

func inspectNodeWithClient(client *SSHClient) (*NodeInspectInfo, error) {
	var info = &NodeInspectInfo{
		LatencyMs: -1,
	}

	// CPU
	var cpuInfo = execInspectCommand(client, "cat /proc/cpuinfo 2>/dev/null")
	info.CpuModel, info.CpuCores = parseInspectCPUInfo(cpuInfo)
	if info.CpuModel == "" {
		var lscpuInfo = execInspectCommand(client, "lscpu 2>/dev/null")
		if lscpuModel := parseInspectLscpuModel(lscpuInfo); lscpuModel != "" {
			info.CpuModel = lscpuModel
		}
	}
	if info.CpuCores == 0 {
		if n, err := strconv.Atoi(execInspectCommand(client, "nproc 2>/dev/null")); err == nil && n > 0 {
			info.CpuCores = int32(n)
		}
	}

	// 内存
	var memInfo = execInspectCommand(client, "cat /proc/meminfo 2>/dev/null")
	info.MemoryTotal, info.SwapTotal = parseInspectMemInfo(memInfo)

	// 系统
	var osRelease = execInspectCommand(client, "cat /etc/os-release 2>/dev/null")
	var debianVersion = execInspectCommand(client, "cat /etc/debian_version 2>/dev/null")
	var kernelVersion = execInspectCommand(client, "uname -r 2>/dev/null")
	info.OsName, info.OsVersion, info.OsCodename, info.IsDebian = parseInspectOSInfo(osRelease, debianVersion)
	info.KernelVersion = strings.TrimSpace(kernelVersion)

	// 硬盘
	var lsblkOutput = execInspectCommand(client, "lsblk -b -P -o NAME,TYPE,SIZE,MOUNTPOINT,FSTYPE,PKNAME 2>/dev/null")
	var dfOutput = execInspectCommand(client, "df -P -k 2>/dev/null")
	info.Disks = parseInspectDisks(lsblkOutput, dfOutput)

	// 网络
	var ipOutput = execInspectCommand(client, "ip -o addr show scope global 2>/dev/null")
	var hostnameOutput = ""
	if ipOutput == "" {
		hostnameOutput = execInspectCommand(client, "hostname -I 2>/dev/null")
	}
	info.SupportIPv4, info.SupportIPv6 = parseInspectNetworkSupport(ipOutput, hostnameOutput)
	var masterHost, masterPort = findMasterGRPCAddress()
	if len(masterHost) > 0 {
		info.LatencyMs = measureInspectLatency(client, masterHost, masterPort)
	}

	// 时间
	var masterBefore = time.Now().Unix()
	var timeOutput = execInspectCommand(client, "date '+%Y-%m-%d %H:%M %z %s' 2>/dev/null")
	var masterAfter = time.Now().Unix()
	if timeText, timezone, epoch, ok := parseInspectNodeTime(timeOutput); ok {
		info.Time = timeText
		info.Timezone = timezone
		var masterMid = float64(masterBefore+masterAfter) / 2
		info.TimeOffsetSeconds = epoch - int64(math.Round(masterMid))
	}
	var syncOutput = execInspectCommand(client, "timedatectl show -p NTPSynchronized --value 2>/dev/null")
	if strings.TrimSpace(syncOutput) == "" {
		syncOutput = execInspectCommand(client, "timedatectl show -p NTPSynchronized 2>/dev/null")
	}
	info.TimeSynced, info.TimeSyncKnown = parseInspectTimeSync(syncOutput)

	// TCP拥塞控制算法
	info.TcpCongestionControl = strings.TrimSpace(execInspectCommand(client, "cat /proc/sys/net/ipv4/tcp_congestion_control 2>/dev/null"))
	if info.TcpCongestionControl == "" {
		info.TcpCongestionControl = strings.TrimSpace(execInspectCommand(client, "sysctl -n net.ipv4.tcp_congestion_control 2>/dev/null"))
	}

	return info, nil
}

func execInspectCommand(client *SSHClient, cmd string) string {
	var command = `PATH="$PATH:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"; ` + cmd
	stdout, _, err := client.ExecAsUser(command)
	if err != nil && len(strings.TrimSpace(stdout)) == 0 {
		return ""
	}
	return strings.TrimSpace(stdout)
}

func quoteShellArg(s string) string {
	return "'" + strings.ReplaceAll(s, "'", `'"'"'`) + "'"
}

func parseInspectCPUInfo(output string) (model string, cores int32) {
	var fallbackModel = ""
	var genericModel = ""
	for _, line := range strings.Split(output, "\n") {
		line = strings.TrimSpace(line)
		index := strings.Index(line, ":")
		if index < 0 {
			continue
		}
		var key = strings.ToLower(strings.TrimSpace(line[:index]))
		var value = strings.TrimSpace(line[index+1:])
		if len(value) == 0 {
			continue
		}
		switch key {
		case "processor":
			cores++
		case "model name", "cpu model", "processor model":
			if len(model) == 0 {
				model = value
			}
		case "hardware":
			if len(fallbackModel) == 0 {
				fallbackModel = value
			}
		case "model":
			if len(genericModel) == 0 {
				genericModel = value
			}
		}
	}
	if len(model) == 0 {
		model = fallbackModel
	}
	if len(model) == 0 {
		model = genericModel
	}
	return
}

func parseInspectLscpuModel(output string) string {
	for _, line := range strings.Split(output, "\n") {
		index := strings.Index(line, ":")
		if index < 0 {
			continue
		}
		var key = strings.ToLower(strings.TrimSpace(line[:index]))
		if key == "model name" {
			return strings.TrimSpace(line[index+1:])
		}
	}
	return ""
}

func parseInspectMemInfo(output string) (memoryTotal uint64, swapTotal uint64) {
	for _, line := range strings.Split(output, "\n") {
		var fields = strings.Fields(line)
		if len(fields) < 2 {
			continue
		}
		switch fields[0] {
		case "MemTotal:":
			if kb, err := strconv.ParseUint(fields[1], 10, 64); err == nil {
				memoryTotal = kb * 1024
			}
		case "SwapTotal:":
			if kb, err := strconv.ParseUint(fields[1], 10, 64); err == nil {
				swapTotal = kb * 1024
			}
		}
	}
	return
}

func parseInspectOSInfo(osRelease string, debianVersion string) (name string, version string, codename string, isDebian bool) {
	var values = map[string]string{}
	for _, line := range strings.Split(osRelease, "\n") {
		line = strings.TrimSpace(line)
		if len(line) == 0 || strings.HasPrefix(line, "#") {
			continue
		}
		index := strings.Index(line, "=")
		if index <= 0 {
			continue
		}
		var key = strings.TrimSpace(line[:index])
		var value = strings.TrimSpace(line[index+1:])
		if len(value) >= 2 && (value[0] == '"' && value[len(value)-1] == '"' || value[0] == '\'' && value[len(value)-1] == '\'') {
			value = value[1 : len(value)-1]
		}
		values[key] = value
	}

	var id = strings.ToLower(strings.TrimSpace(values["ID"]))
	isDebian = id == "debian"
	if isDebian {
		name = "Debian"
	} else if len(id) > 0 {
		name = strings.ToUpper(id[:1]) + id[1:]
	} else if len(values["NAME"]) > 0 {
		name = values["NAME"]
	} else {
		name = "未知"
	}

	if isDebian {
		var dv = strings.TrimSpace(debianVersion)
		if len(dv) > 0 && !strings.Contains(dv, "/") {
			version = dv
		} else {
			version = values["VERSION_ID"]
		}
	} else {
		version = values["VERSION_ID"]
	}
	if len(version) == 0 {
		version = values["VERSION"]
	}

	codename = values["VERSION_CODENAME"]
	if len(codename) == 0 {
		codename = values["UBUNTU_CODENAME"]
	}
	if len(codename) == 0 && strings.Contains(values["VERSION"], "(") && strings.Contains(values["VERSION"], ")") {
		var start = strings.Index(values["VERSION"], "(") + 1
		var end = strings.Index(values["VERSION"], ")")
		if end > start {
			codename = strings.TrimSpace(values["VERSION"][start:end])
		}
	}
	return
}

func parseInspectDisks(lsblkOutput string, dfOutput string) []*NodeInspectDisk {
	var dfEntries, dfByMount = parseInspectDF(dfOutput)

	var devices = parseInspectLsblk(lsblkOutput)
	var disks = []*NodeInspectDisk{}

	if len(devices) > 0 {
		var parentNames = map[string]bool{}
		for _, device := range devices {
			if len(device.pkName) > 0 {
				parentNames[device.pkName] = true
			}
		}

		for _, device := range devices {
			if !isInspectBlockDeviceType(device.typeName) {
				continue
			}
			if parentNames[device.name] {
				continue
			}
			if device.fsType == "swap" || device.mountPoint == "[SWAP]" {
				continue
			}

			var disk = &NodeInspectDisk{}
			if strings.HasPrefix(device.mountPoint, "/") {
				disk.MountPoint = device.mountPoint
				disk.Mounted = true
				if df, ok := dfByMount[device.mountPoint]; ok && df.total > 0 {
					disk.Total = df.total
					disk.Available = df.available
				} else {
					disk.Total = device.size
					disk.Available = device.size
				}
			} else {
				disk.Total = device.size
				disk.Available = device.size
			}
			if disk.Total == 0 {
				continue
			}
			disks = append(disks, disk)
		}
	}

	// 无法通过lsblk获取时使用df结果
	if len(disks) == 0 && len(dfEntries) > 0 {
		for _, entry := range dfEntries {
			if entry.mountPoint != "/" && !strings.HasPrefix(entry.source, "/dev/") {
				continue
			}
			disks = append(disks, &NodeInspectDisk{
				Total:      entry.total,
				Available:  entry.available,
				MountPoint: entry.mountPoint,
				Mounted:    true,
			})
		}
	}

	// 根目录排在最前面
	var result = []*NodeInspectDisk{}
	var rootDisk *NodeInspectDisk
	var mountedSeen = map[string]bool{}
	for _, disk := range disks {
		if disk.Mounted {
			if mountedSeen[disk.MountPoint] {
				continue
			}
			mountedSeen[disk.MountPoint] = true
		}
		if disk.Mounted && disk.MountPoint == "/" && rootDisk == nil {
			rootDisk = disk
			continue
		}
		result = append(result, disk)
	}
	if rootDisk != nil {
		result = append([]*NodeInspectDisk{rootDisk}, result...)
	} else if dfRoot, ok := dfByMount["/"]; ok && dfRoot.total > 0 {
		result = append([]*NodeInspectDisk{{
			Total:      dfRoot.total,
			Available:  dfRoot.available,
			MountPoint: "/",
			Mounted:    true,
		}}, result...)
	}

	return result
}

type inspectDFEntry struct {
	source     string
	mountPoint string
	total      uint64
	available  uint64
}

func parseInspectDF(output string) (entries []*inspectDFEntry, byMount map[string]*inspectDFEntry) {
	byMount = map[string]*inspectDFEntry{}
	var lines = strings.Split(output, "\n")
	for i, line := range lines {
		if i == 0 || len(strings.TrimSpace(line)) == 0 {
			continue
		}
		var fields = strings.Fields(line)
		if len(fields) < 6 {
			continue
		}
		totalKB, err := strconv.ParseUint(fields[1], 10, 64)
		if err != nil {
			continue
		}
		availableKB, err := strconv.ParseUint(fields[3], 10, 64)
		if err != nil {
			continue
		}
		var entry = &inspectDFEntry{
			source:     fields[0],
			mountPoint: strings.Join(fields[5:], " "),
			total:      totalKB * 1024,
			available:  availableKB * 1024,
		}
		entries = append(entries, entry)
		byMount[entry.mountPoint] = entry
	}
	return
}

type inspectLsblkDevice struct {
	name       string
	typeName   string
	size       uint64
	mountPoint string
	fsType     string
	pkName     string
}

func parseInspectLsblk(output string) []*inspectLsblkDevice {
	var result = []*inspectLsblkDevice{}
	for _, line := range strings.Split(output, "\n") {
		line = strings.TrimSpace(line)
		if len(line) == 0 {
			continue
		}
		var values = parseLsblkLine(line)
		var name = values["NAME"]
		if len(name) == 0 {
			continue
		}
		size, _ := strconv.ParseUint(values["SIZE"], 10, 64)
		result = append(result, &inspectLsblkDevice{
			name:       name,
			typeName:   values["TYPE"],
			size:       size,
			mountPoint: values["MOUNTPOINT"],
			fsType:     values["FSTYPE"],
			pkName:     values["PKNAME"],
		})
	}
	return result
}

func parseLsblkLine(line string) map[string]string {
	var result = map[string]string{}
	var i = 0
	for i < len(line) {
		for i < len(line) && line[i] == ' ' {
			i++
		}
		var keyStart = i
		for i < len(line) && line[i] != '=' {
			i++
		}
		if i >= len(line) {
			break
		}
		var key = strings.TrimSpace(line[keyStart:i])
		i++
		if i >= len(line) || line[i] != '"' {
			var valueStart = i
			for i < len(line) && line[i] != ' ' {
				i++
			}
			result[key] = line[valueStart:i]
			continue
		}
		i++
		var buf = strings.Builder{}
		for i < len(line) {
			if line[i] == '\\' && i+1 < len(line) {
				if i+3 < len(line) && line[i+1] == 'x' {
					if b, err := strconv.ParseUint(line[i+2:i+4], 16, 8); err == nil {
						buf.WriteByte(byte(b))
						i += 4
						continue
					}
				}
				buf.WriteByte(line[i+1])
				i += 2
				continue
			}
			if line[i] == '"' {
				i++
				break
			}
			buf.WriteByte(line[i])
			i++
		}
		result[key] = buf.String()
	}
	return result
}

func isInspectBlockDeviceType(typeName string) bool {
	if len(typeName) == 0 {
		return false
	}
	switch typeName {
	case "loop", "rom", "ram", "fd", "zram", "sr", "cdrom":
		return false
	}
	if strings.HasPrefix(typeName, "loop") || strings.HasPrefix(typeName, "ram") || strings.HasPrefix(typeName, "zram") {
		return false
	}
	return true
}

func parseInspectNetworkSupport(ipOutput string, hostnameOutput string) (supportIPv4 bool, supportIPv6 bool) {
	if len(ipOutput) > 0 {
		for _, line := range strings.Split(ipOutput, "\n") {
			var fields = strings.Fields(line)
			for i, field := range fields {
				if i+1 >= len(fields) {
					break
				}
				if field == "inet" && strings.Contains(fields[i+1], ".") {
					supportIPv4 = true
				} else if field == "inet6" && strings.Contains(fields[i+1], ":") {
					supportIPv6 = true
				}
			}
		}
	}
	if !supportIPv4 && !supportIPv6 && len(hostnameOutput) > 0 {
		for _, field := range strings.Fields(hostnameOutput) {
			if strings.Contains(field, ".") {
				supportIPv4 = true
			}
			if strings.Contains(field, ":") {
				supportIPv6 = true
			}
		}
	}
	return
}

func findMasterGRPCAddress() (host string, port int) {
	apiNodes, err := models.SharedAPINodeDAO.FindAllEnabledAndOnAPINodes(nil)
	if err != nil || len(apiNodes) == 0 {
		return "", 0
	}

	var ordered = make([]*models.APINode, 0, len(apiNodes))
	for _, apiNode := range apiNodes {
		if apiNode.IsPrimary {
			ordered = append(ordered, apiNode)
		}
	}
	for _, apiNode := range apiNodes {
		if !apiNode.IsPrimary {
			ordered = append(ordered, apiNode)
		}
	}

	for _, apiNode := range ordered {
		addrs, err := apiNode.DecodeAccessAddrs()
		if err != nil {
			continue
		}
		for _, addr := range addrs {
			if addr == nil {
				continue
			}
			var h = strings.TrimSpace(addr.Host)
			if len(h) == 0 || strings.Contains(h, "$") || strings.Contains(h, "{") || strings.Contains(h, " ") {
				continue
			}
			if isLoopbackOrWildcardHost(h) {
				continue
			}
			var p = addr.MinPort
			if p <= 0 {
				p = addr.MaxPort
			}
			return h, p
		}
	}
	return "", 0
}

func isLoopbackOrWildcardHost(host string) bool {
	if host == "0.0.0.0" || host == "::" || strings.EqualFold(host, "localhost") {
		return true
	}
	if ip := net.ParseIP(host); ip != nil && ip.IsLoopback() {
		return true
	}
	return false
}

func measureInspectLatency(client *SSHClient, host string, port int) int32 {
	if port > 0 {
		if ms, ok := measureInspectTCPLatency(client, host, port); ok {
			return ms
		}
	}
	if ms, ok := measureInspectPingLatency(client, host); ok {
		return ms
	}
	return -1
}

func measureInspectTCPLatency(client *SSHClient, host string, port int) (int32, bool) {
	var script = `command -v bash >/dev/null 2>&1 || exit 1
command -v timeout >/dev/null 2>&1 || exit 1
t=$(date +%s%N 2>/dev/null) || exit 1
case "$t" in *N*) exit 1;; esac
if [ "${#t}" -lt 16 ]; then
  exit 1
fi
for i in 1 2 3; do
  s=$(date +%s%N 2>/dev/null) || exit 1
  if timeout 2 bash -c 'exec 3<>/dev/tcp/'"$1"'/'"$2" 2>/dev/null; then
    e=$(date +%s%N 2>/dev/null) || exit 1
    echo $(( (e - s) / 1000000 ))
  else
    exit 1
  fi
  sleep 0.05
done`
	var cmd = "sh -c " + quoteShellArg(script) + " -- " + quoteShellArg(host) + " " + strconv.Itoa(port)
	var output = execInspectCommand(client, cmd)
	if len(output) == 0 {
		return -1, false
	}
	var total float64
	var count = 0
	for _, line := range strings.Split(output, "\n") {
		line = strings.TrimSpace(line)
		if len(line) == 0 {
			continue
		}
		value, err := strconv.ParseFloat(line, 64)
		if err != nil {
			return -1, false
		}
		total += value
		count++
	}
	if count == 0 {
		return -1, false
	}
	return floatToInspectLatency(total / float64(count)), true
}

var inspectPingAvgRegexp = regexp.MustCompile(`(?i)(?:rtt|round-trip)\s+min/avg/max(?:/[a-z]+)?\s*=\s*[\d.]+/([\d.]+)/[\d.]+`)
var inspectPingTimeRegexp = regexp.MustCompile(`(?i)time=([\d.]+)\s*ms`)

func measureInspectPingLatency(client *SSHClient, host string) (int32, bool) {
	var command = "ping -c 3 -W 2 -w 5 " + quoteShellArg(host) + " 2>/dev/null"
	if strings.Contains(host, ":") {
		if ms, ok := parseInspectPingOutput(execInspectCommand(client, "ping6 -c 3 -W 2 -w 5 "+quoteShellArg(host)+" 2>/dev/null")); ok {
			return ms, true
		}
	}
	if ms, ok := parseInspectPingOutput(execInspectCommand(client, command)); ok {
		return ms, true
	}
	if strings.Contains(host, ":") {
		return parseInspectPingOutput(execInspectCommand(client, "ping6 -c 3 -W 2 -w 5 "+quoteShellArg(host)+" 2>/dev/null"))
	}
	return -1, false
}

func parseInspectPingOutput(output string) (int32, bool) {
	if len(output) == 0 {
		return -1, false
	}
	var matches = inspectPingAvgRegexp.FindStringSubmatch(output)
	if len(matches) == 2 {
		if value, err := strconv.ParseFloat(matches[1], 64); err == nil {
			return floatToInspectLatency(value), true
		}
	}
	var allMatches = inspectPingTimeRegexp.FindAllStringSubmatch(output, -1)
	if len(allMatches) > 0 {
		var total float64
		var count = 0
		for _, match := range allMatches {
			if len(match) < 2 {
				continue
			}
			if value, err := strconv.ParseFloat(match[1], 64); err == nil {
				total += value
				count++
			}
		}
		if count > 0 {
			return floatToInspectLatency(total / float64(count)), true
		}
	}
	return -1, false
}

func floatToInspectLatency(value float64) int32 {
	var ms = int32(math.Round(value))
	if value > 0 && ms == 0 {
		ms = 1
	}
	return ms
}

func parseInspectNodeTime(output string) (timeText string, timezone string, epoch int64, ok bool) {
	var fields = strings.Fields(output)
	if len(fields) < 4 {
		return "", "", 0, false
	}
	value, err := strconv.ParseInt(fields[3], 10, 64)
	if err != nil {
		return "", "", 0, false
	}
	return fields[0] + " " + fields[1], formatInspectTimezone(fields[2]), value, true
}

func formatInspectTimezone(tz string) string {
	if len(tz) == 5 && (tz[0] == '+' || tz[0] == '-') {
		if tz[3:5] == "00" {
			return tz[:3]
		}
		return tz[:3] + ":" + tz[3:5]
	}
	return tz
}

func parseInspectTimeSync(output string) (synced bool, known bool) {
	var value = strings.TrimSpace(output)
	if len(value) == 0 {
		return false, false
	}
	for _, line := range strings.Split(value, "\n") {
		line = strings.TrimSpace(line)
		if len(line) == 0 {
			continue
		}
		var lower = strings.ToLower(line)
		if strings.HasPrefix(lower, "ntpsynchronized=") {
			line = strings.TrimSpace(line[len("NTPSynchronized="):])
			lower = strings.ToLower(line)
		}
		if lower == "yes" || lower == "true" {
			return true, true
		}
		if lower == "no" || lower == "false" {
			return false, true
		}
	}
	return false, false
}
