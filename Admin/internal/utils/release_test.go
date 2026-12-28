package utils

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestFindLatestAdminRelease(t *testing.T) {
	var version = "0.0.2"
	var assetName = fmt.Sprintf("edge-admin-linux-amd64-v%s.zip", version)
	var downloadURL = "https://github.com/yeqing-me/GoEdge/releases/download/v" + version + "/" + assetName

	var server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if len(r.Header.Get("User-Agent")) == 0 {
			t.Error("missing User-Agent header")
		}
		var release = map[string]any{
			"tag_name":     "v" + version,
			"html_url":     "https://github.com/yeqing-me/GoEdge/releases/tag/v" + version,
			"body":         "release notes",
			"published_at": "2026-12-29T08:00:00Z",
			"assets": []map[string]any{
				{
					"name":                 "edge-api-linux-amd64-v" + version + ".zip",
					"browser_download_url": "https://github.com/yeqing-me/GoEdge/releases/download/v" + version + "/edge-api-linux-amd64-v" + version + ".zip",
				},
				{
					"name":                 assetName,
					"browser_download_url": downloadURL,
				},
			},
		}
		_ = json.NewEncoder(w).Encode(release)
	}))
	defer server.Close()

	result, err := findLatestAdminRelease(server.URL)
	if err != nil {
		t.Fatal(err)
	}
	if result.Version != version {
		t.Fatalf("unexpected version: %s", result.Version)
	}
	if result.DownloadURL != downloadURL {
		t.Fatalf("unexpected download url: %s", result.DownloadURL)
	}
	if result.Day != "2026-12-29" {
		t.Fatalf("unexpected day: %s", result.Day)
	}
	if result.Description != "release notes" {
		t.Fatalf("unexpected description: %s", result.Description)
	}
	if result.DocURL != "https://github.com/yeqing-me/GoEdge/releases/tag/v"+version {
		t.Fatalf("unexpected doc url: %s", result.DocURL)
	}
}
