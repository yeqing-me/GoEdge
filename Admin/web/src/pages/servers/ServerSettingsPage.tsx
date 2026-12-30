import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { CondsEditor, type RequestCondsConfig } from '@/components/CondsEditor'
import { ConfigForm, parseObject, type ConfigField } from '@/components/ConfigForm'
import { ListenAddressEditor, type ListenAddress } from '@/components/ListenAddressEditor'
import { ReverseProxyOriginsEditor } from '@/components/ReverseProxyOriginsEditor'
import { GenericConfigSection } from '@/components/GenericConfigSection'
import { HeadersPolicyEditor } from '@/components/HeadersPolicyEditor'
import {
  ConfirmDialog,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  SuccessBanner,
} from '@/components/common'
import { useServerSite } from './ServerSiteLayout'
import { ServerCacheTaskSection, ServerCondsSection, ServerTrafficSection, ServerUnixSection } from './ServerExtraSections'
import { WebAccessSection, WebPagesSection } from './WebAccessPagesSections'
import { ServerWAFSection } from './ServerWAFPages'
import { RedirectsSection, RewriteSection } from './ServerRuleSections'
import { FastCGISection, WebSocketSection } from './ServerFeatureSections'

type JsonObject = Record<string, unknown>

export interface SectionMeta {
  title: string
  description?: string
  fields: ConfigField[]
  load: (data: JsonObject) => unknown
  build: (config: JsonObject, payload: JsonObject) => unknown
  bodyKey?: string
}

function arrayLoad(section: string) {
  return (data: JsonObject) => data[section] ?? []
}
function valueLoad(section: string) {
  return (data: JsonObject) => data[section] ?? {}
}
function valueBuild(config: JsonObject) {
  return { value: config }
}

