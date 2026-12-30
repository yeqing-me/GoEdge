// Copyright 2026 YeqingKy. All rights reserved. https://github.com/yeqing-me/GoEdge

package apiv1

import (
	"encoding/json"
	"net/http"

	"github.com/TeaOSLab/EdgeCommon/pkg/serverconfigs/shared"
	"github.com/gin-gonic/gin"
)

var httpRequestCondTypes = []gin.H{
	{"type": "url-extension", "name": "文件扩展名", "description": "根据 URL 中的文件路径扩展名进行过滤", "isRequest": true, "caseInsensitive": false},
	{"type": "url-eq-index", "name": "首页", "description": "检查 URL 路径是否为 /", "isRequest": true, "caseInsensitive": false},
	{"type": "url-all", "name": "全站", "description": "全站所有 URL", "isRequest": true, "caseInsensitive": false},
	{"type": "url-prefix", "name": "URL 目录前缀", "description": "根据 URL 中的文件路径前缀进行过滤", "isRequest": true, "caseInsensitive": true},
	{"type": "url-eq", "name": "URL 完整路径", "description": "检查 URL 中的文件路径是否一致", "isRequest": true, "caseInsensitive": true},
	{"type": "url-regexp", "name": "URL 正则匹配", "description": "使用正则表达式检查 URL 中的文件路径", "isRequest": true, "caseInsensitive": true},
	{"type": "url-wildcard-match", "name": "URL 通配符", "description": "使用通配符检查 URL 中的文件路径", "isRequest": true, "caseInsensitive": true},
	{"type": "user-agent-regexp", "name": "User-Agent 正则匹配", "description": "使用正则表达式检查 User-Agent", "isRequest": true, "caseInsensitive": true},
	{"type": "params", "name": "参数匹配", "description": "根据参数值进行匹配", "isRequest": true, "caseInsensitive": false},
	{"type": "url-not-extension", "name": "排除：URL 扩展名", "description": "根据 URL 中的文件路径扩展名进行排除", "isRequest": true, "caseInsensitive": false},
	{"type": "url-not-prefix", "name": "排除：URL 前缀", "description": "排除指定 URL 前缀", "isRequest": true, "caseInsensitive": true},
	{"type": "url-not-eq", "name": "排除：URL 完整路径", "description": "排除指定 URL 完整路径", "isRequest": true, "caseInsensitive": true},
	{"type": "url-not-regexp", "name": "排除：URL 正则匹配", "description": "排除匹配正则表达式的 URL", "isRequest": true, "caseInsensitive": true},
	{"type": "user-agent-not-regexp", "name": "排除：User-Agent 正则匹配", "description": "排除匹配正则表达式的 User-Agent", "isRequest": true, "caseInsensitive": true},
	{"type": "mime-type", "name": "内容 MimeType", "description": "根据响应内容 MimeType 进行过滤", "isRequest": false, "caseInsensitive": false},
}

var httpRequestCondOperators = []gin.H{
	{"op": "regexp", "name": "正则表达式匹配"},
	{"op": "not regexp", "name": "正则表达式不匹配"},
	{"op": "wildcard match", "name": "通配符匹配"},
	{"op": "wildcard not match", "name": "通配符不匹配"},
	{"op": "eq", "name": "字符串等于"},
	{"op": "prefix", "name": "字符串前缀"},
	{"op": "suffix", "name": "字符串后缀"},
	{"op": "contains", "name": "字符串包含"},
	{"op": "not contains", "name": "字符串不包含"},
	{"op": "not", "name": "字符串不等于"},
	{"op": "in", "name": "在列表中"},
	{"op": "not in", "name": "不在列表中"},
	{"op": "file ext", "name": "扩展名"},
	{"op": "mime type", "name": "MimeType"},
	{"op": "version range", "name": "版本号范围"},
	{"op": "eq int", "name": "整数等于"},
	{"op": "eq float", "name": "浮点数等于"},
	{"op": "gt", "name": "数字大于"},
	{"op": "gte", "name": "数字大于等于"},
	{"op": "lt", "name": "数字小于"},
	{"op": "lte", "name": "数字小于等于"},
	{"op": "mod 10", "name": "整数取模 10"},
	{"op": "mod 100", "name": "整数取模 100"},
	{"op": "mod", "name": "整数取模"},
	{"op": "eq ip", "name": "IP 等于"},
	{"op": "gt ip", "name": "IP 大于"},
	{"op": "gte ip", "name": "IP 大于等于"},
	{"op": "lt ip", "name": "IP 小于"},
	{"op": "lte ip", "name": "IP 小于等于"},
	{"op": "ip range", "name": "IP 范围"},
	{"op": "ip mod 10", "name": "IP 取模 10"},
	{"op": "ip mod 100", "name": "IP 取模 100"},
	{"op": "ip mod", "name": "IP 取模"},
}

func handleServerCondsOptions(c *gin.Context) {
	respondOK(c, gin.H{"types": httpRequestCondTypes, "operators": httpRequestCondOperators})
}

func handleServerCondsValidate(c *gin.Context) {
	body, ok := bindJSONMap(c)
	if !ok {
		return
	}
	raw := any(body)
	if v, exists := body["conds"]; exists {
		raw = v
	}
	data, err := json.Marshal(raw)
	if err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "条件配置解析失败: "+err.Error())
		return
	}
	cfg := &shared.HTTPRequestCondsConfig{}
	if err := json.Unmarshal(data, cfg); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "条件配置解析失败: "+err.Error())
		return
	}
	if err := cfg.Init(); err != nil {
		respondError(c, http.StatusBadRequest, errorCodeBadRequest, "条件配置校验失败: "+err.Error())
		return
	}
	normalized, _ := json.Marshal(cfg)
	respondOK(c, gin.H{"conds": parseJSONMap(normalized)})
}
