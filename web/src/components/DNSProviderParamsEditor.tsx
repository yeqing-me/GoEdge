import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Text } from '@cloudflare/kumo/components/text'
import type { ReactNode } from 'react'

type Params = Record<string, unknown>

interface FieldDef {
  key: string
  label: string
  password?: boolean
  placeholder?: string
  description?: string
}

const MASK_WARNING = '为了安全起见，此项数据保存后将不允许在界面查看完整明文，为避免忘记，请自行记录原始数据。'

function withMaskWarning(text: string): string {
  return `${text}${MASK_WARNING}`
}

function FieldWrap({ description, children }: { description?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      {children}
      {description && (
        <Text variant="secondary" size="xs">
          {description}
        </Text>
      )}
    </div>
  )
}

interface VendorDef {
  fields: FieldDef[]
}

const VENDORS: Record<string, VendorDef> = {
  dnspod: {
    fields: [
      { key: 'apiType', label: '密钥类型' },
      { key: 'accessKeyId', label: 'SecretId', description: '在DNSPod控制台“账号中心--API密钥”中获取。' },
      { key: 'accessKeySecret', label: 'SecretKey', password: true, description: withMaskWarning('在DNSPod控制台“账号中心--API密钥”中获取。') },
      { key: 'id', label: '密钥 ID', description: '在DNSPod控制台“账号中心--API密钥--DNSPod Token”中获取。' },
      { key: 'token', label: '密钥 Token', password: true, description: withMaskWarning('在DNSPod控制台“账号中心--API密钥--DNSPod Token”中获取。') },
    ],
  },
  alidns: {
    fields: [
      { key: 'accessKeyId', label: 'AccessKeyId', description: '登录阿里云控制台 -- 在"访问控制"中创建和获取。' },
      { key: 'accessKeySecret', label: 'AccessKeySecret', password: true, description: withMaskWarning('登录阿里云控制台 -- 在"访问控制"中创建和获取。') },
      { key: 'regionId', label: '区域 ID（可选）', description: '阿里云产品所在区域代号，通常不需要填写。' },
    ],
  },
  huaweiDNS: {
    fields: [
      { key: 'accessKeyId', label: 'AccessKeyId', description: '登录华为云控制台 -- 在"我的凭证 -- 访问密钥"中创建和获取。' },
      { key: 'accessKeySecret', label: 'AccessKeySecret', password: true, description: withMaskWarning('登录华为云控制台 -- 在"我的凭证 -- 访问密钥"中创建和获取。') },
      { key: 'endpoint', label: '终端节点（可选）', description: '选填项。可以填写终端节点（Endpoint）区域代号或者域名，参考 https://developer.huaweicloud.com/endpoint?DNS（如果此链接失效，请到华为云开发者中心自行查找）。' },
    ],
  },
  cloudFlare: {
    fields: [
      { key: 'apiKey', label: 'API 密钥', password: true, description: withMaskWarning('在个人资料中的"API令牌"--"API密钥"--"Global API Key"中获取。') },
      { key: 'email', label: '账号邮箱', description: '登录账号使用的邮箱。' },
    ],
  },
  godaddy: {
    fields: [
      { key: 'key', label: 'Key', description: '可以在GoDaddy开发者中心创建，创建时Environment选择Production。' },
      { key: 'secret', label: 'Secret', password: true, description: MASK_WARNING },
    ],
  },
  cloudns: {
    fields: [
      { key: 'authId', label: '用户认证 ID', description: '和子用户认证ID二选一。可以在ClouDNS API设置页面添加。' },
      { key: 'subAuthId', label: '子用户认证 ID', description: '和用户认证ID二选一。可以在ClouDNS API设置页面添加。' },
      { key: 'authPassword', label: '认证密码', password: true, description: withMaskWarning('用户或者子用户的认证密码。') },
    ],
  },
  dnscom: {
    fields: [
      { key: 'key', label: 'API Key', description: '在DNS.COM控制台账号中心--API设置中创建和查看。' },
      { key: 'secret', label: 'API Secret', password: true, description: withMaskWarning('在DNS.COM控制台账号中心--API设置中创建和查看。') },
    ],
  },
  dnsla: {
    fields: [
      { key: 'apiId', label: 'API ID', description: '在DNS.LA控制台--账户信息中查看。' },
      { key: 'secret', label: 'API 密钥', password: true, description: withMaskWarning('在DNS.LA控制台--账户信息中查看。') },
    ],
  },
  volcEngine: {
    fields: [
      { key: 'accessKeyId', label: 'Access Key ID', description: '在火山引擎“访问控制--API访问密钥”中获取。' },
      { key: 'accessKeySecret', label: 'Secret Access Key', password: true, description: MASK_WARNING },
    ],
  },
  amazonRoute53: {
    fields: [
      { key: 'accessKeyId', label: 'Access Key ID' },
      { key: 'accessKeySecret', label: 'Secret Access Key', password: true, description: MASK_WARNING },
      { key: 'region', label: 'API 区域（可选）', description: '通常不需要填写。' },
    ],
  },
  azureDNS: {
    fields: [
      { key: 'subscriptionId', label: '订阅 ID (Subscription ID)', description: '可以在订阅（Subscriptions）服务中查看。' },
      { key: 'tenantId', label: '目录(租户) ID', description: '可以在应用注册（App registrations）中对应应用概述（Overview）中查看。' },
      { key: 'clientId', label: '应用程序(客户端) ID', description: '需要在应用注册（App registrations）中新注册应用程序获得。' },
      { key: 'clientSecret', label: '客户端密码值', password: true, description: withMaskWarning('可以在应用注册（App registrations）中对应应用的“证书和密码（Certificates & secrets）”--“客户端密码（Client secrets）”中创建和查看。') },
      { key: 'resourceGroupName', label: '资源组名称', description: '权限设置帮助：你需要在对应资源组（Resource group）-- 访问控制（Access control (IAM)）-- 角色分配（Role assignments）中添加一个角色分配（Role assignment），其中作业职能角色（Job function roles）为"DNS 区域参与者(DNS Zone Contributor)"，成员（Members）为应用注册（App registrations）中的应用程序（application）（有时需要在选择成员（select members）界面搜索应用程序（application）名称才能看到）。' },
    ],
  },
  bunnyNet: {
    fields: [{ key: 'apiKey', label: 'API 密钥', password: true, description: withMaskWarning('在“Edit account details" -- "API Key"中获取。') }],
  },
  edgeDNSAPI: {
    fields: [
      { key: 'host', label: 'API 地址' },
      { key: 'role', label: 'AccessKey 类型' },
      { key: 'accessKeyId', label: 'AccessKey ID' },
      { key: 'accessKeySecret', label: 'AccessKey 密钥', password: true, description: MASK_WARNING },
    ],
  },
  customHTTP: {
    fields: [
      { key: 'url', label: 'HTTP URL', description: 'HTTP URL完整地址，DNS所有操作都会以POST的方式转发到此地址。' },
      { key: 'secret', label: '私钥', description: '通讯用的私钥，转发请求时会在Header中加入相关信息，方便开发者校验请求是否合法。' },
    ],
  },
}