export const SERVER_SECTION_META: Record<string, SectionMeta> = {
  dns: {
    title: 'DNS',
    description: '当前网站 CNAME 与任意域名 CNAME 访问设置',
    fields: [
      { path: 'dnsName', label: 'CNAME', description: '英文字母、数字的组合，最长30个字符。' },
      { path: 'supportCNAME', label: '支持任意域名CNAME', type: 'switch', description: '选中后表示允许任意域名使用此服务的CNAME直接访问此服务。需要节点服务器可以正确解析DNS记录。在严格匹配域名时才会生效。此选项可能导致安全问题，请谨慎开启。' },
    ],
    load: (data) => ({ dnsName: data.dnsName ?? '', supportCNAME: Boolean(data.supportCNAME) }),
    build: (config) => ({ dnsName: config.dnsName, supportCNAME: config.supportCNAME }),
  },
  cache: {
    title: '缓存',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用缓存', type: 'switch' },
      { path: 'disablePolicyRefs', label: '使用默认缓存条件', type: 'switch', description: '选中后使用系统全局缓存策略中已经定义的默认缓存条件。' },
      { path: 'key.isOn', label: '启用主域名', type: 'switch', description: '启用主域名后，所有缓存键值中的协议和域名部分都会修改为主域名，用来实现缓存不区分域名。' },
      { path: 'key.scheme', label: '主域名协议', type: 'select', options: [{ value: 'https', label: 'https://' }, { value: 'http', label: 'http://' }] },
      { path: 'key.host', label: '主域名', placeholder: 'example.com', description: '此域名必须是当前网站已绑定域名，在刷新缓存时也需要使用此域名。' },
      { path: 'addStatusHeader', label: '添加X-Cache报头', type: 'switch', description: '选中后自动在响应报头中增加 X-Cache: BYPASS|MISS|HIT|PURGE；在浏览器端查看X-Cache值时请先禁用浏览器缓存，避免影响观察。' },
      { path: 'addAgeHeader', label: '添加Age Header', type: 'switch', description: '选中后自动在响应Header中增加 Age: [存活时间秒数]。' },
      { path: 'enableCacheControlMaxAge', label: '支持源站控制有效时间', type: 'switch', description: '选中后表示支持源站在Header中设置的 Cache-Control: max-age=[有效时间秒数]。' },
      { path: 'purgeIsOn', label: '允许PURGE', type: 'switch', description: '允许使用PURGE方法清除某个URL缓存。' },
      { path: 'purgeKey', label: 'PURGE Key', random: true, description: '需要在PURGE方法调用时加入 X-Edge-Purge-Key Header。只能包含字符、数字、下划线。' },
      { path: 'cacheRefs', label: '缓存条件', type: 'json', rows: 8, description: '用来区分不同缓存内容的缓存条件列表。' },
    ],
    load: valueLoad('cache'),
    build: valueBuild,
  },
  compression: {
    title: '内容压缩',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用内容压缩', type: 'switch' },
      { path: 'useDefaultTypes', label: '使用默认顺序', type: 'switch', description: '使用默认顺序（brotli、gzip、zstd、deflate）。' },
      { path: 'types', label: '压缩算法', type: 'stringList', placeholder: 'gzip\ndeflate\nbrotli', description: '选择允许使用的压缩算法及其顺序。' },
      { path: 'level', label: '压缩级别', type: 'number', description: '压缩级别越高压缩率越高，但消耗更多CPU资源。' },
      { path: 'decompressData', label: '解压已压缩内容', type: 'switch' },
      { path: 'enablePartialContent', label: '支持Partial Content压缩', type: 'switch' },
      { path: 'gzipRef.isOn', label: '启用Gzip', type: 'switch' },
      { path: 'gzip.isOn', label: 'Gzip独立配置启用', type: 'switch' },
      { path: 'gzip.level', label: 'Gzip级别', type: 'number' },
      { path: 'gzip.minLength.count', label: 'Gzip最小长度数值', type: 'number' },
      { path: 'gzip.minLength.unit', label: 'Gzip最小长度单位', type: 'select', options: [{ value: 'kb', label: 'KB' }, { value: 'mb', label: 'MB' }] },
      { path: 'gzip.maxLength.count', label: 'Gzip最大长度数值', type: 'number' },
      { path: 'gzip.maxLength.unit', label: 'Gzip最大长度单位', type: 'select', options: [{ value: 'kb', label: 'KB' }, { value: 'mb', label: 'MB' }] },
      { path: 'gzip.conds', label: 'Gzip匹配条件', type: 'json', rows: 5 },
      { path: 'deflateRef.isOn', label: '启用Deflate', type: 'switch' },
      { path: 'brotliRef.isOn', label: '启用Brotli', type: 'switch' },
      { path: 'minLength.count', label: '内容最小长度', type: 'number' },
      { path: 'minLength.unit', label: '最小长度单位', type: 'select', options: [{ value: 'kb', label: 'KB' }, { value: 'mb', label: 'MB' }] },
      { path: 'maxLength.count', label: '内容最大长度', type: 'number' },
      { path: 'maxLength.unit', label: '最大长度单位', type: 'select', options: [{ value: 'kb', label: 'KB' }, { value: 'mb', label: 'MB' }] },
      { path: 'mimeTypes', label: '支持的MimeType', type: 'stringList', placeholder: 'text/*\napplication/json', description: '响应的Content-Type里包含这些MimeType的内容将会被压缩。' },
      { path: 'extensions', label: '支持的扩展名', type: 'stringList', placeholder: '.js\n.css', description: '含有这些扩展名的URL将会被压缩，不区分大小写。' },
      { path: 'exceptExtensions', label: '例外扩展名', type: 'stringList', description: '含有这些扩展名的URL将不会被压缩，不区分大小写。' },
      { path: 'conds', label: '匹配条件', type: 'json', rows: 5 },
      { path: 'onlyURLPatterns', label: '限制URL', type: 'json', rows: 4, description: '如果填写了限制URL，表示只对这些URL进行处理；如果不填则表示支持所有的URL。' },
      { path: 'exceptURLPatterns', label: '例外URL', type: 'json', rows: 4, description: '如果填写了例外URL，表示这些URL跳过不做处理。' },
    ],
    load: valueLoad('compression'),
    build: valueBuild,
  },
  referers: {
    title: '防盗链',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用防盗链', type: 'switch', description: '选中后表示开启防盗链。' },
      { path: 'allowEmpty', label: '允许直接访问网站', type: 'switch', description: '允许用户直接访问网站，用户第一次访问网站时来源域名通常为空。' },
      { path: 'allowSameDomain', label: '来源域名允许一致', type: 'switch', description: '允许来源域名和当前访问的域名一致，相当于在站内访问。' },
      { path: 'checkOrigin', label: '同时检查Origin', type: 'switch', description: '如果请求没有指定Referer Header，则尝试检查Origin Header，多用于跨站调用。' },
      { path: 'allowDomains', label: '允许的来源域名', type: 'stringList', description: '允许的其他来源域名列表，比如 example.com、*.example.com。单个星号 * 表示允许所有域名。' },
      { path: 'denyDomains', label: '禁止的来源域名', type: 'stringList', description: '禁止的来源域名列表，比如 example.org、*.example.org；除了这些禁止的来源域名外，其他域名都会被允许，除非限定了允许的来源域名。' },
      { path: 'onlyURLPatterns', label: '限制URL', type: 'json', rows: 4, description: '如果填写了限制URL，表示只对这些URL进行处理；如果不填则表示支持所有的URL。' },
      { path: 'exceptURLPatterns', label: '例外URL', type: 'json', rows: 4, description: '如果填写了例外URL，表示这些URL跳过不做处理。' },
    ],
    load: valueLoad('referers'),
    build: valueBuild,
  },
  userAgent: {
    title: 'UA名单',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用UA名单', type: 'switch', description: '选中后表示开启UserAgent名单。' },
      { path: 'filters', label: 'UA名单', type: 'json', rows: 6, description: '每行一个关键词；不区分大小写，支持 * 通配符；空行关键词表示空UserAgent。' },
      { path: 'onlyURLPatterns', label: '限制URL', type: 'json', rows: 4, description: '如果填写了限制URL，表示只对这些URL进行处理；如果不填则表示支持所有的URL。' },
      { path: 'exceptURLPatterns', label: '例外URL', type: 'json', rows: 4, description: '如果填写了例外URL，表示这些URL跳过不做处理。' },
    ],
    load: valueLoad('userAgent'),
    build: valueBuild,
  },
  accessLog: {
    title: '访问日志',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用访问日志', type: 'switch' },
      { path: 'fields', label: '高级信息', type: 'numberList', description: '默认记录客户端IP、请求URL等基础信息；在此选择在基础信息之外要存储的信息。记录"请求Body"将会显著消耗更多的系统资源，建议仅在调试时启用，最大记录尺寸为2MiB。' },
      { path: 'status1', label: '记录1xx', type: 'switch', description: '要存储的访问日志状态码。' },
      { path: 'status2', label: '记录2xx', type: 'switch', description: '要存储的访问日志状态码。' },
      { path: 'status3', label: '记录3xx', type: 'switch', description: '要存储的访问日志状态码。' },
      { path: 'status4', label: '记录4xx', type: 'switch', description: '要存储的访问日志状态码。' },
      { path: 'status5', label: '记录5xx', type: 'switch', description: '要存储的访问日志状态码。' },
      { path: 'enableClientClosed', label: '记录客户端中断日志', type: 'switch', description: '以 499 的状态码记录客户端主动中断日志。' },
      { path: 'firewallOnly', label: '只记录WAF相关日志', type: 'switch', description: '选中后只记录WAF相关的日志。通过此选项可有效减少访问日志数量，降低网络带宽和存储压力。' },
    ],
    load: valueLoad('accessLog'),
    build: valueBuild,
  },
  stat: {
    title: '统计',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用统计', type: 'switch' },
    ],
    load: valueLoad('stat'),
    build: valueBuild,
  },
  remoteAddr: {
    title: '访客IP地址',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用访客IP设置', type: 'switch', description: '选中后，表示使用自定义的请求变量获取客户端IP。' },
      { path: 'type', label: '获取IP方式', type: 'select', options: [{ value: 'default', label: '直接获取' }, { value: 'proxy', label: '从上级代理中获取' }, { value: 'requestHeader', label: '从请求报头中读取' }, { value: 'variable', label: '[自定义变量]' }], description: '直接获取：用户直接访问边缘节点；从上级代理中获取：上级代理传递的请求报头中必须包含 X-Forwarded-For 或 X-Real-IP 信息；从请求报头中读取：从自定义请求报头读取客户端IP。' },
      { path: 'requestHeaderName', label: '请求报头', description: '请输入包含有客户端IP的请求报头，需要注意大小写，常见的有 X-Forwarded-For、X-Real-IP、X-Client-IP 等。' },
      { path: 'value', label: '读取IP变量值', description: '通过此变量获取用户的IP地址。比如通过报头传递IP的情形，可以使用 ${header.你的自定义报头}。' },
    ],
    load: valueLoad('remoteAddr'),
    build: valueBuild,
  },
  requestLimit: {
    title: '请求限制',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用请求限制', type: 'switch' },
      { path: 'maxConns', label: '最大并发连接数', type: 'number', description: '当前网站最大并发连接数，超出此限制则响应用户 429 代码。为0表示不限制。' },
      { path: 'maxConnsPerIP', label: '单IP最大并发连接数', type: 'number', description: '单IP最大连接数，统计单个IP总连接数时不区分网站，超出此限制则响应用户 429 代码。为0表示不限制。' },
      { path: 'outBandwidthPerConn.count', label: '单连接带宽限制', type: 'number', description: '客户端单个请求每秒可以读取的下行流量。' },
      { path: 'outBandwidthPerConn.unit', label: '单连接带宽限制单位', type: 'select', options: [{ value: 'byte', label: 'Byte' }, { value: 'kb', label: 'KB' }, { value: 'mb', label: 'MB' }] },
      { path: 'maxBodySize.count', label: '单请求最大尺寸', type: 'number', description: '单个请求能发送的最大内容尺寸。' },
      { path: 'maxBodySize.unit', label: '单请求最大尺寸单位', type: 'select', options: [{ value: 'byte', label: 'Byte' }, { value: 'kb', label: 'KB' }, { value: 'mb', label: 'MB' }, { value: 'gb', label: 'GB' }] },
    ],
    load: valueLoad('requestLimit'),
    build: valueBuild,
  },
  charset: {
    title: '字符编码',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用字符编码', type: 'switch' },
      { path: 'charset', label: '选择字符编码', placeholder: 'utf-8' },
      { path: 'isUpper', label: '字符编码大写', type: 'switch', description: '选中后将指定的字符编码转换为大写，比如默认为 utf-8，选中后将改为 UTF-8。' },
      { path: 'force', label: '强制替换', type: 'switch', description: '选中后，表示强制覆盖已经设置的字符集；不选中，表示如果源站已经设置了字符集，则保留不修改。' },
    ],
    load: valueLoad('charset'),
    build: valueBuild,
  },
  webp: {
    title: 'WebP',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用WebP压缩', type: 'switch', description: '选中后表示开启自动WebP压缩；图片的宽和高均不能超过16383像素；只有满足缓存条件的图片内容才会被转换。' },
      { path: 'minLength.count', label: '内容最小长度', type: 'number', description: '0表示不限制，内容长度从文件尺寸或Content-Length中获取。' },
      { path: 'minLength.unit', label: '最小长度单位', type: 'select', options: [{ value: 'kb', label: 'KB' }, { value: 'mb', label: 'MB' }] },
      { path: 'maxLength.count', label: '内容最大长度', type: 'number', description: '0表示不限制，内容长度从文件尺寸或Content-Length中获取。' },
      { path: 'maxLength.unit', label: '最大长度单位', type: 'select', options: [{ value: 'kb', label: 'KB' }, { value: 'mb', label: 'MB' }] },
      { path: 'mimeTypes', label: '支持的MimeType', type: 'stringList', placeholder: 'image/*', description: '响应的Content-Type里包含这些MimeType的内容将会被转成WebP。' },
      { path: 'extensions', label: '支持的扩展名', type: 'stringList', placeholder: '.jpg\n.png', description: '含有这些扩展名的URL将会被转成WebP，不区分大小写。' },
      { path: 'conds', label: '匹配条件', type: 'json', rows: 5 },
    ],
    load: valueLoad('webp'),
    build: valueBuild,
  },
  waf: {
    title: 'WAF',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用Web防火墙', type: 'switch', description: '选中后，表示启用当前网站的WAF功能。' },
      { path: 'firewallPolicyId', label: '全局WAF策略', type: 'number', description: '当前网站所在集群的设置。' },
      { path: 'ignoreGlobalRules', label: '启用系统全局规则', type: 'switch', description: '选中后，表示使用系统全局WAF策略中定义的规则。' },
      {
        path: 'defaultCaptchaType',
        label: '人机识别验证方式',
        type: 'select',
        description: '使用系统默认的设置。你需要在入站规则中添加规则集来决定哪些请求需要人机识别验证。',
        options: [
          { value: 'none', label: '使用系统默认的设置' },
          { value: 'default', label: '默认' },
          { value: 'oneClick', label: '一键验证' },
          { value: 'slide', label: '滑动验证' },
          { value: 'geetest', label: '极验行为验' },
        ],
      },
    ],
    load: valueLoad('waf'),
    build: valueBuild,
  },
  access: {
    title: '访问鉴权',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用鉴权', type: 'switch' },
    ],
    load: valueLoad('access'),
    build: valueBuild,
  },
  websocket: {
    title: 'Websocket',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用Websocket', type: 'switch' },
      { path: 'websocketId', label: 'Websocket配置ID', type: 'number' },
    ],
    load: valueLoad('websocket'),
    build: valueBuild,
  },
  fastcgi: {
    title: 'Fastcgi',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用配置', type: 'switch' },
    ],
    load: valueLoad('fastcgi'),
    build: valueBuild,
  },
  redirects: {
    title: 'URL跳转',
    fields: [],
    load: arrayLoad('redirects'),
    build: (config) => ({ value: Array.isArray(config.items) ? config.items : [] }),
  },
  rewrite: {
    title: '重写规则',
    fields: [],
    load: arrayLoad('rewrite'),
    build: (config) => ({ value: Array.isArray(config.items) ? config.items : [] }),
  },
  pages: {
    title: '自定义页面',
    fields: [
      { path: 'enableGlobalPages', label: '启用系统自定义页面', type: 'switch', description: '选中后，表示如果当前网站没有自定义页面，则尝试使用系统对应的自定义页面。' },
      { path: 'shutdown.isOn', label: '启用临时关闭网站', type: 'switch', description: '选中后，表示临时关闭当前网站，并显示自定义内容。' },
      { path: 'shutdown.status', label: '状态码', type: 'number', description: '开启临时关闭页面时，所有请求都会直接显示此页面。可用于临时升级网站或者禁止用户访问某个网页。' },
      { path: 'shutdown.bodyType', label: '显示内容类型', placeholder: 'html / url / redirectURL' },
      { path: 'shutdown.url', label: '显示页面URL', description: '将从此URL中读取内容。' },
      { path: 'shutdown.body', label: '显示页面HTML', type: 'textarea', description: '填写页面的HTML内容，支持请求变量。' },
    ],
    load: (data) => ({
      pages: data.pages ?? [],
      shutdown: data.shutdown ?? {},
      enableGlobalPages: Boolean(data.enableGlobalPages),
    }),
    build: (config) => config,
  },
  web: {
    title: '静态分发',
    fields: [
      { path: 'isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置' },
      { path: 'isOn', label: '启用静态资源分发', type: 'switch' },
      { path: 'dir', label: '静态资源根目录', description: '可以访问此根目录下的静态资源。' },
      { path: 'indexes', label: '首页文件', type: 'stringList', description: '在URL中只有目录没有文件名时默认查找的首页文件。' },
      { path: 'stripPrefix', label: '去除URL前缀', description: '可以把请求的路径部分前缀去除后再查找文件。' },
      { path: 'decodePath', label: '路径解码', type: 'switch', description: '是否对请求路径进行URL解码后再查找文件。' },
      { path: 'isBreak', label: '终止请求', type: 'switch', description: '在找不到要访问的文件的情况下是否终止请求并返回404，如果选择终止请求，则不再尝试反向代理等设置。' },
      { path: 'exceptHiddenFiles', label: '排除隐藏文件', type: 'switch', description: '排除以点（.）符号开头的隐藏目录或文件，比如 /.git/logs/HEAD。' },
      { path: 'onlyURLPatterns', label: '限制URL', type: 'json', rows: 4, description: '如果填写了限制URL，表示仅支持通过这些URL访问。' },
      { path: 'exceptURLPatterns', label: '例外URL', type: 'json', rows: 4, description: '如果填写了例外URL，表示不支持通过这些URL访问。' },
    ],
    load: (data) => data.root ?? {},
    build: (config) => ({ root: config }),
  },
  common: {
    title: '其他设置',
    fields: [{ path: 'mergeSlashes', label: '合并重复的路径分隔符', type: 'switch', description: '合并URL中重复的路径分隔符为一个，比如 //hello/world 中的 //。' }],
    load: (data) => ({ mergeSlashes: Boolean(data.mergeSlashes) }),
    build: (config) => ({ mergeSlashes: Boolean(config.mergeSlashes) }),
  },
  tcp: {
    title: 'TCP',
    fields: [{ path: 'isOn', label: '启用TCP监听', type: 'switch' }],
    load: valueLoad('tcp'),
    build: (config) => ({ tcp: config }),
  },
  tls: {
    title: 'TLS',
    fields: [{ path: 'isOn', label: '启用TLS监听', type: 'switch' }],
    load: valueLoad('tls'),
    build: (config) => ({ tls: config }),
  },
  udp: {
    title: 'UDP',
    fields: [{ path: 'isOn', label: '启用UDP监听', type: 'switch' }],
    load: valueLoad('udp'),
    build: (config) => ({ udp: config }),
  },
}

