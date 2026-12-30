import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { ClipboardText } from '@cloudflare/kumo/components/clipboard-text'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import {
  ListPlus as ListPlusIcon,
  Plus as PlusIcon,
  ShieldCheck as ShieldCheckIcon,
  Trash2 as TrashIcon,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { parseObject } from '@/components/ConfigForm'
import {
  ConfirmDialog,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  StatusBadge,
  SuccessBanner,
} from '@/components/common'
import { Table } from '@/components/common/Table'
import { useServerSite } from './ServerSiteLayout'

type JsonObject = Record<string, unknown>

interface CertItem {
  id: number
  name: string
  dnsNames?: string[]
}

interface DomainStatusItem {
  name: string
  status: 'ok' | 'error' | 'pending'
}

function certCoversDomain(cert: CertItem, domain: string) {
  const target = domain.toLowerCase()
  return (cert.dnsNames ?? []).some((raw) => {
    const name = raw.toLowerCase()
    if (name === target) return true
    if (name.startsWith('*.')) {
      const suffix = name.slice(1)
      return target.endsWith(suffix) && !target.slice(0, -suffix.length).includes('.')
    }
    return false
  })
}

function normalizeDomains(text: string) {
  return Array.from(
    new Set(
      text
        .split(/[\n,\s]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  )
}

export function ServerDomainsPage() {
  const { serverId, server, reload } = useServerSite()
  const navigate = useNavigate()
  const base = `/servers/${serverId}`
  const domains = server.domains ?? []
  const cname = server.cname || server.dnsName || ''

  const [tab, setTab] = useState('domains')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [certs, setCerts] = useState<CertItem[]>([])
  const [httpsData, setHttpsData] = useState<JsonObject>({})
  const [dnsStatuses, setDnsStatuses] = useState<Record<string, DomainStatusItem['status']>>({})

  const [addOpen, setAddOpen] = useState(false)
  const [addDomainText, setAddDomainText] = useState('')
  const [batchAddOpen, setBatchAddOpen] = useState(false)
  const [batchDomainsText, setBatchDomainsText] = useState('')
  const [deleteDomain, setDeleteDomain] = useState<string | null>(null)
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false)

  const [bindDomain, setBindDomain] = useState<string | null>(null)
  const [bindCertId, setBindCertId] = useState('')

  const [certRequestOpen, setCertRequestOpen] = useState(false)
  const [certRequestLoading, setCertRequestLoading] = useState(false)
  const [certRequestSubmitting, setCertRequestSubmitting] = useState(false)
  const [certRequestError, setCertRequestError] = useState('')
  const [acmeUsers, setAcmeUsers] = useState<{ id: number; email: string; description?: string }[]>([])
  const [acmeUserId, setAcmeUserId] = useState('')
  const [userEmail, setUserEmail] = useState('')
  const [asyncCreateCert, setAsyncCreateCert] = useState(false)
  const [providerCode, setProviderCode] = useState('letsencrypt')
  const [providers, setProviders] = useState<{ code: string; name: string }[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [certRes, httpsRes, statusRes] = await Promise.all([
        api
          .get<PagedResult<CertItem>>('/servers/certs', { page: 1, size: 200 })
          .catch(() => ({ items: [], total: 0, page: 1, size: 200 }) as PagedResult<CertItem>),
        api.get<JsonObject>(`/servers/${serverId}/settings/https`).catch(() => ({}) as JsonObject),
        api
          .get<{ items: DomainStatusItem[] }>(`/servers/${serverId}/domains/status`)
          .catch(() => ({ items: [] }) as { items: DomainStatusItem[] }),
      ])
      setCerts(certRes.items ?? [])
      setHttpsData(httpsRes)
      const nextStatus: Record<string, DomainStatusItem['status']> = {}
      for (const item of statusRes.items ?? []) {
        nextStatus[item.name] = item.status
      }
      setDnsStatuses(nextStatus)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载域名信息失败')
    } finally {
      setLoading(false)
    }
  }, [serverId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    setSelected((prev) => prev.filter((domain) => domains.includes(domain)))
  }, [domains])

  const sslPolicy = parseObject(httpsData.sslPolicy)
  const certRefs = Array.isArray(sslPolicy.certRefs)
    ? (sslPolicy.certRefs as JsonObject[])
    : Array.isArray(sslPolicy.certs)
      ? (sslPolicy.certs as JsonObject[]).map((cert) => ({ isOn: true, certId: cert.id ?? 0 }))
      : []
  const boundCertIds = certRefs
    .filter((ref) => ref.isOn !== false)
    .map((ref) => Number(ref.certId ?? 0))
    .filter((id) => id > 0)
  const boundCerts = certs.filter((cert) => boundCertIds.includes(cert.id))

  function domainCert(domain: string) {
    return boundCerts.find((cert) => certCoversDomain(cert, domain))
  }

  async function saveDomains(nextDomains: string[], message: string) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/${serverId}/domains`, { domains: nextDomains })
      setNotice(message)
      await reload()
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存域名失败')
      throw err
    } finally {
      setSaving(false)
    }
  }

  async function submitAddDomain() {
    const additions = normalizeDomains(addDomainText).filter((domain) => !domains.includes(domain))
    if (additions.length === 0) {
      setError('请输入要添加的域名')
      return
    }
    try {
      await saveDomains([...domains, ...additions], '域名已添加')
      setAddOpen(false)
      setAddDomainText('')
    } catch {
      // 错误已由 saveDomains 设置
    }
  }

  async function submitBatchAdd() {
    const additions = normalizeDomains(batchDomainsText).filter((domain) => !domains.includes(domain))
    if (additions.length === 0) {
      setError('请输入要添加的域名')
      return
    }
    try {
      await saveDomains([...domains, ...additions], `已添加 ${additions.length} 个域名`)
      setBatchAddOpen(false)
      setBatchDomainsText('')
    } catch {
      // 错误已由 saveDomains 设置
    }
  }

  async function removeDomains(targets: string[]) {
    if (targets.length === 0) return
    try {
      await saveDomains(
        domains.filter((domain) => !targets.includes(domain)),
        targets.length > 1 ? `已删除 ${targets.length} 个域名` : '域名已删除',
      )
      setDeleteDomain(null)
      setBatchDeleteOpen(false)
      setSelected((prev) => prev.filter((domain) => !targets.includes(domain)))
    } catch {
      // 错误已由 saveDomains 设置
    }
  }

  async function addCertToHttps(certId: number) {
    const data = await api.get<JsonObject>(`/servers/${serverId}/settings/https`)
    const https = parseObject(data.https)
    const policy = parseObject(data.sslPolicy)
    if (!data.sslPolicy) {
      policy.http2Enabled = true
      policy.minVersion = 'TLS 1.2'
    }
    const currentRefs = Array.isArray(policy.certRefs)
      ? (policy.certRefs as JsonObject[])
      : Array.isArray(policy.certs)
        ? (policy.certs as JsonObject[]).map((cert) => ({ isOn: true, certId: cert.id ?? 0 }))
        : []
    const nextRefs = currentRefs.some((ref) => Number(ref.certId ?? 0) === certId)
      ? currentRefs
      : [...currentRefs, { isOn: true, certId }]
    await api.put(`/servers/${serverId}/settings/https`, {
      https,
      sslPolicy: { ...policy, certRefs: nextRefs },
    })
  }

  function openBind(domain: string) {
    const matched = certs.find((cert) => certCoversDomain(cert, domain)) ?? certs[0]
    setBindCertId(matched ? String(matched.id) : '')
    setBindDomain(domain)
  }

  async function submitBind() {
    const certId = Number(bindCertId)
    if (!certId) {
      setError('请选择要绑定的证书')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await addCertToHttps(certId)
      setBindDomain(null)
      setBindCertId('')
      setNotice('SSL证书已绑定')
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '绑定证书失败')
    } finally {
      setSaving(false)
    }
  }

  async function openCertRequest() {
    if (selected.length === 0) return
    setCertRequestOpen(true)
    setCertRequestLoading(true)
    setCertRequestError('')
    try {
      const data = await api.get<{
        users: { id: number; email: string; description?: string }[]
        providers: { code: string; name: string }[]
      }>(`/servers/${serverId}/https/cert-request`)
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
    if (selected.length === 0) return
    setCertRequestSubmitting(true)
    setCertRequestError('')
    try {
      const res = await api.post<{ ok: boolean; async: boolean; certRef?: JsonObject }>(
        `/servers/${serverId}/https/cert-request`,
        {
          serverNames: selected,
          userId: Number(acmeUserId) || 0,
          userEmail,
          asyncCreateCert,
          providerCode,
        },
      )
      if (!res.async && res.certRef) {
        await addCertToHttps(Number(res.certRef.certId ?? 0))
        setNotice('免费证书申请成功，已自动绑定')
      } else {
        setNotice('已创建异步证书申请任务，可在 ACME 任务中查看进度')
      }
      setCertRequestOpen(false)
      setSelected([])
      await load()
    } catch (err) {
      setCertRequestError(err instanceof ApiError ? err.message : '申请证书失败')
    } finally {
      setCertRequestSubmitting(false)
    }
  }

  if (loading) return <LoadingState />

  const allSelected = domains.length > 0 && selected.length === domains.length

  return (
    <div className="flex flex-col gap-5">
      {error && <ErrorBanner message={error} />}
      {notice && <SuccessBanner message={notice} />}

      <LayerCard className="p-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <Text variant="heading" as="h3">
              接入地址
            </Text>
            <Text variant="secondary" size="sm">
              到域名的 DNS服务商，为下面每个域名添加一条记录指向这个地址，解析生效后开始加速
            </Text>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="secondary">CNAME 记录</Badge>
            {cname ? (
              <div className="max-w-[260px]">
                <ClipboardText text={cname} size="sm" />
              </div>
            ) : (
              <Text variant="secondary" size="xs">
                -
              </Text>
            )}
            <Text variant="secondary" size="xs">
              {domains.length} 个域名
            </Text>
          </div>
        </div>
      </LayerCard>

      <Tabs className="w-fit max-w-full"
        variant="segmented"
        value={tab}
        onValueChange={setTab}
        tabs={[
          { value: 'domains', label: `域名 (${domains.length})` },
          { value: 'ports', label: '端口与协议' },
        ]}
      />

      {tab === 'domains' ? (
        <LayerCard>
          <div className="flex flex-wrap items-start justify-between gap-4 p-4">
            <div className="flex flex-col gap-1">
              <Text variant="heading" as="h3">
                域名列表
              </Text>
              <Text variant="secondary" size="sm">
                该站点已绑定的加速域名，可勾选多个域名批量申请证书、批量删除，或行内绑定已有证书
              </Text>
              <Text variant="secondary" size="xs">用户可以通过这些域名访问当前网站。</Text>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={TrashIcon}
                disabled={selected.length === 0}
                onClick={() => setBatchDeleteOpen(true)}
              >
                批量删除域名
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={ShieldCheckIcon}
                disabled={selected.length === 0}
                onClick={() => void openCertRequest()}
              >
                批量申请证书
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={ListPlusIcon}
                onClick={() => {
                  setBatchDomainsText('')
                  setBatchAddOpen(true)
                }}
              >
                批量添加域名
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={PlusIcon}
                onClick={() => {
                  setAddDomainText('')
                  setAddOpen(true)
                }}
              >
                添加域名
              </Button>
            </div>
          </div>

          {domains.length === 0 ? (
            <div className="px-4 pb-4">
              <Text variant="secondary" size="sm">
                暂未绑定域名
              </Text>
            </div>
          ) : (
            <Table bare className="min-w-[720px]">
              <Table.Header>
                <Table.Row>
                  <Table.Head className="w-10">
                    <Checkbox
                      aria-label="全选域名"
                      checked={allSelected}
                      onCheckedChange={(checked) => setSelected(checked === true ? [...domains] : [])}
                    />
                  </Table.Head>
                  <Table.Head>域名</Table.Head>
                  <Table.Head>SSL证书</Table.Head>
                  <Table.Head>DNS 生效状态</Table.Head>
                  <Table.Head className="w-24">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {domains.map((domain) => {
                  const cert = domainCert(domain)
                  const status = dnsStatuses[domain] ?? 'pending'
                  return (
                    <Table.Row key={domain}>
                      <Table.Cell>
                        <Checkbox
                          aria-label={`选择域名 ${domain}`}
                          checked={selected.includes(domain)}
                          onCheckedChange={(checked) =>
                            setSelected((prev) =>
                              checked === true
                                ? [...new Set([...prev, domain])]
                                : prev.filter((item) => item !== domain),
                            )
                          }
                        />
                      </Table.Cell>
                      <Table.Cell>
                        <span className="font-medium text-kumo-default">{domain}</span>
                      </Table.Cell>
                      <Table.Cell>
                        <div className="flex flex-wrap items-center gap-2">
                          {cert ? (
                            <>
                              <Badge variant="success">已启用</Badge>
                              <Text variant="secondary" size="xs">
                                {cert.name}
                              </Text>
                            </>
                          ) : (
                            <>
                              <Badge variant="secondary">未启用</Badge>
                              <Text variant="secondary" size="xs">
                                未绑定
                              </Text>
                              <button
                                type="button"
                                className="text-sm font-medium text-kumo-brand hover:underline"
                                onClick={() => openBind(domain)}
                              >
                                绑定
                              </button>
                            </>
                          )}
                        </div>
                      </Table.Cell>
                      <Table.Cell>
                        {status === 'ok' ? (
                          <span className="inline-flex items-center gap-1.5 text-sm text-kumo-success">
                            <span className="size-1.5 rounded-full bg-kumo-success" />
                            解析正常
                          </span>
                        ) : status === 'pending' ? (
                          <span className="inline-flex items-center gap-1.5 text-sm text-kumo-subtle">
                            <span className="size-1.5 rounded-full bg-kumo-subtle" />
                            待检测
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-sm text-kumo-danger">
                            <span className="size-1.5 rounded-full bg-kumo-danger" />
                            解析错误
                          </span>
                        )}
                      </Table.Cell>
                      <Table.Cell>
                        <IconActionButton label="删除域名" icon={TrashIcon} onClick={() => setDeleteDomain(domain)} />
                      </Table.Cell>
                    </Table.Row>
                  )
                })}
              </Table.Body>
            </Table>
          )}
        </LayerCard>
      ) : (
        <LayerCard>
          <div className="flex flex-col gap-4 p-4">
            <Text variant="heading" as="h3">
              端口与协议
            </Text>
            <div className="flex flex-col divide-y divide-kumo-hairline">
              {[
                { key: 'http', label: 'HTTP', config: server.http, section: 'http' },
                { key: 'https', label: 'HTTPS', config: server.https, section: 'https' },
              ].map((item) => {
                const listen = Array.isArray(item.config?.listen) ? item.config.listen : []
                const ports = listen.map((entry) => String(entry.portRange ?? '')).filter(Boolean)
                return (
                  <div
                    key={item.key}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-16">
                        <Text size="sm">{item.label}</Text>
                      </div>
                      <StatusBadge active={Boolean(item.config?.isOn)} activeText="监听中" inactiveText="未开启" />
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {ports.length > 0 ? (
                        ports.map((port) => (
                          <Badge key={port} variant="secondary">
                            {item.label} {port}
                          </Badge>
                        ))
                      ) : (
                        <Text variant="secondary" size="xs">
                          未配置端口
                        </Text>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigate(`${base}/settings/${item.section}`)}
                    >
                      配置
                    </Button>
                  </div>
                )
              })}
            </div>
          </div>
        </LayerCard>
      )}

      <FormDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        title="添加域名"
        submitText="添加"
        loading={saving}
        onSubmit={submitAddDomain}
      >
        <div className="flex flex-col gap-1">
          <Input
            label="域名 *"
            placeholder="example.com"
            value={addDomainText}
            onChange={(e) => setAddDomainText(e.target.value)}
          />
          <Text variant="secondary" size="xs">请输入单个域名，比如example.com、www.example.com，不要包含http://或https://或端口号；也可以使用泛域名，比如*.example.com。</Text>
        </div>
      </FormDialog>

      <FormDialog
        open={batchAddOpen}
        onOpenChange={setBatchAddOpen}
        title="批量添加域名"
        submitText="添加"
        loading={saving}
        onSubmit={submitBatchAdd}
      >
        <div className="flex flex-col gap-1">
          <Textarea
            label="域名列表 *"
            rows={6}
            placeholder={'example.com\nexample.org'}
            value={batchDomainsText}
            onChange={(e) => setBatchDomainsText(e.target.value)}
          />
          <Text variant="secondary" size="xs">每行一个域名，比如example.com、www.example.com，不要包含http://或https://或端口号；也可以使用泛域名，比如*.example.com。</Text>
        </div>
      </FormDialog>

      <ConfirmDialog
        open={deleteDomain !== null}
        onOpenChange={(open) => !open && setDeleteDomain(null)}
        title="删除域名"
        description={`确定要删除域名「${deleteDomain ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={() => (deleteDomain ? removeDomains([deleteDomain]) : undefined)}
      />

      <ConfirmDialog
        open={batchDeleteOpen}
        onOpenChange={setBatchDeleteOpen}
        title="批量删除域名"
        description={`确定要删除选中的 ${selected.length} 个域名吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={() => removeDomains(selected)}
      />

      <FormDialog
        open={bindDomain !== null}
        onOpenChange={(open) => !open && setBindDomain(null)}
        title="绑定 SSL证书"
        description={bindDomain ? `为域名「${bindDomain}」绑定已有证书` : undefined}
        submitText="绑定"
        loading={saving}
        onSubmit={submitBind}
      >
        {certs.length === 0 ? (
          <Text variant="secondary" size="sm">
            暂无可用证书
          </Text>
        ) : (
          <Select
            label="SSL证书"
            value={bindCertId}
            onValueChange={(value) => setBindCertId(String(value ?? ''))}
            items={certs.map((cert) => ({ value: String(cert.id), label: cert.name }))}
          />
        )}
      </FormDialog>

      <FormDialog
        open={certRequestOpen}
        onOpenChange={setCertRequestOpen}
        title="批量申请证书"
        submitText="申请"
        loading={certRequestSubmitting}
        onSubmit={submitCertRequest}
      >
        {certRequestLoading ? (
          <LoadingState />
        ) : (
          <>
            {certRequestError && (
              <Text variant="error" size="sm">
                {certRequestError}
              </Text>
            )}
            <div className="flex flex-col gap-2">
              <Text size="sm">
                申请域名（{selected.length}）
              </Text>
              <div className="flex max-h-32 flex-wrap gap-1 overflow-y-auto">
                {selected.map((domain) => (
                  <Badge key={domain} variant="secondary">
                    {domain}
                  </Badge>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Select
                label="证书用户"
                value={acmeUserId}
                onValueChange={(value) => setAcmeUserId(String(value ?? ''))}
                items={[
                  { value: '', label: '新用户（填写邮箱）' },
                  ...acmeUsers.map((user) => ({
                    value: String(user.id),
                    label: `${user.email}${user.description ? ` (${user.description})` : ''}`,
                  })),
                ]}
              />
              <Text variant="secondary" size="xs">用来申请证书的用户。</Text>
            </div>
            {!acmeUserId && (
              <div className="flex flex-col gap-1">
                <Input
                  label="用户邮箱 *"
                  type="email"
                  value={userEmail}
                  onChange={(e) => setUserEmail(e.target.value)}
                />
                <Text variant="secondary" size="xs">用来申请证书的用户邮箱，可以任意填写，只要格式正确即可。</Text>
              </div>
            )}
            <div className="flex flex-col gap-1">
              <Switch label="异步申请证书" checked={asyncCreateCert} onCheckedChange={setAsyncCreateCert} />
              <Text variant="secondary" size="xs">建议域名多的时候勾选，异步并发执行证书申请，申请成功后会自动绑定到服务。</Text>
            </div>
            {asyncCreateCert && (
              <div className="flex flex-col gap-1">
                <Select
                  label="证书类型"
                  value={providerCode}
                  onValueChange={(value) => setProviderCode(String(value ?? 'letsencrypt'))}
                  items={
                    providers.length > 0
                      ? providers.map((provider) => ({ value: provider.code, label: provider.name }))
                      : [{ value: 'letsencrypt', label: "Let's Encrypt" }]
                  }
                />
                <Text variant="secondary" size="xs">选择证书类型。</Text>
              </div>
            )}
          </>
        )}
      </FormDialog>
    </div>
  )
}