export function validateDNSProviderParams(type: string, params: Params): string {
  const val = (key: string) => String(params[key] ?? '').trim()
  if (type === 'dnspod') {
    if (!val('apiType')) return '请选择 DNSPod 密钥类型'
    if (val('apiType') === 'tencentDNS') {
      if (!val('accessKeyId')) return '请输入 SecretId'
      if (!val('accessKeySecret')) return '请输入 SecretKey'
    } else if (!val('id') || !val('token')) return '请输入密钥 ID 和 Token'
    return ''
  }
  if (type === 'alidns' && (!val('accessKeyId') || !val('accessKeySecret'))) return '请输入阿里云 AccessKeyId 和 AccessKeySecret'
  if (type === 'huaweiDNS' && (!val('accessKeyId') || !val('accessKeySecret'))) return '请输入华为云 AccessKeyId 和 AccessKeySecret'
  if (type === 'cloudFlare') {
    if (!val('apiKey')) return '请输入 CloudFlare API 密钥'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val('email'))) return '请输入正确格式的账号邮箱'
    return ''
  }
  if (type === 'edgeDNSAPI' && (!val('host') || !val('role') || !val('accessKeyId') || !val('accessKeySecret'))) return '请完整填写 EdgeDNS API 配置'
  if (type === 'customHTTP') {
    if (!/^https?:\/\//i.test(val('url'))) return 'URL 必须以 http:// 或 https:// 开头'
    if (!val('secret')) return '请输入私钥'
    return ''
  }
  if (type === 'dnsla' && (!val('apiId') || !val('secret'))) return '请输入 DNS.LA API ID 和密钥'
  if (type === 'cloudns' && (!val('authPassword') || (!val('authId') && !val('subAuthId')))) return '请填写认证 ID 和认证密码'
  if (type === 'godaddy' && (!val('key') || !val('secret'))) return '请输入 GoDaddy Key 和 Secret'
  if (type === 'dnscom' && (!val('key') || !val('secret'))) return '请输入 DNS.COM API Key 和 Secret'
  if (type === 'volcEngine' && (!val('accessKeyId') || !val('accessKeySecret'))) return '请输入火山引擎 Access Key'
  if (type === 'amazonRoute53' && (!val('accessKeyId') || !val('accessKeySecret'))) return '请输入 Route 53 Access Key'
  if (type === 'azureDNS' && (!val('subscriptionId') || !val('tenantId') || !val('clientId') || !val('clientSecret') || !val('resourceGroupName'))) return '请完整填写 Azure DNS 配置'
  if (type === 'bunnyNet' && !val('apiKey')) return '请输入 bunny.net API 密钥'
  return ''
}

