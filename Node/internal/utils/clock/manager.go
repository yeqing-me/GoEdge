// Copyright 2022 GoEdge goedge.cdn@gmail.com. All rights reserved. Official site: https://goedge.cloud .

package clock

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/TeaOSLab/EdgeCommon/pkg/nodeconfigs"
	teaconst "github.com/TeaOSLab/EdgeNode/internal/const"
	"github.com/TeaOSLab/EdgeNode/internal/events"
	"github.com/TeaOSLab/EdgeNode/internal/remotelogs"
	executils "github.com/TeaOSLab/EdgeNode/internal/utils/exec"
	"github.com/TeaOSLab/EdgeNode/internal/utils/goman"
	"github.com/iwind/TeaGo/logs"
)

const (
	chronyBlockBegin = "# BEGIN GOEDGE CLOCK"
	chronyBlockEnd   = "# END GOEDGE CLOCK"
)

var sharedClockManager = NewClockManager()

func init() {
	if !teaconst.IsMain {
		return
	}

	events.On(events.EventLoaded, func() {
		goman.New(func() {
			err := sharedClockManager.Setup()
			if err != nil {
				logs.Println("[CLOCK] setup chrony failed: " + err.Error())
			}
		})
	})
	events.On(events.EventReload, func() {
		goman.New(func() {
			err := sharedClockManager.Setup()
			if err != nil {
				logs.Println("[CLOCK] setup chrony failed: " + err.Error())
			}
		})
	})
}

type ClockManager struct {
	locker sync.Mutex
}

func NewClockManager() *ClockManager {
	return &ClockManager{}
}

// Setup 自动安装并配置chrony
func (this *ClockManager) Setup() error {
	if runtime.GOOS != "linux" {
		return nil
	}
	if os.Getgid() != 0 { // root user only
		return nil
	}

	this.locker.Lock()
	defer this.locker.Unlock()

	nodeConfig, err := nodeconfigs.SharedNodeConfig()
	if err != nil {
		return err
	}
	if nodeConfig == nil {
		return nil
	}

	var config = nodeConfig.Clock
	if config == nil || !config.AutoSync {
		return nil
	}

	var timeZone = strings.TrimSpace(nodeConfig.TimeZone)
	if len(timeZone) == 0 {
		timeZone = "Asia/Shanghai"
	}
	err = setSystemTimeZone(timeZone)
	if err != nil {
		logs.Println("[CLOCK] set system time zone failed: " + err.Error())
	}

	if len(chronyExePath()) == 0 {
		err = installChrony()
		if err != nil {
			return err
		}
		if len(chronyExePath()) == 0 {
			return errors.New("chrony is not installed")
		}
	}

	var configChanged bool
	configChanged, err = configureChrony(config.Server)
	if err != nil {
		return err
	}

	return enableChronyService(configChanged)
}

func chronyExePath() string {
	path, _ := executils.LookPath("chronyd")
	if len(path) > 0 {
		return path
	}
	for _, possiblePath := range []string{
		"/usr/sbin/chronyd",
		"/sbin/chronyd",
		"/usr/bin/chronyd",
	} {
		_, err := os.Stat(possiblePath)
		if err == nil {
			return possiblePath
		}
	}
	return ""
}

func installChrony() error {
	type packageManager struct {
		exe  string
		args []string
		env  []string
	}

	env := append(os.Environ(), "DEBIAN_FRONTEND=noninteractive")
	var managers = []*packageManager{}

	if exe, err := executils.LookPath("dnf"); err == nil {
		managers = append(managers, &packageManager{exe: exe, args: []string{"-y", "install", "chrony"}})
	}
	if exe, err := executils.LookPath("apt-get"); err == nil {
		managers = append(managers, &packageManager{exe: exe, args: []string{"install", "-y", "chrony"}, env: env})
	}
	if exe, err := executils.LookPath("apt"); err == nil {
		managers = append(managers, &packageManager{exe: exe, args: []string{"install", "-y", "chrony"}, env: env})
	}
	if exe, err := executils.LookPath("yum"); err == nil {
		managers = append(managers, &packageManager{exe: exe, args: []string{"-y", "install", "chrony"}})
	}

	if len(managers) == 0 {
		return errors.New("can not find package manager to install chrony")
	}

	var lastErr error
	for _, manager := range managers {
		var cmd = executils.NewCmd(manager.exe, manager.args...).
			WithTimeout(10 * time.Minute).
			WithStderr()
		if len(manager.env) > 0 {
			cmd.WithEnv(manager.env)
		}
		err := cmd.Run()
		if err == nil {
			remotelogs.Println("CLOCK", "installed chrony with command '"+cmd.String()+"' successfully")
			return nil
		}
		lastErr = fmt.Errorf("%w: %s", err, cmd.Stderr())
	}

	return fmt.Errorf("install chrony failed: %w", lastErr)
}

func findChronyConfigPath() string {
	for _, path := range []string{"/etc/chrony/chrony.conf", "/etc/chrony.conf"} {
		_, err := os.Stat(path)
		if err == nil {
			return path
		}
	}
	if stat, err := os.Stat("/etc/chrony"); err == nil && stat.IsDir() {
		return "/etc/chrony/chrony.conf"
	}
	return "/etc/chrony.conf"
}

