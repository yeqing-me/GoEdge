import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'

type Params = Record<string, unknown>

interface FieldDef {
  key: string
  label: string
  password?: boolean
  placeholder?: string
}

interface VendorDef {
  fields: FieldDef[]
}

const VENDORS: Record<string, VendorDef> = {
  dnspod: {
    fields: [
      { key: 'apiType', label: '密钥类型' },
      { key: 'accessKeyId', label: 'SecretId' },
      { key: 'accessKeySecret', label: 'SecretKey', password: true },
      { key: 'id', label: '密钥 ID' },
      { key: 'token', label: '密钥 Token', password: true },
    ],
  },
  alidns: {
    fields: [
      { key: 'accessKeyId', label: 'AccessKeyId' },
      { key: 'accessKeySecret', label: 'AccessKeySecret', password: true },
      { key: 'regionId', label: '区域 ID（可选）' },
    ],
  },
  huaweiDNS: {
    fields: [
      { key: 'accessKeyId', label: 'AccessKeyId' },
      { key: 'accessKeySecret', label: 'AccessKeySecret', password: true },
      { key: 'endpoint', label: '终端节点（可选）' },
    ],
  },
  cloudFlare: {
    fields: [
      { key: 'apiKey', label: 'API 密钥', password: true },
      { key: 'email', label: '账号邮箱' },
    ],
  },
  godaddy: {
    fields: [
      { key: 'key', label: 'Key' },
      { key: 'secret', label: 'Secret', password: true },
    ],
  },
  cloudns: {
    fields: [
      { key: 'authId', label: '用户认证 ID' },
      { key: 'subAuthId', label: '子用户认证 ID' },
      { key: 'authPassword', label: '认证密码', password: true },
    ],
  },
  dnscom: {
    fields: [
      { key: 'key', label: 'API Key' },
      { key: 'secret', label: 'API Secret', password: true },
    ],
  },
  dnsla: {
    fields: [
      { key: 'apiId', label: 'API ID' },
      { key: 'secret', label: 'API 密钥', password: true },
    ],
  },
  volcEngine: {
    fields: [
      { key: 'accessKeyId', label: 'Access Key ID' },
      { key: 'accessKeySecret', label: 'Secret Access Key', password: true },
    ],
  },
  amazonRoute53: {
    fields: [
      { key: 'accessKeyId', label: 'Access Key ID' },
      { key: 'accessKeySecret', label: 'Secret Access Key', password: true },
      { key: 'region', label: 'API 区域（可选）' },
    ],
  },
  azureDNS: {
    fields: [
      { key: 'subscriptionId', label: '订阅 ID (Subscription ID)' },
      { key: 'tenantId', label: '目录(租户) ID' },
      { key: 'clientId', label: '应用程序(客户端) ID' },
      { key: 'clientSecret', label: '客户端密码值', password: true },
      { key: 'resourceGroupName', label: '资源组名称' },
    ],
  },
  bunnyNet: {
    fields: [{ key: 'apiKey', label: 'API 密钥', password: true }],
  },
  edgeDNSAPI: {
    fields: [
      { key: 'host', label: 'API 地址' },
      { key: 'role', label: 'AccessKey 类型' },
      { key: 'accessKeyId', label: 'AccessKey ID' },
      { key: 'accessKeySecret', label: 'AccessKey 密钥', password: true },
    ],
  },
  customHTTP: {
    fields: [
      { key: 'url', label: 'HTTP URL' },
      { key: 'secret', label: '私钥' },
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
            <Input label="SecretId *" value={fieldValue('accessKeyId')} onChange={(e) => set('accessKeyId', e.target.value)} />
            <Input label="SecretKey *" type="password" value={fieldValue('accessKeySecret')} onChange={(e) => set('accessKeySecret', e.target.value)} />
          </>
        ) : (
          <>
            <Input label="密钥 ID *" value={fieldValue('id')} onChange={(e) => set('id', e.target.value)} />
            <Input label="密钥 Token *" value={fieldValue('token')} onChange={(e) => set('token', e.target.value)} />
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
            <Select
              key={field.key}
              label={field.label}
              value={fieldValue(field.key) || 'user'}
              onValueChange={(v) => set(field.key, String(v ?? 'user'))}
              items={[
                { value: 'user', label: '平台用户' },
                { value: 'admin', label: '管理员' },
              ]}
            />
          )
        }
        return (
          <Input
            key={field.key}
            label={field.label}
            type={field.password ? 'password' : 'text'}
            value={fieldValue(field.key)}
            onChange={(e) => set(field.key, e.target.value)}
          />
        )
      })}
    </div>
  )
}
