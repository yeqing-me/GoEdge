// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"testing"
)

func TestNormalizeAuthPolicyParamsBasicAuth(t *testing.T) {
	body := map[string]any{
		"name": "test",
		"type": "basicAuth",
		"params": map[string]any{
			"users": []any{
				map[string]any{"username": " alice ", "password": "secret"},
			},
			"realm":   "realm",
			"charset": "utf-8",
			"exts":    []any{"PNG", ".jpg", "png"},
			"domains": []any{"Example.COM", "example.com"},
		},
	}
	params, msg := normalizeAuthPolicyParams("basicAuth", body)
	if msg != "" {
		t.Fatalf("unexpected error: %s", msg)
	}
	if params["realm"] != "realm" {
		t.Fatalf("unexpected realm: %#v", params["realm"])
	}
	exts := params["exts"].([]string)
	if len(exts) != 2 || exts[0] != ".png" || exts[1] != ".jpg" {
		t.Fatalf("unexpected exts: %#v", exts)
	}
	domains := params["domains"].([]string)
	if len(domains) != 1 || domains[0] != "example.com" {
		t.Fatalf("unexpected domains: %#v", domains)
	}
	users := params["users"].([]any)
	if len(users) != 1 {
		t.Fatalf("unexpected users: %#v", users)
	}
	user := users[0].(map[string]any)
	if user["username"] != "alice" || user["password"] != "secret" {
		t.Fatalf("unexpected user: %#v", user)
	}
	if _, ok := params["exts"].([]string); !ok {
		t.Fatalf("exts should be normalized")
	}
	data, _ := json.Marshal(params)
	if len(data) == 0 {
		t.Fatalf("params should marshal")
	}
}

func TestNormalizeAuthPolicyParamsValidation(t *testing.T) {
	if _, msg := normalizeAuthPolicyParams("basicAuth", map[string]any{"params": map[string]any{"users": []any{}}}); msg == "" {
		t.Fatalf("expected error for empty users")
	}
	if _, msg := normalizeAuthPolicyParams("subRequest", map[string]any{"params": map[string]any{}}); msg == "" {
		t.Fatalf("expected error for empty subRequest url")
	}
	if _, msg := normalizeAuthPolicyParams("unknown", map[string]any{}); msg == "" {
		t.Fatalf("expected error for unknown type")
	}
	params, msg := normalizeAuthPolicyParams("subRequest", map[string]any{"params": map[string]any{"url": "/auth", "method": "post"}})
	if msg != "" || params["method"] != "POST" || params["url"] != "/auth" {
		t.Fatalf("unexpected subRequest params: %#v, msg=%s", params, msg)
	}
}

func TestParseHTTPPageBody(t *testing.T) {
	_, _, _, _, _, _, _, msg := parseHTTPPageBody(map[string]any{"status": "40"})
	if msg == "" {
		t.Fatalf("expected status length error")
	}
	statusList, bodyType, urlValue, _, _, _, _, msg := parseHTTPPageBody(map[string]any{
		"status": "404", "bodyType": "redirectURL", "url": "https://example.com/404", "newStatus": 403,
	})
	if msg != "" {
		t.Fatalf("unexpected error: %s", msg)
	}
	if len(statusList) != 1 || statusList[0] != "404" || bodyType != "redirectURL" || urlValue != "https://example.com/404" {
		t.Fatalf("unexpected result: %#v %#v %#v", statusList, bodyType, urlValue)
	}
	if _, _, _, _, _, _, _, msg := parseHTTPPageBody(map[string]any{"status": "404", "bodyType": "url", "url": "ftp://example.com"}); msg == "" {
		t.Fatalf("expected invalid url error")
	}
	if _, _, _, _, _, _, _, msg := parseHTTPPageBody(map[string]any{"status": "500", "bodyType": "html", "body": ""}); msg == "" {
		t.Fatalf("expected empty html error")
	}
}