func configureChrony(server string) (changed bool, err error) {
	var path = findChronyConfigPath()
	var oldData []byte
	oldData, err = os.ReadFile(path)
	if err != nil && !os.IsNotExist(err) {
		return false, err
	}

	var newData = updateChronyConfig(oldData, composeChronyConfigBlock(server))
	if bytes.Equal(oldData, newData) {
		return false, nil
	}

	err = os.MkdirAll(filepath.Dir(path), 0755)
	if err != nil {
		return false, err
	}
	var mode os.FileMode = 0644
	if stat, err := os.Stat(path); err == nil {
		mode = stat.Mode().Perm()
	}
	err = os.WriteFile(path, newData, mode)
	if err != nil {
		return false, err
	}
	remotelogs.Println("CLOCK", "updated chrony config '"+path+"'")
	return true, nil
}

func composeChronyConfigBlock(server string) string {
	var lines = []string{chronyBlockBegin}
	var servers = strings.Fields(server)
	if len(servers) == 0 {
		lines = append(lines, "pool pool.ntp.org iburst")
	} else {
		for _, serverItem := range servers {
			lines = append(lines, "server "+serverItem+" iburst")
		}
	}
	lines = append(lines, chronyBlockEnd)
	return strings.Join(lines, "\n") + "\n"
}

func updateChronyConfig(data []byte, block string) []byte {
	var content = string(data)
	var begin = strings.Index(content, chronyBlockBegin)
	var end = strings.Index(content, chronyBlockEnd)
	if begin >= 0 && end > begin {
		end += len(chronyBlockEnd)
		if end < len(content) && content[end] == '\n' {
			end++
		}
		content = content[:begin] + block + content[end:]
	} else {
		if len(content) > 0 && !strings.HasSuffix(content, "\n") {
			content += "\n"
		}
		content += block
	}
	return []byte(content)
}

func findChronyServiceName() string {
	for _, serviceName := range []string{"chrony", "chronyd"} {
		for _, dir := range []string{"/etc/systemd/system", "/usr/lib/systemd/system", "/lib/systemd/system"} {
			_, err := os.Stat(filepath.Join(dir, serviceName+".service"))
			if err == nil {
				return serviceName
			}
		}
	}
	return ""
}

func enableChronyService(configChanged bool) error {
	var serviceName = findChronyServiceName()
	if len(serviceName) == 0 {
		return errors.New("chrony systemd service not found")
	}

	systemctl, err := executils.LookPath("systemctl")
	if err != nil {
		return errors.New("can not find 'systemctl' on the system")
	}

	var cmd = executils.NewTimeoutCmd(10*time.Second, systemctl, "enable", serviceName)
	cmd.WithStderr()
	err = cmd.Run()
	if err != nil {
		return fmt.Errorf("enable chrony service '%s' failed: %w: %s", serviceName, err, cmd.Stderr())
	}

	var action = ""
	if configChanged {
		action = "restart"
	} else {
		var activeCmd = executils.NewTimeoutCmd(5*time.Second, systemctl, "is-active", "--quiet", serviceName)
		if activeCmd.Run() != nil {
			action = "start"
		}
	}

	if len(action) > 0 {
		cmd = executils.NewTimeoutCmd(30*time.Second, systemctl, action, serviceName)
		cmd.WithStderr()
		err = cmd.Run()
		if err != nil {
			return fmt.Errorf("%s chrony service '%s' failed: %w: %s", action, serviceName, err, cmd.Stderr())
		}
		remotelogs.Println("CLOCK", action+" chrony service '"+serviceName+"' successfully")
	}

	return nil
}

func setSystemTimeZone(timeZone string) error {
	timeZone = strings.TrimSpace(timeZone)
	if len(timeZone) == 0 {
		return nil
	}
	if strings.Contains(timeZone, "..") || strings.HasPrefix(timeZone, "/") {
		return errors.New("invalid time zone '" + timeZone + "'")
	}

	var zoneFile = filepath.Join("/usr/share/zoneinfo", timeZone)
	if _, err := os.Stat(zoneFile); err != nil {
		return fmt.Errorf("time zone file '%s' not found: %w", zoneFile, err)
	}

	var changed = false
	const localTimeFile = "/etc/localtime"
	var zoneFilePath, err = filepath.EvalSymlinks(zoneFile)
	if err != nil {
		zoneFilePath = zoneFile
	}
	var localTimePath, errLocal = filepath.EvalSymlinks(localTimeFile)
	if errLocal != nil || localTimePath != zoneFilePath {
		var tmpFile = localTimeFile + ".goedge.tmp"
		_ = os.Remove(tmpFile)
		err = os.Symlink(zoneFile, tmpFile)
		if err != nil {
			return err
		}
		err = os.Rename(tmpFile, localTimeFile)
		if err != nil {
			_ = os.Remove(tmpFile)
			return err
		}
		changed = true
	}

	const timeZoneFile = "/etc/timezone"
	oldData, _ := os.ReadFile(timeZoneFile)
	if strings.TrimSpace(string(oldData)) != timeZone {
		err = os.WriteFile(timeZoneFile, []byte(timeZone+"\n"), 0644)
		if err != nil {
			return err
		}
		changed = true
	}

	if changed {
		remotelogs.Println("CLOCK", "[TIMEZONE]changed system time zone to '"+timeZone+"'")
	}

	return nil
}
