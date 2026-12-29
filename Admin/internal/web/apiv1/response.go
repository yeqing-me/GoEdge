// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

const (
	errorCodeBadRequest       = "bad_request"
	errorCodeUnauthorized     = "unauthorized"
	errorCodeForbidden        = "forbidden"
	errorCodeNotFound         = "not_found"
	errorCodeMethodNotAllowed = "method_not_allowed"
	errorCodeNotConfigured    = "not_configured"
	errorCodeInternal         = "internal_error"
)

type errorBody struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

type responseBody struct {
	Data  any        `json:"data"`
	Error *errorBody `json:"error,omitempty"`
}

func respondOK(c *gin.Context, data any) {
	c.JSON(http.StatusOK, responseBody{Data: data})
}

func respondError(c *gin.Context, status int, code string, message string) {
	c.AbortWithStatusJSON(status, responseBody{
		Error: &errorBody{
			Code:    code,
			Message: message,
		},
	})
}
