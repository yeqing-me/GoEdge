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
	serve(recorder, request)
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
	for _, path := range []string{"/api/v1/system/status", "/api/v1/setup/status", "/api/v1/recover/status"} {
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
		"/api/v1/settings/api-nodes",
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
