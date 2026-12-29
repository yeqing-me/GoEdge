package installers

import "testing"

func TestParseInspectCPUInfo(t *testing.T) {
	model, cores := parseInspectCPUInfo(`processor	: 0
vendor_id	: GenuineIntel
cpu family	: 6
model		: 62
model name	: Intel(R) Xeon(R) CPU E5-2697 v2 @ 2.70GHz
processor	: 1
model name	: Intel(R) Xeon(R) CPU E5-2697 v2 @ 2.70GHz
`)
	if model != "Intel(R) Xeon(R) CPU E5-2697 v2 @ 2.70GHz" {
		t.Fatalf("unexpected model: %q", model)
	}
	if cores != 2 {
		t.Fatalf("unexpected cores: %d", cores)
	}
}

func TestParseInspectMemInfo(t *testing.T) {
	memory, swap := parseInspectMemInfo(`MemTotal:        1048576 kB
MemFree:          512000 kB
SwapTotal:       1048576 kB
SwapFree:        1048576 kB
`)
	if memory != 1024*1024*1024 {
		t.Fatalf("unexpected memory: %d", memory)
	}
	if swap != 1024*1024*1024 {
		t.Fatalf("unexpected swap: %d", swap)
	}
}

func TestParseInspectOSInfo(t *testing.T) {
	name, version, codename, isDebian := parseInspectOSInfo(`PRETTY_NAME="Debian GNU/Linux 13 (trixie)"
NAME="Debian GNU/Linux"
VERSION_ID="13"
VERSION="13 (trixie)"
VERSION_CODENAME=trixie
ID=debian
`, "13.6\n")
	if !isDebian || name != "Debian" || version != "13.6" || codename != "trixie" {
		t.Fatalf("unexpected debian os info: %q %q %q %v", name, version, codename, isDebian)
	}

	name, version, codename, isDebian = parseInspectOSInfo(`NAME="Ubuntu"
VERSION_ID="24.04"
VERSION="24.04.1 LTS (Noble Numbat)"
VERSION_CODENAME=noble
ID=ubuntu
ID_LIKE=debian
`, "13.6")
	if isDebian || name != "Ubuntu" || version != "24.04" || codename != "noble" {
		t.Fatalf("unexpected ubuntu os info: %q %q %q %v", name, version, codename, isDebian)
	}
}

func TestParseInspectDisks(t *testing.T) {
	lsblkOutput := `NAME="sda" TYPE="disk" SIZE="42949672960" MOUNTPOINT="" FSTYPE="" PKNAME=""
NAME="sda1" TYPE="part" SIZE="42948624384" MOUNTPOINT="/" FSTYPE="ext4" PKNAME="sda"
NAME="sdb" TYPE="disk" SIZE="107374182400" MOUNTPOINT="" FSTYPE="" PKNAME=""
NAME="sdb1" TYPE="part" SIZE="107373182976" MOUNTPOINT="/opt" FSTYPE="ext4" PKNAME="sdb"
NAME="sdc" TYPE="disk" SIZE="42949672960" MOUNTPOINT="" FSTYPE="" PKNAME=""
NAME="sdd" TYPE="disk" SIZE="42949672960" MOUNTPOINT="/mnt/my\x20disk" FSTYPE="ext4" PKNAME=""
NAME="sde" TYPE="disk" SIZE="42949672960" MOUNTPOINT="[SWAP]" FSTYPE="swap" PKNAME=""
`
	dfOutput := `Filesystem     1024-blocks      Used  Available Capacity Mounted on
/dev/sda1         41943040   1048576   40894464       3% /
/dev/sdb1        104857600   1048576  101873664       1% /opt
/dev/sdd          41943040   1048576   40894464       3% /mnt/my disk
`
	disks := parseInspectDisks(lsblkOutput, dfOutput)
	if len(disks) != 4 {
		t.Fatalf("unexpected disk count: %d", len(disks))
	}
	if disks[0].MountPoint != "/" || disks[0].Total != 40*1024*1024*1024 || disks[0].Available != 39*1024*1024*1024 {
		t.Fatalf("unexpected root disk: %+v", disks[0])
	}
	if disks[1].MountPoint != "/opt" || disks[1].Total != 100*1024*1024*1024 {
		t.Fatalf("unexpected opt disk: %+v", disks[1])
	}
	if disks[2].Mounted || disks[2].Total != 40*1024*1024*1024 {
		t.Fatalf("unexpected unmounted disk: %+v", disks[2])
	}
	if disks[3].MountPoint != "/mnt/my disk" || !disks[3].Mounted {
		t.Fatalf("unexpected mounted disk: %+v", disks[3])
	}
}

