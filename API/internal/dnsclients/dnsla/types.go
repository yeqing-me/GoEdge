package dnsla

import "fmt"

type baseResponse struct {
	Code int    `json:"code"`
	Msg  string `json:"msg"`
}

func (this baseResponse) Success() bool {
	return this.Code == 200
}

func (this baseResponse) Error() error {
	return fmt.Errorf("code: %d, msg: %s", this.Code, this.Msg)
}

// DomainListResponse 域名列表响应
type DomainListResponse struct {
	baseResponse
	Data struct {
		Total   int      `json:"total"`
		Results []Domain `json:"results"`
	} `json:"data"`
}

// Domain 域名
type Domain struct {
	Id     string `json:"id"`
	Domain string `json:"domain"`
}

// RecordListResponse 解析记录列表响应
type RecordListResponse struct {
	baseResponse
	Data struct {
		Total   int      `json:"total"`
		Results []Record `json:"results"`
	} `json:"data"`
}

// Record 解析记录
type Record struct {
	Id       string `json:"id"`
	Host     string `json:"host"`
	Type     int    `json:"type"`
	Data     string `json:"data"`
	LineCode string `json:"lineCode"`
	TTL      int    `json:"ttl"`
}

// AllLineListResponse 线路列表响应
type AllLineListResponse struct {
	baseResponse
	Data []AllLineListResponseChild `json:"data"`
}

// AllLineListResponseChild 线路
type AllLineListResponseChild struct {
	Id       string                     `json:"id"`
	Code     string                     `json:"code"`
	Name     string                     `json:"name"`
	Children []AllLineListResponseChild `json:"children"`
}

// RecordCreateResponse 创建解析记录响应
type RecordCreateResponse struct {
	baseResponse
	Data struct {
		Id string `json:"id"`
	} `json:"data"`
}

// RecordUpdateResponse 修改解析记录响应
type RecordUpdateResponse struct {
	baseResponse
}

// RecordDeleteResponse 删除解析记录响应
type RecordDeleteResponse struct {
	baseResponse
}

// DomainResponse 域名详情响应
type DomainResponse struct {
	baseResponse
	Data struct {
		Id string `json:"id"`
	} `json:"data"`
}
