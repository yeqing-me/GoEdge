// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func performAPIRequest(t *testing.T, method string, target string) *httptest.ResponseRecorder {
	t.Helper()
	request := httptest.NewRequest(method, target, nil)
	request.Header.Set("User-Agent", "Mozilla/5.0")
	recorder := httptest.NewRecorder()
	Engine().ServeHTTP(recorder, request)
	return recorder
}

func TestHealth(t *testing.T) {
	recorder := performAPIRequest(t, http.MethodGet, "/api/v1/health")
	if recorder.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d: %s", recorder.Code, recorder.Body.String())
	}
	if !strings.HasPrefix(recorder.Header().Get("Content-Type"), "application/json") {
		t.Fatalf("expected json content type, got %q", recorder.Header().Get("Content-Type"))
	}
	var payload struct {
		Data struct {
			Status string `json:"status"`
		} `json:"data"`
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if payload.Data.Status != "ok" {
		t.Fatalf("expected status ok, got %q", payload.Data.Status)
	}
}

func TestNotFoundReturnsJSON(t *testing.T) {
	recorder := performAPIRequest(t, http.MethodGet, "/api/v1/not-found")
	if recorder.Code != http.StatusNotFound {
		t.Fatalf("expected status 404, got %d", recorder.Code)
	}
	var payload struct {
		Error struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if payload.Error.Code != errorCodeNotFound {
		t.Fatalf("expected error code %q, got %q", errorCodeNotFound, payload.Error.Code)
	}
}

func TestMethodNotAllowedReturnsJSON(t *testing.T) {
	recorder := performAPIRequest(t, http.MethodPost, "/api/v1/health")
	if recorder.Code != http.StatusMethodNotAllowed {
		t.Fatalf("expected status 405, got %d", recorder.Code)
	}
	var payload struct {
		Error struct {
			Code string `json:"code"`
		} `json:"error"`
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if payload.Error.Code != errorCodeMethodNotAllowed {
		t.Fatalf("expected error code %q, got %q", errorCodeMethodNotAllowed, payload.Error.Code)
	}
}

func TestPublicStatusEndpoints(t *testing.T) {
	for _, path := range []string{"/api/v1/system/status", "/api/v1/setup/status", "/api/v1/setup/confirm", "/api/v1/setup/mysql/install-status", "/api/v1/setup/mysql/install-logs", "/api/v1/recover/status"} {
		recorder := performAPIRequest(t, http.MethodGet, path)
		if recorder.Code != http.StatusOK {
			t.Fatalf("%s: expected 200, got %d: %s", path, recorder.Code, recorder.Body.String())
		}
		if !strings.HasPrefix(recorder.Header().Get("Content-Type"), "application/json") {
			t.Fatalf("%s: expected json content type, got %q", path, recorder.Header().Get("Content-Type"))
		}
	}
}

func TestProtectedEndpointsRequireAuthJSON(t *testing.T) {
	paths := []string{
		"/api/v1/auth/me",
		"/api/v1/dashboard",
		"/api/v1/messages",
		"/api/v1/messages/badge",
		"/api/v1/clusters",
		"/api/v1/clusters/logs",
		"/api/v1/clusters/regions",
		"/api/v1/clusters/grants",
		"/api/v1/clusters/tasks",
		"/api/v1/servers",
		"/api/v1/servers/groups",
		"/api/v1/servers/logs",
		"/api/v1/servers/certs",
		"/api/v1/servers/cache-policies",
		"/api/v1/servers/cache-tasks",
		"/api/v1/servers/waf-policies",
		"/api/v1/servers/ip-lists",
		"/api/v1/servers/metrics",
		"/api/v1/dns/clusters",
		"/api/v1/dns/providers",
		"/api/v1/dns/issues",
		"/api/v1/dns/tasks",
		"/api/v1/users",
		"/api/v1/admins",
		"/api/v1/logs",
		"/api/v1/db",
		"/api/v1/settings/profile",
		"/api/v1/settings/ui",
		"/api/v1/settings/security",
		"/api/v1/settings/updates",
		"/api/v1/settings/server",
		"/api/v1/settings/login",
		"/api/v1/settings/database",
		"/api/v1/settings/database/tables",
		"/api/v1/settings/database/clean-setting",
		"/api/v1/settings/api-nodes",
		"/api/v1/settings/api-nodes/1",
		"/api/v1/settings/api-nodes/1/logs",
		"/api/v1/settings/api-nodes/1/install",
		"/api/v1/settings/api/method-stats",
		"/api/v1/ui/theme",
		"/api/v1/ui/options/countries",
		"/api/v1/servers/auth-policy-options",
		"/api/v1/servers/1/waf-policy",
		"/api/v1/ui/showTip?code=test",
		"/api/v1/ui/tips/test",
		"/api/v1/users/options",
		"/api/v1/admins/options",
		"/api/v1/clusters/grants/options",
		"/api/v1/servers/groups/options",
		"/api/v1/servers/ip-lists/options",
		"/api/v1/servers/ipbox?ip=1.2.3.4",
		"/api/v1/servers/fastcgi-configs/1",
		"/api/v1/servers/users/options",
		"/api/v1/servers/logs/settings",
		"/api/v1/servers/conds/options",
		"/api/v1/servers/1/settings/cache",
		"/api/v1/servers/1/locations",
		"/api/v1/servers/1/locations/1",
		"/api/v1/servers/1/locations/1/settings/http",
		"/api/v1/servers/1/settings/reverseProxy",
		"/api/v1/servers/1/settings/headers",
		"/api/v1/servers/1/stats",
		"/api/v1/servers/groups/1",
		"/api/v1/servers/groups/1/settings/remoteAddr",
		"/api/v1/servers/groups/1/reverse-proxy/http",
		"/api/v1/servers/certs/1",
		"/api/v1/servers/certs/acme/providers",
		"/api/v1/servers/certs/acme/users",
		"/api/v1/servers/certs/acme/accounts",
		"/api/v1/servers/certs/acme/tasks",
		"/api/v1/servers/certs/ocsp",
		"/api/v1/servers/cache-policies/1",
		"/api/v1/servers/cache-tasks/1",
		"/api/v1/servers/waf-policies/1",
		"/api/v1/servers/waf-policies/rule-options",
		"/api/v1/servers/1/https/cert-request",
		"/api/v1/servers/1/domains/status",
		"/api/v1/servers/waf-policies/1/groups",
		"/api/v1/servers/waf-policies/1/groups/1",
		"/api/v1/servers/waf-policies/1/ipadmin",
		"/api/v1/servers/waf-policies/1/ipadmin/public-lists",
		"/api/v1/servers/waf-policies/1/export",
		"/api/v1/servers/ip-lists/1",
		"/api/v1/servers/ip-lists/1/items",
		"/api/v1/servers/ip-lists/items/1/access-logs",
		"/api/v1/servers/metrics/1",
		"/api/v1/servers/metrics/1/charts",
		"/api/v1/servers/metrics/1/charts/1",
		"/api/v1/servers/metrics/1/stats",
		"/api/v1/clusters/1/settings/cache",
		"/api/v1/clusters/1/settings/dns",
		"/api/v1/clusters/1/settings/health",
		"/api/v1/clusters/1/settings/metrics",
		"/api/v1/clusters/1/nodes/1/settings/cache",
		"/api/v1/clusters/1/nodes/1/settings/dns",
		"/api/v1/clusters/1/nodes/1/settings/system",
		"/api/v1/clusters/regions/1/nodes",
		"/api/v1/clusters/grants/1",
		"/api/v1/clusters/tasks/1",
		"/api/v1/dns/clusters/1",
		"/api/v1/dns/providers/1",
		"/api/v1/dns/domains/1",
		"/api/v1/users/1/features",
		"/api/v1/admins/1",
		"/api/v1/logs/settings",
		"/api/v1/logs/export",
		"/api/v1/logs/size",
		"/api/v1/db/1",
		"/api/v1/db/1/tables",
		"/api/v1/db/1/logs",
	}

	for _, path := range paths {
		recorder := performAPIRequest(t, http.MethodGet, path)
		if recorder.Code != http.StatusUnauthorized && recorder.Code != http.StatusServiceUnavailable {
			t.Fatalf("%s: expected 401 or 503 when unauthenticated, got %d: %s", path, recorder.Code, recorder.Body.String())
		}
		var payload struct {
			Error *errorBody `json:"error"`
		}
		if err := json.Unmarshal(recorder.Body.Bytes(), &payload); err != nil {
			t.Fatalf("%s: invalid json response: %v", path, err)
		}
		if payload.Error == nil || len(payload.Error.Code) == 0 {
			t.Fatalf("%s: expected error body in response: %s", path, recorder.Body.String())
		}
	}
}

func TestNewActionEndpointsRequireAuthJSON(t *testing.T) {
	requests := []struct {
		method string
		path   string
	}{
		{http.MethodPost, "/api/v1/ui/theme/switch"},
		{http.MethodPost, "/api/v1/servers/delete-batch"},
		{http.MethodPost, "/api/v1/servers/nearby"},
		{http.MethodGet, "/api/v1/servers/logs/has-logs"},
		{http.MethodGet, "/api/v1/servers/logs/partitions"},
		{http.MethodGet, "/api/v1/servers/logs/detail"},
		{http.MethodPost, "/api/v1/servers/1/domains/audit"},
		{http.MethodPost, "/api/v1/servers/1/dns/regenerate-cname"},
		{http.MethodPost, "/api/v1/servers/1/settings/access/policies"},
		{http.MethodPut, "/api/v1/servers/1/settings/access/policies/1"},
		{http.MethodDelete, "/api/v1/servers/1/settings/access/policies/1"},
		{http.MethodPost, "/api/v1/servers/1/settings/pages/items"},
		{http.MethodPut, "/api/v1/servers/1/settings/pages/items/1"},
		{http.MethodDelete, "/api/v1/servers/1/settings/pages/items/1"},
		{http.MethodPost, "/api/v1/servers/1/locations/1/settings/access/policies"},
		{http.MethodPost, "/api/v1/servers/1/locations/1/settings/pages/items"},
		{http.MethodPost, "/api/v1/clusters/logs/read"},
		{http.MethodPost, "/api/v1/clusters/logs/read-all"},
		{http.MethodPost, "/api/v1/clusters/logs/delete"},
		{http.MethodPost, "/api/v1/clusters/tasks/check"},
		{http.MethodPost, "/api/v1/clusters/tasks/delete-all"},
		{http.MethodPost, "/api/v1/clusters/tasks/delete-batch"},
		{http.MethodPost, "/api/v1/clusters/1/nodes/batch"},
		{http.MethodPut, "/api/v1/clusters/1/pinned"},
		{http.MethodPost, "/api/v1/clusters/suggest-login-ports"},
		{http.MethodPost, "/api/v1/dns/domain-options"},
		{http.MethodPost, "/api/v1/dns/issues/sync-domain"},
		{http.MethodPost, "/api/v1/dns/tasks/delete-all"},
		{http.MethodGet, "/api/v1/users/1/otp-qrcode"},
		{http.MethodGet, "/api/v1/admins/1/otp-qrcode"},
		{http.MethodPost, "/api/v1/settings/api-nodes/1/upgrade-check"},
		{http.MethodPost, "/api/v1/ui/hideTip"},
		{http.MethodPost, "/api/v1/ui/tips/test/hide"},
		{http.MethodPut, "/api/v1/clusters/1/groups/1"},
		{http.MethodPost, "/api/v1/servers/ipbox/add"},
		{http.MethodDelete, "/api/v1/servers/ipbox"},
		{http.MethodPost, "/api/v1/servers/fastcgi-configs"},
		{http.MethodPut, "/api/v1/servers/fastcgi-configs/1"},
	}
	for _, item := range requests {
		recorder := performAPIRequest(t, item.method, item.path)
		if recorder.Code != http.StatusUnauthorized && recorder.Code != http.StatusServiceUnavailable {
			t.Fatalf("%s %s: expected 401 or 503 when unauthenticated, got %d: %s", item.method, item.path, recorder.Code, recorder.Body.String())
		}
		var payload struct {
			Error *errorBody `json:"error"`
		}
		if err := json.Unmarshal(recorder.Body.Bytes(), &payload); err != nil {
			t.Fatalf("%s %s: invalid json response: %v", item.method, item.path, err)
		}
		if payload.Error == nil || payload.Error.Code == "" {
			t.Fatalf("%s %s: expected error body in response: %s", item.method, item.path, recorder.Body.String())
		}
	}
}

func TestSetupConfirmRejectsEmptyBody(t *testing.T) {
	request := httptest.NewRequest(http.MethodPost, "/api/v1/setup/confirm", strings.NewReader("{}"))
	request.Header.Set("Content-Type", "application/json")
	record := httptest.NewRecorder()
	Engine().ServeHTTP(record, request)
	if record.Code != http.StatusBadRequest && record.Code != http.StatusForbidden {
		t.Fatalf("expected 400 or 403, got %d: %s", record.Code, record.Body.String())
	}
	if !strings.HasPrefix(record.Header().Get("Content-Type"), "application/json") {
		t.Fatalf("expected json content type, got %q", record.Header().Get("Content-Type"))
	}
}

func TestEmbeddedFrontendSPAFallbackAndAPINotFound(t *testing.T) {
	for _, path := range []string{"/", "/setup", "/servers/123"} {
		rec := performAPIRequest(t, http.MethodGet, path)
		if rec.Code != http.StatusOK {
			t.Fatalf("GET %s: expected 200, got %d", path, rec.Code)
		}
		if !strings.Contains(rec.Header().Get("Content-Type"), "text/html") {
			t.Fatalf("GET %s: expected text/html, got %q", path, rec.Header().Get("Content-Type"))
		}
		if !strings.Contains(rec.Header().Get("Cache-Control"), "no-cache") {
			t.Fatalf("GET %s: expected no-cache header, got %q", path, rec.Header().Get("Cache-Control"))
		}
	}

	api404 := performAPIRequest(t, http.MethodGet, "/api/v1/does-not-exist-endpoint")
	if api404.Code != http.StatusNotFound {
		t.Fatalf("expected 404, got %d", api404.Code)
	}
	if !strings.HasPrefix(api404.Header().Get("Content-Type"), "application/json") {
		t.Fatalf("expected json 404 for /api/v1/*, got %q", api404.Header().Get("Content-Type"))
	}
}
