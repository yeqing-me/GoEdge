import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Table } from '@/components/common/Table'
import { DNSProviderParamsEditor, validateDNSProviderParams } from '@/components/DNSProviderParamsEditor'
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
  minTTL?: number
  countDomains: number
  countClusters?: number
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

  const [keyword, setKeyword] = useState('')
  const [keywordInput, setKeywordInput] = useState('')
  const [domainFilter, setDomainFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState('')
  const [type, setType] = useState('')
  const [minTTL, setMinTTL] = useState('600')
  const [params, setParams] = useState<Record<string, unknown>>({})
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
        .get<PagedResult<ProviderItem>>('/dns/providers', {
          page: p,
          size: pageSize,
          keyword,
          domain: domainFilter || undefined,
          type: typeFilter || undefined,
        })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载 DNS服务商失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, keyword, domainFilter, typeFilter],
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
      const validationError = validateDNSProviderParams(type, params)
      if (validationError) {
        setError(validationError)
        setSaving(false)
        return
      }
      await api.post('/dns/providers', { name, type, minTTL: Number(minTTL) || 600, apiParams: params })
      setCreateOpen(false)
      setName('')
      setParams({})
      setMinTTL('600')
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建服务商失败')
    } finally {
      setSaving(false)
    }
  }

  const selectedType = types.find((t) => t.code === type)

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
        title="DNS服务商"
        description="接入 Cloudflare、阿里云、DNSPod、华为云等 DNS解析服务商"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={() => setCreateOpen(true)}>
            添加服务商
          </Button>
        }
      />

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setPage(1)
          setKeyword(keywordInput.trim())
        }}
      >
        <Input
          placeholder="搜索服务商名称..."
          aria-label="搜索 DNS服务商"
          value={keywordInput}
          onChange={(e) => setKeywordInput(e.target.value)}
          className="w-48"
        />
        <Input
          placeholder="按域名搜索..."
          aria-label="按域名搜索"
          value={domainFilter}
          onChange={(e) => {
            setDomainFilter(e.target.value)
            setPage(1)
          }}
          className="w-48"
        />
        <Select
          aria-label="服务商类型"
          value={typeFilter || '0'}
          onValueChange={(v) => {
            setTypeFilter(String(v) === '0' ? '' : String(v ?? ''))
            setPage(1)
          }}
          items={[{ value: '0', label: '全部类型' }, ...types.map((t) => ({ value: t.code, label: t.name }))]}
        />
        <Button type="submit" variant="secondary">
          搜索
        </Button>
      </form>

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}
      {notice && <SuccessBanner message={notice} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无 DNS服务商" />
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
              <Table.Head>域名数 / 集群数</Table.Head>
              <Table.Head>最小 TTL</Table.Head>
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
                <Table.Cell>{p.countDomains} / {p.countClusters ?? 0}</Table.Cell>
                <Table.Cell>{p.minTTL || 600}s</Table.Cell>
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

      <FormDialog open={createOpen} onOpenChange={setCreateOpen} title="添加 DNS服务商" loading={saving} onSubmit={handleCreate}>
        <div className="flex flex-col gap-1">
          <Input label="账号说明 *" value={name} onChange={(e) => setName(e.target.value)} />
          <Text variant="secondary" size="xs">用来方便区分不同的账号。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Select
            label="服务商厂家 *"
            value={type}
            onValueChange={(v) => setType(String(v ?? ''))}
            items={types.map((t) => ({ value: t.code, label: t.name }))}
          />
          <Text variant="secondary" size="xs">
            {selectedType?.description ? `${selectedType.description} 系统会保留原有域名下的域名解析，请放心使用。` : '系统会保留原有域名下的域名解析，请放心使用。'}
          </Text>
        </div>
        <div className="flex flex-col gap-1">
          <Input label="最小TTL（秒）" type="number" value={minTTL} onChange={(e) => setMinTTL(e.target.value)} />
          <Text variant="secondary" size="xs">生成的DNS时可以使用的最小TTL，请根据你选择的服务商和你在服务商中的账号等级进行填写；不填写或者0表示默认。</Text>
        </div>
        <DNSProviderParamsEditor type={type} value={params} onChange={setParams} />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除 DNS服务商"
        description={`确定要删除服务商「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
