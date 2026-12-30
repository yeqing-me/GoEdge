// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/iwind/TeaGo/Tea"
)

func TestUITipShowAndHide(t *testing.T) {
	oldRoot := Tea.Root
	Tea.UpdateRoot(t.TempDir())
	defer func() { Tea.UpdateRoot(oldRoot) }()
	uiTipsMutex.Lock()
	uiTipsCache = nil
	uiTipsMutex.Unlock()

	gin.SetMode(gin.TestMode)
	show := func() (int, map[string]any) {
		recorder := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(recorder)
		c.Request = httptest.NewRequest(http.MethodGet, "/api/v1/ui/tips/test-tip", nil)
		c.Params = gin.Params{{Key: "code", Value: "test-tip"}}
		handleUITipShow(c)
		var payload struct {
			Data map[string]any `json:"data"`
		}
		_ = json.Unmarshal(recorder.Body.Bytes(), &payload)
		return recorder.Code, payload.Data
	}

	code, data := show()
	if code != http.StatusOK || data["visible"] != true {
		t.Fatalf("expected visible tip, got %d %#v", code, data)
	}

	hideRecorder := httptest.NewRecorder()
	hideCtx, _ := gin.CreateTestContext(hideRecorder)
	hideCtx.Request = httptest.NewRequest(http.MethodPost, "/api/v1/ui/tips/test-tip/hide", nil)
	hideCtx.Params = gin.Params{{Key: "code", Value: "test-tip"}}
	handleUITipHide(hideCtx)
	if hideRecorder.Code != http.StatusOK {
		t.Fatalf("expected 200 on hide, got %d: %s", hideRecorder.Code, hideRecorder.Body.String())
	}

	code, data = show()
	if code != http.StatusOK || data["visible"] != false {
		t.Fatalf("expected hidden tip, got %d %#v", code, data)
	}
}

func TestIPBoxRejectsEmptyIP(t *testing.T) {
	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(http.MethodGet, "/api/v1/servers/ipbox", nil)
	handleIPBoxGet(c)
	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d: %s", recorder.Code, recorder.Body.String())
	}
}

func TestValidateFastcgiAddress(t *testing.T) {
	if !validateFastcgiAddress("127.0.0.1:9000") {
		t.Fatal("expected host:port to be valid")
	}
	if !validateFastcgiAddress("unix:/tmp/php-fpm.sock") {
		t.Fatal("expected unix socket to be valid")
	}
	if validateFastcgiAddress("127.0.0.1") {
		t.Fatal("expected missing port to be invalid")
	}
}