function SectionsPage({ section }: { section: string }) {
  const { serverId, server, reload } = useServerSite()
  const navigate = useNavigate()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // basic
  const [name, setName] = useState(server.name)
  const [description, setDescription] = useState(server.description || '')
  const [clusterId, setClusterId] = useState(String(server.clusterId || 0))
  const [userId, setUserId] = useState(String(server.userId || 0))
  const [groupIds, setGroupIds] = useState<number[]>(server.groupIds || [])
  const [keepOldConfigs, setKeepOldConfigs] = useState(false)
  const [isOn, setIsOn] = useState(server.isOn)
  const [clusters, setClusters] = useState<{ id: number; name: string }[]>([])
  const [groups, setGroups] = useState<{ id: number; name: string }[]>([])
  const [users, setUsers] = useState<{ id: number; name: string }[]>([])
  const [auditOpen, setAuditOpen] = useState(false)
  const [auditOK, setAuditOK] = useState(true)
  const [auditReason, setAuditReason] = useState('')

  // domains
  const [domainsText, setDomainsText] = useState(server.domains.join('\n'))

  useEffect(() => {
    setName(server.name)
    setDescription(server.description || '')
    setClusterId(String(server.clusterId || 0))
    setUserId(String(server.userId || 0))
    setGroupIds(server.groupIds || [])
    setIsOn(server.isOn)
    setDomainsText(server.domains.join('\n'))
  }, [server])

  useEffect(() => {
    if (section === 'basic') {
      api
        .get<PagedResult<{ id: number; name: string }>>('/clusters', { page: 1, size: 100 })
        .then((res) => setClusters(res.items))
        .catch(() => {})
      api
        .get<{ items: { id: number; name: string }[] }>('/servers/groups')
        .then((res) => setGroups(res.items ?? []))
        .catch(() => {})
      api
        .get<{ items: { id: number; name: string }[] }>('/servers/users/options')
        .then((res) => setUsers(res.items ?? []))
        .catch(() => {})
    }
  }, [section])

  if (section === 'basic') {
    async function save() {
      setSaving(true)
      setError('')
      setNotice('')
      try {
        await api.put(`/servers/${serverId}/basic`, {
          name,
          description,
          clusterId: Number(clusterId) || server.clusterId,
          userId: Number(userId) || 0,
          groupIds,
          keepOldConfigs,
          isOn,
        })
        setNotice('保存成功')
        await reload()
      } catch (err) {
        setError(err instanceof ApiError ? err.message : '保存失败')
      } finally {
        setSaving(false)
      }
    }
    return (
      <div className="flex flex-col gap-5">
        <Text variant="heading" size="lg" as="h2">
          基础设置
        </Text>
        {error && <ErrorBanner message={error} />}
        {notice && <SuccessBanner message={notice} />}
        {server.trafficLimitStatus && (
          <div className="rounded-lg border border-kumo-warning/40 bg-kumo-warning/10 p-3 text-sm text-kumo-default">
            流量限制状态：有效日期 {server.trafficLimitStatus.untilDay || '-'}，限制类型 {server.trafficLimitStatus.targetType || '-'}
          </div>
        )}
        <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
          {users.length > 0 && (
            <Select
              label="所属用户"
              value={userId}
              onValueChange={(v) => setUserId(String(v ?? '0'))}
              items={[{ value: '0', label: '不指定用户' }, ...users.map((u) => ({ value: String(u.id), label: u.name }))]}
            />
          )}
          <Input label="网站名称" value={name} onChange={(e) => setName(e.target.value)} />
          <Select
            label="部署集群"
            value={clusterId}
            onValueChange={(v) => setClusterId(String(v ?? '0'))}
            items={clusters.map((c) => ({ value: String(c.id), label: c.name }))}
          />
          {Number(clusterId) !== Number(server.clusterId) && (
            <Switch label="保留原集群配置" checked={keepOldConfigs} onCheckedChange={setKeepOldConfigs} />
          )}
          {groups.length > 0 && (
            <div className="flex flex-col gap-2">
              <Text size="sm">选择分组</Text>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {groups.map((group) => (
                  <Checkbox
                    key={group.id}
                    label={group.name}
                    checked={groupIds.includes(group.id)}
                    onCheckedChange={(checked) =>
                      setGroupIds((prev) =>
                        checked === true ? [...new Set([...prev, group.id])] : prev.filter((id) => id !== group.id),
                      )
                    }
                  />
                ))}
              </div>
            </div>
          )}
          <Input label="备注描述" value={description} onChange={(e) => setDescription(e.target.value)} />
          <Switch label="启用网站" checked={isOn} onCheckedChange={setIsOn} />
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存基础设置
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (section === 'domains') {
    async function save() {
      setSaving(true)
      setError('')
      setNotice('')
      try {
        const domains = domainsText
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean)
        await api.put(`/servers/${serverId}/domains`, { domains })
        setNotice('域名列表已更新')
        await reload()
      } catch (err) {
        setError(err instanceof ApiError ? err.message : '保存域名失败')
      } finally {
        setSaving(false)
      }
    }
    return (
      <div className="flex flex-col gap-5">
        <Text variant="heading" size="lg" as="h2">
          域名
        </Text>
        <Text variant="secondary" size="sm">
          每行填写一个域名，支持泛域名
        </Text>
        {error && <ErrorBanner message={error} />}
        {notice && <SuccessBanner message={notice} />}
        <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
          <Textarea label="绑定域名" rows={10} value={domainsText} onChange={(e) => setDomainsText(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" loading={saving} onClick={save}>
              保存
            </Button>
            {server.isAuditing && (
              <Button variant="secondary" loading={saving} onClick={() => setAuditOpen(true)}>
                审核域名
              </Button>
            )}
          </div>
        </div>
        <FormDialog
          open={auditOpen}
          onOpenChange={setAuditOpen}
          title="审核域名"
          loading={saving}
          onSubmit={async () => {
            setSaving(true)
            setError('')
            setNotice('')
            try {
              await api.post(`/servers/${serverId}/domains/audit`, {
                auditingOK: auditOK,
                auditingReason: auditReason,
              })
              setAuditOpen(false)
              setNotice('审核结果已提交')
              await reload()
            } catch (err) {
              setError(err instanceof ApiError ? err.message : '提交审核结果失败')
            } finally {
              setSaving(false)
            }
          }}
        >
          <Switch label="审核通过" checked={auditOK} onCheckedChange={setAuditOK} />
          {!auditOK && (
            <Input
              label="审核不通过原因 *"
              value={auditReason}
              onChange={(e) => setAuditReason(e.target.value)}
            />
          )}
        </FormDialog>
      </div>
    )
  }

  if (section === 'http' || section === 'https') {
    return <ProtocolSection isHTTPS={section === 'https'} />
  }
  if (section === 'tcp' || section === 'tls' || section === 'udp') {
    return <TransportProtocolSection protocol={section} />
  }
  if (section === 'dns') {
    return <ServerDNSSection />
  }
  if (section === 'access') {
    return <WebAccessSection baseUrl={`/servers/${serverId}`} />
  }
  if (section === 'pages') {
    return <WebPagesSection baseUrl={`/servers/${serverId}`} />
  }
  if (section === 'waf') {
    return <ServerWAFSection serverId={serverId} />
  }
  if (section === 'rewrite') {
    return <RewriteSection baseUrl={`/servers/${serverId}`} />
  }
  if (section === 'redirects') {
    return <RedirectsSection baseUrl={`/servers/${serverId}`} />
  }
  if (section === 'fastcgi') {
    return <FastCGISection baseUrl={`/servers/${serverId}`} />
  }
  if (section === 'websocket') {
    return <WebSocketSection baseUrl={`/servers/${serverId}`} />
  }
  if (section === 'reverseProxy') {
    return <ReverseProxySection />
  }
  if (section === 'locations') {
    return <LocationsSection />
  }
  if (section === 'headers') {
    return <HeadersPolicyEditor baseUrl={`/servers/${serverId}`} />
  }
  if (section === 'traffic') {
    return <ServerTrafficSection />
  }
  if (section === 'unix') {
    return <ServerUnixSection />
  }
  if (section === 'conds') {
    return <ServerCondsSection />
  }
  if (section === 'cachePurge') {
    return <ServerCacheTaskSection kind="purge" title="刷新缓存" />
  }
  if (section === 'cacheFetch') {
    return <ServerCacheTaskSection kind="fetch" title="预热缓存" />
  }
  if (section === 'delete') {
    return <DeleteSection />
  }

  const meta = SERVER_SECTION_META[section]
  if (!meta) {
    return (
      <div className="flex flex-col gap-3">
        <Text variant="heading" size="lg" as="h2">
          未找到页面
        </Text>
        <Button variant="secondary" onClick={() => navigate(`/servers/${serverId}`)}>
          返回概述
        </Button>
      </div>
    )
  }
  return (
    <GenericConfigSection
      title={meta.title}
      description={meta.description}
      getUrl={`/servers/${serverId}/settings/${section}`}
      putUrl={`/servers/${serverId}/settings/${section}`}
      fields={meta.fields}
      loadConfig={meta.load}
      buildBody={meta.build}
    />
  )
}

function TransportProtocolSection({ protocol }: { protocol: 'tcp' | 'tls' | 'udp' }) {
  const { serverId } = useServerSite()
  const [protocolConfig, setProtocolConfig] = useState<JsonObject>({})
  const [sslPolicy, setSslPolicy] = useState<JsonObject>({})
  const [certs, setCerts] = useState<{ id: number; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/servers/${serverId}/settings/${protocol}`)
      setProtocolConfig(parseObject(data[protocol]))
      if (protocol === 'tls') {
        const policy = parseObject(data.sslPolicy)
        if (!data.sslPolicy) {
          policy.http2Enabled = false
          policy.minVersion = 'TLS 1.2'
        }
        setSslPolicy(policy)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载协议设置失败')
    } finally {
      setLoading(false)
    }
  }, [serverId, protocol])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (protocol !== 'tls') return
    api
      .get<PagedResult<{ id: number; name: string }>>('/servers/certs', { page: 1, size: 200, type: 'available' })
      .then((res) => setCerts(res.items))
      .catch(() => {})
  }, [protocol])

  if (loading) return <LoadingState />

  const listen = (Array.isArray(protocolConfig.listen) ? protocolConfig.listen : []) as ListenAddress[]
  const certRefs = Array.isArray(sslPolicy.certRefs)
    ? (sslPolicy.certRefs as JsonObject[])
    : Array.isArray(sslPolicy.certs)
      ? (sslPolicy.certs as JsonObject[]).map((c) => ({ isOn: true, certId: c.id ?? 0 }))
      : []
  const selectedCertIds = certRefs
    .filter((r) => r.isOn !== false)
    .map((r) => Number(r.certId ?? 0))
    .filter((id) => id > 0)
  const title = protocol.toUpperCase()

  function toggleCert(certId: number, checked: boolean) {
    const next = checked ? [...new Set([...selectedCertIds, certId])] : selectedCertIds.filter((id) => id !== certId)
    setSslPolicy({ ...sslPolicy, certRefs: next.map((id) => ({ isOn: true, certId: id })) })
  }

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const payload: JsonObject = { [protocol]: { ...protocolConfig, listen } }
      if (protocol === 'tls') payload.sslPolicy = sslPolicy
      await api.put(`/servers/${serverId}/settings/${protocol}`, payload)
      setNotice(`${title} 设置已保存`)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        {title}
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
        <Switch
          label={`启用${title}`}
          checked={Boolean(protocolConfig.isOn)}
          onCheckedChange={(v) => setProtocolConfig({ ...protocolConfig, isOn: v })}
        />
        <ListenAddressEditor
          label="绑定端口"
          protocol={protocol}
          value={listen}
          defaultPort={protocol === 'tls' ? '443' : '80'}
          onChange={(next) => setProtocolConfig({ ...protocolConfig, listen: next })}
        />
        {protocol === 'tls' && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="TLS最低版本"
                value={String(sslPolicy.minVersion || 'TLS 1.2')}
                onValueChange={(v) => setSslPolicy({ ...sslPolicy, minVersion: String(v ?? 'TLS 1.2') })}
                items={[
                  { value: 'TLS 1.0', label: 'TLS 1.0' },
                  { value: 'TLS 1.1', label: 'TLS 1.1' },
                  { value: 'TLS 1.2', label: 'TLS 1.2' },
                  { value: 'TLS 1.3', label: 'TLS 1.3' },
                ]}
              />
              <div className="flex flex-col justify-end gap-2">
                <Switch label="启用HTTP/2" checked={Boolean(sslPolicy.http2Enabled)} onCheckedChange={(v) => setSslPolicy({ ...sslPolicy, http2Enabled: v })} />
                <Switch label="OCSP Stapling" checked={Boolean(sslPolicy.ocspIsOn)} onCheckedChange={(v) => setSslPolicy({ ...sslPolicy, ocspIsOn: v })} />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Text size="sm">设置证书</Text>
              {certs.length === 0 ? (
                <Text variant="secondary" size="sm">
                  暂无可用证书
                </Text>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {certs.map((cert) => (
                    <Checkbox
                      key={cert.id}
                      label={cert.name}
                      checked={selectedCertIds.includes(cert.id)}
                      onCheckedChange={(checked) => toggleCert(cert.id, checked === true)}
                    />
                  ))}
                </div>
              )}
            </div>
            <ConfigForm value={sslPolicy} onChange={setSslPolicy} fields={[]} jsonRows={8} />
          </>
        )}
        <ConfigForm value={protocolConfig} onChange={setProtocolConfig} fields={[]} jsonRows={8} />
        <div>
          <Button variant="primary" loading={saving} onClick={save}>
            保存
          </Button>
        </div>
      </div>
    </div>
  )
}

function ProtocolSection({ isHTTPS }: { isHTTPS: boolean }) {
  const { serverId } = useServerSite()
  const [config, setConfig] = useState<JsonObject>({})
  const [certs, setCerts] = useState<{ id: number; name: string; dnsNames?: string[] }[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [certRequestOpen, setCertRequestOpen] = useState(false)
  const [certRequestLoading, setCertRequestLoading] = useState(false)
  const [certRequestSubmitting, setCertRequestSubmitting] = useState(false)
  const [certRequestError, setCertRequestError] = useState('')
  const [serverNames, setServerNames] = useState<string[]>([])
  const [selectedNames, setSelectedNames] = useState<string[]>([])
  const [acmeUsers, setAcmeUsers] = useState<{ id: number; email: string; description?: string; providerCode?: string }[]>([])
  const [acmeUserId, setAcmeUserId] = useState('')
  const [userEmail, setUserEmail] = useState('')
  const [asyncCreateCert, setAsyncCreateCert] = useState(false)
  const [providerCode, setProviderCode] = useState('letsencrypt')
  const [providers, setProviders] = useState<{ code: string; name: string }[]>([])

  const reloadCerts = useCallback(() => {
    if (!isHTTPS) return
    api
      .get<PagedResult<{ id: number; name: string; dnsNames?: string[] }>>('/servers/certs', { page: 1, size: 200, type: 'available' })
      .then((res) => setCerts(res.items))
      .catch(() => {})
  }, [isHTTPS])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/servers/${serverId}/settings/${isHTTPS ? 'https' : 'http'}`)
      if (isHTTPS) {
        const https = parseObject(data.https)
        const policy = parseObject(data.sslPolicy)
        if (!data.sslPolicy) {
          policy.http2Enabled = true
          policy.minVersion = 'TLS 1.2'
        }
        setConfig({ https, sslPolicy: policy })
      } else {
        const http = parseObject(data.http)
        const redirect = parseObject(data.redirectToHTTPS)
        setConfig({ http, redirectToHTTPS: redirect })
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载协议设置失败')
    } finally {
      setLoading(false)
    }
  }, [serverId, isHTTPS])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    reloadCerts()
  }, [reloadCerts])

  async function openCertRequest() {
    setCertRequestOpen(true)
    setCertRequestLoading(true)
    setCertRequestError('')
    try {
      const data = await api.get<{
        serverNames: string[]
        users: { id: number; email: string; description?: string; providerCode?: string }[]
        providers: { code: string; name: string }[]
      }>(`/servers/${serverId}/https/cert-request`)
      setServerNames(data.serverNames ?? [])
      setSelectedNames(data.serverNames ?? [])
      setAcmeUsers(data.users ?? [])
      setProviders(data.providers ?? [])
      setAcmeUserId(data.users?.[0] ? String(data.users[0].id) : '')
      setUserEmail(data.users?.length ? '' : '')
      setProviderCode(data.providers?.[0]?.code || 'letsencrypt')
    } catch (err) {
      setCertRequestError(err instanceof ApiError ? err.message : '加载证书申请选项失败')
    } finally {
      setCertRequestLoading(false)
    }
  }

  async function submitCertRequest() {
    setCertRequestSubmitting(true)
    setCertRequestError('')
    try {
      const res = await api.post<{ ok: boolean; async: boolean; certRef?: { isOn: boolean; certId: number } }>(
        `/servers/${serverId}/https/cert-request`,
        {
          serverNames: selectedNames,
          userId: Number(acmeUserId) || 0,
          userEmail,
          asyncCreateCert,
          providerCode,
        },
      )
      if (!res.async && res.certRef) {
        setConfig((prev) => {
          const policy = parseObject(prev.sslPolicy)
          const certRefs = Array.isArray(policy.certRefs) ? (policy.certRefs as JsonObject[]) : []
          return { ...prev, sslPolicy: { ...policy, certRefs: [...certRefs, res.certRef] } }
        })
        setNotice('免费证书申请成功，已自动选中，保存 HTTPS 设置后生效')
      } else {
        setNotice('已创建异步证书申请任务，可在 ACME 任务中查看进度')
      }
      setCertRequestOpen(false)
      reloadCerts()
    } catch (err) {
      setCertRequestError(err instanceof ApiError ? err.message : '申请证书失败')
    } finally {
      setCertRequestSubmitting(false)
    }
  }

  if (loading) return <LoadingState />

  if (!isHTTPS) {
    const http = parseObject(config.http)
    const redirect = parseObject(config.redirectToHTTPS)
    const listen = (Array.isArray(http.listen) ? http.listen : []) as ListenAddress[]
    function changeHttp(nextHttp: JsonObject) {
      setConfig((prev) => ({ ...prev, http: nextHttp }))
    }
    function changeRedirect(nextRedirect: JsonObject) {
      setConfig((prev) => ({ ...prev, redirectToHTTPS: nextRedirect }))
    }
    async function save() {
      setSaving(true)
      setError('')
      setNotice('')
      try {
        await api.put(`/servers/${serverId}/settings/http`, config)
        setNotice('保存成功')
        void load()
      } catch (err) {
        setError(err instanceof ApiError ? err.message : '保存失败')
      } finally {
        setSaving(false)
      }
    }
    return (
      <div className="flex flex-col gap-5">
        <Text variant="heading" size="lg" as="h2">
          HTTP
        </Text>
        {error && <ErrorBanner message={error} onRetry={load} />}
        {notice && <SuccessBanner message={notice} />}
        <div className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
          <Switch label="启用HTTP" checked={Boolean(http.isOn)} onCheckedChange={(v) => changeHttp({ ...http, isOn: v, listen })} />
          <ListenAddressEditor
            label="绑定端口"
            protocol="http"
            value={listen}
            defaultPort="80"
            onChange={(next) => changeHttp({ ...http, listen: next })}
          />
          <Switch
            label="强制跳转到 HTTPS"
            checked={Boolean(redirect.isOn)}
            onCheckedChange={(v) => changeRedirect({ ...redirect, isOn: v })}
          />
          {Boolean(redirect.isOn) && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="跳转状态码（0 为默认 307）"
                  type="number"
                  value={String(redirect.status ?? 0)}
                  onChange={(e) => changeRedirect({ ...redirect, status: Number(e.target.value) || 0 })}
                />
                <Input
                  label="目标 Host（可选）"
                  value={String(redirect.host ?? '')}
                  onChange={(e) => changeRedirect({ ...redirect, host: e.target.value })}
                />
                <Input
                  label="目标端口（可选）"
                  type="number"
                  value={String(redirect.port ?? '')}
                  onChange={(e) => changeRedirect({ ...redirect, port: Number(e.target.value) || 0 })}
                />
              </div>
              <Textarea
                label="仅跳转域名（每行一个，可选）"
                rows={2}
                value={Array.isArray(redirect.onlyDomains) ? (redirect.onlyDomains as string[]).join('\n') : ''}
                onChange={(e) =>
                  changeRedirect({
                    ...redirect,
                    onlyDomains: e.target.value
                      .split(/[\n,]+/)
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
              <Textarea
                label="排除域名（每行一个，可选）"
                rows={2}
                value={Array.isArray(redirect.exceptDomains) ? (redirect.exceptDomains as string[]).join('\n') : ''}
                onChange={(e) =>
                  changeRedirect({
                    ...redirect,
                    exceptDomains: e.target.value
                      .split(/[\n,]+/)
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
            </>
          )}
          <ConfigForm value={config} onChange={setConfig} fields={[]} />
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const https = parseObject(config.https)
  const policy = parseObject(config.sslPolicy)
  const listen = (Array.isArray(https.listen) ? https.listen : []) as ListenAddress[]
  const certRefs = Array.isArray(policy.certRefs)
    ? (policy.certRefs as JsonObject[])
    : Array.isArray(policy.certs)
      ? (policy.certs as JsonObject[]).map((c) => ({ isOn: true, certId: c.id ?? 0 }))
      : []
  const selectedCertIds = certRefs
    .filter((r) => r.isOn !== false)
    .map((r) => Number(r.certId ?? 0))
    .filter((id) => id > 0)

  function changeHttps(nextHttps: JsonObject) {
    setConfig((prev) => ({ ...prev, https: nextHttps }))
  }
  function changePolicy(nextPolicy: JsonObject) {
    setConfig((prev) => ({ ...prev, sslPolicy: nextPolicy }))
  }
  function toggleCert(certId: number, checked: boolean) {
    const next = checked ? [...new Set([...selectedCertIds, certId])] : selectedCertIds.filter((id) => id !== certId)
    changePolicy({ ...policy, certRefs: next.map((id) => ({ isOn: true, certId: id })) })
  }
  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/${serverId}/settings/https`, config)
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        HTTPS
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
        <Switch label="启用HTTPS" checked={Boolean(https.isOn)} onCheckedChange={(v) => changeHttps({ ...https, isOn: v, listen })} />
        <ListenAddressEditor
          label="绑定端口"
          protocol="https"
          value={listen}
          defaultPort="443"
          onChange={(next) => changeHttps({ ...https, listen: next })}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="TLS最低版本"
            value={String(policy.minVersion || 'TLS 1.2')}
            onValueChange={(v) => changePolicy({ ...policy, minVersion: String(v ?? 'TLS 1.2') })}
            items={[
              { value: 'TLS 1.0', label: 'TLS 1.0' },
              { value: 'TLS 1.1', label: 'TLS 1.1' },
              { value: 'TLS 1.2', label: 'TLS 1.2' },
              { value: 'TLS 1.3', label: 'TLS 1.3' },
            ]}
          />
          <div className="flex flex-col justify-end gap-2">
            <Switch label="启用HTTP/2" checked={Boolean(policy.http2Enabled)} onCheckedChange={(v) => changePolicy({ ...policy, http2Enabled: v })} />
            <Switch label="开启HTTP/3" checked={Boolean(policy.http3Enabled)} onCheckedChange={(v) => changePolicy({ ...policy, http3Enabled: v })} />
          </div>
        </div>
        <Switch label="OCSP Stapling" checked={Boolean(policy.ocspIsOn)} onCheckedChange={(v) => changePolicy({ ...policy, ocspIsOn: v })} />
        <ConfigForm
          value={policy}
          onChange={changePolicy}
          fields={[
            {
              path: 'clientAuthType',
              label: '客户端证书认证',
              type: 'select',
              options: [
                { value: '0', label: '不要求' },
                { value: '1', label: '可选' },
                { value: '2', label: '必须' },
              ],
            },
            { path: 'cipherSuitesIsOn', label: '自定义加密套件', type: 'switch', description: '点击可选套件添加。' },
            { path: 'cipherSuites', label: '加密算法套件（CipherSuites）', type: 'stringList' },
            { path: 'hsts', label: 'HSTS配置', type: 'json', rows: 5 },
            { path: 'clientCARefs', label: '客户端认证CA证书', type: 'json', rows: 4, description: '用来校验客户端证书以增强安全性，通常不需要设置。' },
          ]}
          jsonRows={6}
        />
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Text size="sm">设置证书</Text>
            <Button variant="secondary" size="sm" onClick={() => void openCertRequest()}>
              申请免费证书
            </Button>
          </div>
          {certs.length === 0 ? (
            <Text variant="secondary" size="sm">
              暂无可用证书
            </Text>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {certs.map((cert) => (
                <Checkbox
                  key={cert.id}
                  label={cert.name}
                  checked={selectedCertIds.includes(cert.id)}
                  onCheckedChange={(checked) => toggleCert(cert.id, checked === true)}
                />
              ))}
            </div>
          )}
        </div>
        <ConfigForm value={config} onChange={setConfig} fields={[]} />
        <div>
          <Button variant="primary" loading={saving} onClick={save}>
            保存
          </Button>
        </div>
      </div>
      <FormDialog
        open={certRequestOpen}
        onOpenChange={setCertRequestOpen}
        title="申请免费证书"
        loading={certRequestSubmitting}
        onSubmit={() => void submitCertRequest()}
      >
        {certRequestError && <ErrorBanner message={certRequestError} />}
        {certRequestLoading ? (
          <LoadingState />
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <Text size="sm">证书包含的域名 *</Text>
              {serverNames.length === 0 ? (
                <Text variant="secondary" size="sm">
                  暂无可申请证书的域名
                </Text>
              ) : (
                <div className="flex max-h-40 flex-col gap-2 overflow-y-auto">
                  {serverNames.map((name) => (
                    <Checkbox
                      key={name}
                      label={name}
                      checked={selectedNames.includes(name)}
                      onCheckedChange={(checked) =>
                        setSelectedNames((prev) =>
                          checked === true ? [...new Set([...prev, name])] : prev.filter((item) => item !== name),
                        )
                      }
                    />
                  ))}
                </div>
              )}
            </div>
            <Select
              label="证书用户"
              value={acmeUserId}
              onValueChange={(v) => setAcmeUserId(String(v ?? ''))}
              items={[
                { value: '', label: '新用户（填写邮箱）' },
                ...acmeUsers.map((user) => ({
                  value: String(user.id),
                  label: `${user.email}${user.description ? ` (${user.description})` : ''}`,
                })),
              ]}
            />
            {!acmeUserId && (
              <Input
                label="用户邮箱 *"
                type="email"
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
              />
            )}
            <Switch label="异步申请证书" checked={asyncCreateCert} onCheckedChange={setAsyncCreateCert} />
            {asyncCreateCert && (
              <Select
                label="证书类型"
                value={providerCode}
                onValueChange={(v) => setProviderCode(String(v ?? 'letsencrypt'))}
                items={
                  providers.length > 0
                    ? providers.map((provider) => ({ value: provider.code, label: provider.name }))
                    : [{ value: 'letsencrypt', label: "Let's Encrypt" }]
                }
              />
            )}
          </>
        )}
      </FormDialog>
    </div>
  )
}


function ServerDNSSection() {
  const { serverId } = useServerSite()
  const [config, setConfig] = useState<JsonObject>({ dnsName: '', supportCNAME: false })
  const [domainName, setDomainName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/servers/${serverId}/settings/dns`)
      setConfig({ dnsName: data.dnsName ?? '', supportCNAME: Boolean(data.supportCNAME) })
      setDomainName(String(data.domainName ?? ''))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 DNS设置失败')
    } finally {
      setLoading(false)
    }
  }, [serverId])

  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/${serverId}/settings/dns`, config)
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function regenerateCNAME() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/servers/${serverId}/dns/regenerate-cname`)
      setNotice('CNAME 已重新生成')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '重新生成 CNAME 失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        DNS
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {domainName && (
        <Text variant="secondary" size="sm">
          DNS域名: {domainName}
        </Text>
      )}
      <div className="max-w-xl border-t border-kumo-line pt-5">
        <ConfigForm
          value={config}
          onChange={setConfig}
          fields={[
            { path: 'dnsName', label: 'DNS子域名' },
            { path: 'supportCNAME', label: '支持 CNAME 访问', type: 'switch' },
          ]}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" loading={saving} onClick={save}>
          保存
        </Button>
        <Button variant="secondary" loading={saving} onClick={() => void regenerateCNAME()}>
          重新生成 CNAME
        </Button>
      </div>
    </div>
  )
}