interface DNSProviderParamsEditorProps {
  type: string
  value: Params
  onChange: (value: Params) => void
}

export function DNSProviderParamsEditor({ type, value, onChange }: DNSProviderParamsEditorProps) {
  const set = (key: string, v: unknown) => onChange({ ...value, [key]: v })
  const fieldValue = (key: string) => String(value[key] ?? '')

  if (type === 'dnspod') {
    const apiType = String(value.apiType || 'tencentDNS')
    return (
      <div className="flex flex-col gap-3">
        <Select
          label="密钥类型"
          value={apiType}
          onValueChange={(v) => set('apiType', String(v ?? 'tencentDNS'))}
          items={[
            { value: 'tencentDNS', label: '腾讯云 API 密钥' },
            { value: 'dnsPodToken', label: 'DNSPod Token' },
          ]}
        />
        {apiType === 'tencentDNS' ? (
          <>
            <FieldWrap description="在DNSPod控制台“账号中心--API密钥”中获取。">
              <Input label="SecretId *" value={fieldValue('accessKeyId')} onChange={(e) => set('accessKeyId', e.target.value)} />
            </FieldWrap>
            <FieldWrap description={withMaskWarning('在DNSPod控制台“账号中心--API密钥”中获取。')}>
              <Input label="SecretKey *" type="password" value={fieldValue('accessKeySecret')} onChange={(e) => set('accessKeySecret', e.target.value)} />
            </FieldWrap>
          </>
        ) : (
          <>
            <FieldWrap description="在DNSPod控制台“账号中心--API密钥--DNSPod Token”中获取。">
              <Input label="密钥 ID *" value={fieldValue('id')} onChange={(e) => set('id', e.target.value)} />
            </FieldWrap>
            <FieldWrap description={withMaskWarning('在DNSPod控制台“账号中心--API密钥--DNSPod Token”中获取。')}>
              <Input label="密钥 Token *" value={fieldValue('token')} onChange={(e) => set('token', e.target.value)} />
            </FieldWrap>
            <Select
              label="区域"
              value={fieldValue('region')}
              onValueChange={(v) => set('region', String(v ?? ''))}
              items={[
                { value: '', label: '中国站' },
                { value: 'international', label: '国际站' },
              ]}
            />
          </>
        )}
      </div>
    )
  }

  const vendor = VENDORS[type]
  if (!vendor) {
    return (
      <div className="flex flex-col gap-2">
        {Object.entries(value).map(([key, val]) => (
          <Input
            key={key}
            label={key}
            value={String(val ?? '')}
            onChange={(e) => set(key, e.target.value)}
          />
        ))}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      {vendor.fields.map((field) => {
        if (type === 'edgeDNSAPI' && field.key === 'role') {
          return (
            <FieldWrap key={field.key} description={field.description}>
              <Select
                label={field.label}
                value={fieldValue(field.key) || 'user'}
                onValueChange={(v) => set(field.key, String(v ?? 'user'))}
                items={[
                  { value: 'user', label: '平台用户' },
                  { value: 'admin', label: '管理员' },
                ]}
              />
            </FieldWrap>
          )
        }
        return (
          <FieldWrap key={field.key} description={field.description}>
            <Input
              label={field.label}
              type={field.password ? 'password' : 'text'}
              value={fieldValue(field.key)}
              onChange={(e) => set(field.key, e.target.value)}
            />
          </FieldWrap>
        )
      })}
    </div>
  )
}
