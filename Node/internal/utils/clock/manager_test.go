package clock

import (
	"strings"
	"testing"
)

func TestUpdateChronyConfig(t *testing.T) {
	block1 := composeChronyConfigBlock("")
	if !strings.Contains(block1, "pool pool.ntp.org iburst") {
		t.Fatalf("unexpected default block: %q", block1)
	}

	config1 := updateChronyConfig([]byte("driftfile /var/lib/chrony/chrony.drift\n"), block1)
	if !strings.Contains(string(config1), chronyBlockBegin) {
		t.Fatalf("block should be appended: %q", config1)
	}

	block2 := composeChronyConfigBlock("time.example.com")
	config2 := updateChronyConfig(config1, block2)
	if strings.Contains(string(config2), "pool pool.ntp.org") {
		t.Fatalf("old block should be replaced: %q", config2)
	}
	if !strings.Contains(string(config2), "server time.example.com iburst") {
		t.Fatalf("new server should be present: %q", config2)
	}
	if strings.Count(string(config2), chronyBlockBegin) != 1 {
		t.Fatalf("block should be unique: %q", config2)
	}
	if string(updateChronyConfig(config2, block2)) != string(config2) {
		t.Fatal("config update should be idempotent")
	}
}