function ReverseProxySection() {
  const { serverId, reload } = useServerSite()
  const [ref, setRef] = useState<JsonObject>({})
  const [config, setConfig] = useState<JsonObject>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<JsonObject>(`/servers/${serverId}/settings/reverseProxy`)
      setRef(parseObject(res.reverseProxyRef))
      setConfig(parseObject(res.reverseProxy))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载反向代理设置失败')
    } finally {
      setLoading(false)
    }
  }, [serverId])

  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/${serverId}/settings/reverseProxy`, { reverseProxyRef: ref, reverseProxy: config })
      setNotice('保存成功')
      void load()
      void reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />
  const scheduling = parseObject(config.scheduling)
  return (
    <div className="flex flex-col gap-6">
      <Text variant="heading" size="lg" as="h2">
        源站
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      <ReverseProxyOriginsEditor reverseProxyId={Number(config.id) || 0} protocol="http" />

      <div className="flex flex-col gap-4 border-t border-kumo-line pt-5">
        <Text variant="heading" as="h3">
          反向代理设置
        </Text>
        <Switch label="启用反向代理" checked={Boolean(ref.isOn)} onCheckedChange={(v) => setRef({ ...ref, isOn: v })} />
        <ConfigForm
          value={config}
          onChange={setConfig}
          fields={[
            {
              path: 'requestHostType',
              label: '回源 Host 类型',
              type: 'select',
              options: [
                { value: '0', label: '使用当前请求 Host' },
                { value: '1', label: '使用源站 Host' },
                { value: '2', label: '自定义 Host' },
              ],
            },
            { path: 'requestHost', label: '自定义回源 Host' },
            { path: 'requestHostExcludingPort', label: '回源 Host 不含端口', type: 'switch' },
            { path: 'requestURI', label: '回源 URI' },
            { path: 'stripPrefix', label: '去除路径前缀' },
            {
              path: 'scheduling.code',
              label: '调度算法',
              type: 'select',
              options: [
                { value: 'random', label: '随机' },
                { value: 'roundRobin', label: '轮询' },
                { value: 'hash', label: 'Hash' },
                { value: 'sticky', label: 'Sticky' },
              ],
            },
            { path: 'scheduling.options.key', label: 'Hash 计算变量', placeholder: '${remoteAddr}' },
            {
              path: 'scheduling.options.type',
              label: 'Sticky 类型',
              type: 'select',
              options: [
                { value: 'cookie', label: 'Cookie' },
                { value: 'argument', label: 'URL 参数' },
                { value: 'header', label: 'Header' },
              ],
            },
            { path: 'scheduling.options.param', label: 'Sticky 参数名' },
            ...(String(scheduling.code || '') === 'sticky' || !scheduling.code
              ? []
              : []),
            { path: 'autoFlush', label: '自动刷新缓冲区', type: 'switch' },
            { path: 'followRedirects', label: '回源跟随重定向', type: 'switch' },
            { path: 'retry50X', label: '50x 重试', type: 'switch' },
            { path: 'retry40X', label: '40x 重试', type: 'switch' },
            { path: 'maxFails', label: '最多失败次数', type: 'number' },
            { path: 'maxConns', label: '最大并发连接数', type: 'number' },
            { path: 'maxIdleConns', label: '最大空闲连接数', type: 'number' },
            { path: 'connTimeout.count', label: '连接超时时间', type: 'number' },
            { path: 'readTimeout.count', label: '读取超时时间', type: 'number' },
            { path: 'idleTimeout.count', label: '空闲连接超时时间', type: 'number' },
            { path: 'addHeaders', label: '附加请求头', type: 'stringList' },
          ]}
        />
        <div>
          <Button variant="primary" loading={saving} onClick={save}>
            保存
          </Button>
        </div>
      </div>
    </div>
  )
}

function LocationsSection() {
  const { serverId } = useServerSite()
  const navigate = useNavigate()
  const [items, setItems] = useState<JsonObject[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [pattern, setPattern] = useState('/')
  const [patternType, setPatternType] = useState('1')
  const [description, setDescription] = useState('')
  const [isBreak, setIsBreak] = useState(false)
  const [caseInsensitive, setCaseInsensitive] = useState(false)
  const [reverse, setReverse] = useState(false)
  const [domains, setDomains] = useState('')
  const [conds, setConds] = useState<RequestCondsConfig>({ isOn: true, connector: 'or', groups: [] })
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<{ locations?: JsonObject[] }>(`/servers/${serverId}/locations`)
      setItems(Array.isArray(res.locations) ? res.locations : [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载路由规则失败')
    } finally {
      setLoading(false)
    }
  }, [serverId])

  useEffect(() => {
    void load()
  }, [load])

  async function create() {
    setSaving(true)
    setError('')
    try {
      await api.post(`/servers/${serverId}/locations`, {
        name,
        pattern,
        patternType: Number(patternType) || 1,
        description,
        isBreak,
        isCaseInsensitive: caseInsensitive,
        isReverse: reverse,
        conds,
        domains: domains
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
      })
      setOpen(false)
      setName('')
      setPattern('/')
      setDescription('')
      setDomains('')
      setConds({ isOn: true, connector: 'or', groups: [] })
      setNotice('路由规则已创建')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建路由规则失败')
    } finally {
      setSaving(false)
    }
  }
  async function remove() {
    if (deleteTarget === null) return
    setSaving(true)
    try {
      await api.delete(`/servers/${serverId}/locations/${deleteTarget}`)
      setDeleteTarget(null)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除路由规则失败')
    } finally {
      setSaving(false)
    }
  }
  async function moveLocation(index: number, delta: number) {
    const target = index + delta
    if (target < 0 || target >= items.length) return
    const next = [...items]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    setItems(next)
    try {
      await api.post(`/servers/${serverId}/locations/sort`, { locationIds: next.map((item) => Number(item.id)) })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存排序失败')
      void load()
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <Text variant="heading" size="lg" as="h2">
          路由规则
        </Text>
        <Button variant="secondary" size="sm" icon={PlusIcon} onClick={() => setOpen(true)}>
          添加规则
        </Button>
      </div>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <Text variant="secondary" size="sm">
          尚未配置路由规则
        </Text>
      ) : (
        <div className="border-t border-kumo-line pt-4">
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>名称</Table.Head>
                <Table.Head>匹配规则</Table.Head>
                <Table.Head>状态</Table.Head>
                <Table.Head className="w-28">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {items.map((item, index) => {
                const id = Number(item.id)
                return (
                  <Table.Row
                    key={id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/servers/${serverId}/locations/${id}/settings/basic`)}
                  >
                    <Table.Cell>{String(item.name || '-')}</Table.Cell>
                    <Table.Cell>
                      <Text size="sm">{String(item.pattern || '-')}</Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Badge variant={item.isOn === false ? 'secondary' : 'success'}>
                        {item.isOn === false ? '停用' : '启用'}
                      </Badge>
                    </Table.Cell>
                    <Table.Cell onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" disabled={index === 0} onClick={() => void moveLocation(index, -1)}>
                          上移
                        </Button>
                        <Button variant="ghost" size="sm" disabled={index === items.length - 1} onClick={() => void moveLocation(index, 1)}>
                          下移
                        </Button>
                        <IconActionButton
                          label="设置路由规则"
                          icon={PencilSimpleIcon}
                          onClick={() => navigate(`/servers/${serverId}/locations/${id}/settings/basic`)}
                        />
                        <IconActionButton label="删除路由规则" icon={TrashIcon} onClick={() => setDeleteTarget(id)} />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                )
              })}
            </Table.Body>
          </Table>
        </div>
      )}

      <FormDialog open={open} onOpenChange={setOpen} title="添加路由规则" loading={saving} onSubmit={create}>
        <Input label="名称" value={name} onChange={(e) => setName(e.target.value)} />
        <Select
          label="匹配类型"
          value={patternType}
          onValueChange={(v) => setPatternType(String(v ?? '1'))}
          items={[
            { value: '1', label: '匹配前缀' },
            { value: '2', label: '精准匹配' },
            { value: '3', label: '正则表达式匹配' },
            { value: '4', label: '匹配后缀' },
          ]}
        />
        <Input label="匹配路径 *" value={pattern} onChange={(e) => setPattern(e.target.value)} />
        <Input label="描述" value={description} onChange={(e) => setDescription(e.target.value)} />
        <Textarea
          label="限定域名（每行一个，可选）"
          rows={3}
          value={domains}
          onChange={(e) => setDomains(e.target.value)}
        />
        <Switch label="忽略大小写" checked={caseInsensitive} onCheckedChange={setCaseInsensitive} />
        <Switch label="反向匹配" checked={reverse} onCheckedChange={setReverse} />
        <Switch label="匹配后终止向下匹配" checked={isBreak} onCheckedChange={setIsBreak} />
        <div className="flex flex-col gap-3 border-t border-kumo-line pt-3">
          <Text variant="heading" as="h3">
            匹配条件
          </Text>
          <CondsEditor value={conds} onChange={setConds} />
        </div>
      </FormDialog>
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除路由规则"
        description="确定要删除该路由规则吗？"
        confirmText="删除"
        loading={saving}
        onConfirm={remove}
      />
    </div>
  )
}

function DeleteSection() {
  const { serverId, server } = useServerSite()
  const navigate = useNavigate()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    setSaving(true)
    setError('')
    try {
      await api.delete(`/servers/${serverId}`)
      navigate('/servers', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除网站失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        删除网站
      </Text>
      {error && <ErrorBanner message={error} />}
      <Text variant="secondary" size="sm">
        删除后该网站的所有配置将被移除，此操作不可恢复
      </Text>
      <div className="border-t border-kumo-line pt-5">
        <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
          删除网站「{server.name}」
        </Button>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="删除网站"
        description={`确定要删除网站「${server.name}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={remove}
      />
    </div>
  )
}

export function ServerSettingsPage() {
  const params = useParams()
  const section = params.sub ? 'compression' : params.section || 'basic'
  return <SectionsPage section={section} />
}
