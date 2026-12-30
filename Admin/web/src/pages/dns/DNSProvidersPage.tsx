import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { RotateCw as ArrowClockwiseIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  PageHeader,
  PaginationBar,
  StatusBadge,
  SuccessBanner,
} from '@/components/common'

interface ProviderItem {
  id: number
  name: string
  type: string
  typeName: string
  countDomains: number
  dataUpdatedTime: string
}

interface ProviderType {
  code: string
  name: string
  description: string
}

interface DomainItem {
  id: number
  name: string
  isUp: boolean
  dataUpdatedTime: string
}

export function DNSProvidersPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<ProviderItem> | null>(null)
  const [types, setTypes] = useState<ProviderType[]>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState('')
  const [type, setType] = useState('')
  const [paramsText, setParamsText] = useState('{}')
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ProviderItem | null>(null)

  const [activeProvider, setActiveProvider] = useState<ProviderItem | null>(null)
  const [domains, setDomains] = useState<DomainItem[]>([])

  useEffect(() => {
    api
      .get<{ items: ProviderType[] }>('/dns/provider-types')
      .then((res) => {
        setTypes(res.items)
        if (res.items.length > 0) setType(res.items[0].code)
      })
      .catch(() => {})
  }, [])

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<ProviderItem>>('/dns/providers', { page: p, size: pageSize })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载 DNS 服务商失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  function loadDomains(provider: ProviderItem) {
    setActiveProvider(provider)
    api
      .get<PagedResult<DomainItem>>(`/dns/providers/${provider.id}/domains`, { page: 1, size: 100 })
      .then((res) => setDomains(res.items))
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载域名失败'))
  }

  async function syncDomains(provider: ProviderItem) {
    setError('')
    setNotice('')
    try {
      await api.post(`/dns/providers/${provider.id}/sync-domains`)
      setNotice('域名列表同步完成')
      loadDomains(provider)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '同步域名失败')
    }
  }

  async function handleCreate() {
    setSaving(true)
    setError('')
    try {
      let apiParams: Record<string, unknown> = {}
      if (paramsText.trim()) {
        apiParams = JSON.parse(paramsText) as Record<string, unknown>
      }
      await api.post('/dns/providers', { name, type, apiParams })
      setCreateOpen(false)
      setName('')
      setParamsText('{}')
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建服务商失败（请检查 JSON 参数格式）')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/dns/providers/${deleteTarget.id}`)
      if (activeProvider?.id === deleteTarget.id) setActiveProvider(null)
      setDeleteTarget(null)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除服务商失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="DNS 服务商"
        description="接入 Cloudflare、阿里云、DNSPod、华为云等 DNS 解析服务商"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={() => setCreateOpen(true)}>
            添加服务商
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}
      {notice && <SuccessBanner message={notice} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无 DNS 服务商" />
      ) : (
        <Table
          footer={
            <PaginationBar
              page={data.page}
              perPage={data.size}
              total={data.total}
              onPageChange={setPage}
              onPerPageChange={(size) => {
                setPageSize(size)
                setPage(1)
              }}
            />
          }
        >
          <Table.Header>
            <Table.Row>
              <Table.Head>名称</Table.Head>
              <Table.Head>类型</Table.Head>
              <Table.Head>域名数</Table.Head>
              <Table.Head>更新时间</Table.Head>
              <Table.Head className="w-48">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((p) => (
              <Table.Row
                key={p.id}
                className="cursor-pointer"
                onClick={() => navigate(`/dns/providers/${p.id}`)}
              >
                <Table.Cell>
                  <span className="font-medium text-kumo-default">{p.name}</span>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant="secondary">{p.typeName || p.type}</Badge>
                </Table.Cell>
                <Table.Cell>{p.countDomains}</Table.Cell>
                <Table.Cell>
                  <Text variant="secondary" size="xs">
                    {p.dataUpdatedTime || '-'}
                  </Text>
                </Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1">
                    <Button variant="secondary" size="sm" onClick={() => loadDomains(p)}>
                      域名
                    </Button>
                    <IconActionButton
                      label="同步域名"
                      icon={ArrowClockwiseIcon}
                      onClick={() => syncDomains(p)}
                    />
                    <IconActionButton label="删除服务商" icon={TrashIcon} onClick={() => setDeleteTarget(p)} />
                  </div>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      {activeProvider && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <Text variant="heading" as="h2">
              {activeProvider.name} — 域名列表
            </Text>
            <Button variant="secondary" size="sm" icon={ArrowClockwiseIcon} onClick={() => syncDomains(activeProvider)}>
              同步域名
            </Button>
          </div>
          {domains.length === 0 ? (
            <Text variant="secondary" size="sm">
              暂无域名
            </Text>
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>域名</Table.Head>
                  <Table.Head>状态</Table.Head>
                  <Table.Head>同步时间</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {domains.map((d) => (
                  <Table.Row key={d.id}>
                    <Table.Cell>{d.name}</Table.Cell>
                    <Table.Cell>
                      <StatusBadge active={d.isUp} activeText="正常" inactiveText="异常" />
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {d.dataUpdatedTime || '-'}
                      </Text>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </section>
      )}

      <FormDialog open={createOpen} onOpenChange={setCreateOpen} title="添加 DNS 服务商" loading={saving} onSubmit={handleCreate}>
        <Input label="服务商名称 *" value={name} onChange={(e) => setName(e.target.value)} />
        <Select
          label="服务商类型 *"
          value={type}
          onValueChange={(v) => setType(String(v ?? ''))}
          items={types.map((t) => ({ value: t.code, label: t.name }))}
        />
        <Textarea
          label="API 参数 (JSON)"
          rows={5}
          placeholder='{"apiKey": "...", "email": "..."}'
          value={paramsText}
          onChange={(e) => setParamsText(e.target.value)}
        />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除 DNS 服务商"
        description={`确定要删除服务商「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