func TestParseInspectDFFallback(t *testing.T) {
	disks := parseInspectDisks("", `Filesystem 1024-blocks Used Available Capacity Mounted on
/dev/vda1 41943040 1048576 40894464 3% /
tmpfs 102400 0 102400 0% /run
`)
	if len(disks) != 1 {
		t.Fatalf("unexpected disk count: %d", len(disks))
	}
	if disks[0].MountPoint != "/" || !disks[0].Mounted {
		t.Fatalf("unexpected root disk: %+v", disks[0])
	}
}

func TestParseInspectNetworkSupport(t *testing.T) {
	ipv4, ipv6 := parseInspectNetworkSupport(`2: eth0    inet 10.0.0.2/24 brd 10.0.0.255 scope global eth0
2: eth0    inet6 2001:db8::2/64 scope global
`, "")
	if !ipv4 || !ipv6 {
		t.Fatalf("unexpected support: %v %v", ipv4, ipv6)
	}

	ipv4, ipv6 = parseInspectNetworkSupport("", "10.0.0.2 ")
	if !ipv4 || ipv6 {
		t.Fatalf("unexpected support: %v %v", ipv4, ipv6)
	}
}

func TestParseInspectTimeAndSync(t *testing.T) {
	timeText, timezone, epoch, ok := parseInspectNodeTime("2026-12-30 02:17 +0800 1798587420\n")
	if !ok || timeText != "2026-12-30 02:17" || timezone != "+08" || epoch != 1798587420 {
		t.Fatalf("unexpected time info: %q %q %d %v", timeText, timezone, epoch, ok)
	}

	_, timezone, _, _ = parseInspectNodeTime("2026-12-30 02:17 +0530 1798587420")
	if timezone != "+05:30" {
		t.Fatalf("unexpected timezone: %q", timezone)
	}

	synced, known := parseInspectTimeSync("yes\n")
	if !synced || !known {
		t.Fatalf("unexpected sync state: %v %v", synced, known)
	}

	synced, known = parseInspectTimeSync("NTPSynchronized=no\n")
	if synced || !known {
		t.Fatalf("unexpected sync state: %v %v", synced, known)
	}

	_, known = parseInspectTimeSync("")
	if known {
		t.Fatal("sync state should be unknown")
	}
}

func TestParseInspectPingOutput(t *testing.T) {
	ms, ok := parseInspectPingOutput(`PING 10.0.0.1 (10.0.0.1) 56(84) bytes of data.
64 bytes from 10.0.0.1: icmp_seq=1 ttl=64 time=0.123 ms
64 bytes from 10.0.0.1: icmp_seq=2 ttl=64 time=0.456 ms
rtt min/avg/max/mdev = 0.123/0.456/0.789/0.000 ms
`)
	if !ok || ms != 1 {
		t.Fatalf("unexpected latency: %d %v", ms, ok)
	}

	ms, ok = parseInspectPingOutput(`64 bytes from 10.0.0.1: icmp_seq=1 ttl=64 time=100.2 ms
64 bytes from 10.0.0.1: icmp_seq=2 ttl=64 time=99.8 ms
`)
	if !ok || ms != 100 {
		t.Fatalf("unexpected latency: %d %v", ms, ok)
	}
}
