// Copyright 2024 GoEdge CDN goedge.cdn@gmail.com. All rights reserved. Official site: https://goedge.cloud .

package utils

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	teaconst "github.com/TeaOSLab/EdgeAdmin/internal/const"
)

// AdminRelease 管理平台发布版本
type AdminRelease struct {
	Version     string
	DownloadURL string
	Day         string
	Description string
	DocURL      string
}

// FindLatestAdminRelease 从 GitHub Releases 查找最新管理平台版本
func FindLatestAdminRelease() (*AdminRelease, error) {
	return findLatestAdminRelease(teaconst.ReleasesAPIURL)
}

func findLatestAdminRelease(apiURL string) (*AdminRelease, error) {
	req, err := http.NewRequest(http.MethodGet, apiURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "Edge-Admin/"+teaconst.Version)

	var client = &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("invalid response code '%d'", resp.StatusCode)
	}

	data, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	var release struct {
		TagName     string `json:"tag_name"`
		HTMLURL     string `json:"html_url"`
		Body        string `json:"body"`
		PublishedAt string `json:"published_at"`
		Assets      []struct {
			Name               string `json:"name"`
			BrowserDownloadURL string `json:"browser_download_url"`
		} `json:"assets"`
	}
	err = json.Unmarshal(data, &release)
	if err != nil {
		return nil, err
	}

	var version = strings.TrimPrefix(release.TagName, "v")
	if len(version) == 0 {
		return nil, errors.New("missing release tag name")
	}

	var assetName = fmt.Sprintf("edge-admin-linux-amd64-v%s.zip", version)
	var downloadURL = ""
	for _, asset := range release.Assets {
		if asset.Name == assetName && len(asset.BrowserDownloadURL) > 0 {
			downloadURL = asset.BrowserDownloadURL
			break
		}
	}
	if len(downloadURL) == 0 {
		return nil, errors.New("could not find release asset '" + assetName + "'")
	}

	var day = release.PublishedAt
	if len(day) >= 10 {
		day = day[:10]
	}

	return &AdminRelease{
		Version:     version,
		DownloadURL: downloadURL,
		Day:         day,
		Description: release.Body,
		DocURL:      release.HTMLURL,
	}, nil
}
