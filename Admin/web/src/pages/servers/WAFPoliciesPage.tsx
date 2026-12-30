import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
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
} from '@/components/common'

interface WAFPolicyItem {
  id: number
  name: string
  description: string
  isOn: boolean
  mode: string
  countInbound?: number
  countOutbound?: number
  countClusters?: number
}

interface TemplateGroup {
  code: string
  name: string
  isOn: boolean
}

const MODE_LABELS: Record<string, string> = {
  defend: '防御模式',
  intercept: '拦截模式',
  observe: '观察模式',
}

export function WAFPoliciesPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<WAFPolicyItem> | null>(null)
  const [clusters, setClusters] = useState<{ id: number; name: string }[]>([])
  const [clusterId, setClusterId] = useState('0')
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isOn, setIsOn] = useState(true)
  const [templateGroups, setTemplateGroups] = useState<TemplateGroup[]>([])
  const [groupCodes, setGroupCodes] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<WAFPolicyItem | null>(null)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<WAFPolicyItem>>('/servers/waf-policies', {
          page: p,
          size: pageSize,
          clusterId: Number(clusterId) || undefined,
          keyword,
        })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载 WAF策略失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, clusterId, keyword],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  useEffect(() => {
    api
      .get<PagedResult<{ id: number; name: string }>>('/clusters', { page: 1, size: 200 })
      .then((res) => setClusters(res.items))
      .catch(() => {})
    api
      .get<{ groups?: TemplateGroup[] }>('/servers/waf-policies/template-groups')
      .then((res) => setTemplateGroups(res.groups ?? []))
      .catch(() => {})
  }, [])

  function openCreate() {
    setName('')
    setDescription('')
    setIsOn(true)
    setGroupCodes(templateGroups.filter((g) => g.isOn).map((g) => g.code))
    setOpen(true)
  }

  async function handleCreate() {
    setSaving(true)
    setError('')
    try {
      await api.post('/servers/waf-policies', { name, description, isOn, groupCodes })
      setOpen(false)
      setName('')
      setDescription('')
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建 WAF策略失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/servers/waf-policies/${deleteTarget.id}`)
      setDeleteTarget(null)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="WAF策略"
        description="管理 Web 应用防火墙规则组与拦截策略"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={openCreate}>
            创建 WAF策略
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setPage(1)
          setKeyword(searchInput.trim())
        }}
      >
        <Select
          aria-label="集群"
          value={clusterId}
          onValueChange={(v) => {
            setClusterId(String(v ?? '0'))
            setPage(1)
          }}
          items={[{ value: '0', label: '全部集群' }, ...clusters.map((c) => ({ value: String(c.id), label: c.name }))]}
        />
        <Input
          placeholder="搜索策略名称..."
          aria-label="搜索策略名称"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="w-56"
        />
        <Button type="submit" variant="secondary">
          搜索
        </Button>
      </form>

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无 WAF策略" />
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
              <Table.Head>策略名称</Table.Head>
              <Table.Head>模式</Table.Head>
              <Table.Head>入站分组</Table.Head>
              <Table.Head>出站分组</Table.Head>
              <Table.Head>集群数</Table.Head>
              <Table.Head>状态</Table.Head>
              <Table.Head className="w-24">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((item) => (
              <Table.Row
                key={item.id}
                className="cursor-pointer"
                onClick={() => navigate(`/servers/components/waf/${item.id}`)}
              >
                <Table.Cell>
                  <div className="flex flex-col">
                    <Text size="sm">{item.name}</Text>
                    {item.description && (
                      <Text variant="secondary" size="xs">
                        {item.description}
                      </Text>
                    )}
                  </div>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant="secondary">{MODE_LABELS[item.mode] || item.mode || '防御模式'}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant="secondary">{item.countInbound ?? 0}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant="secondary">{item.countOutbound ?? 0}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant="secondary">{item.countClusters ?? 0}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <StatusBadge active={item.isOn} />
                </Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <IconActionButton label="删除策略" icon={TrashIcon} onClick={() => setDeleteTarget(item)} />
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      <FormDialog open={open} onOpenChange={setOpen} title="创建 WAF策略" loading={saving} onSubmit={handleCreate}>
        <Input label="策略名称 *" value={name} onChange={(e) => setName(e.target.value)} />
        <Input label="备注描述" value={description} onChange={(e) => setDescription(e.target.value)} />
        <Switch label="启用当前策略" checked={isOn} onCheckedChange={setIsOn} />
        {templateGroups.length > 0 && (
          <div className="flex flex-col gap-2">
            <Text size="sm">启用预置规则组</Text>
            <div className="grid grid-cols-2 gap-2">
              {templateGroups.map((group) => (
                <div key={group.code} className="flex items-center gap-2">
                  <Checkbox
                    aria-label={`启用 ${group.name}`}
                    checked={groupCodes.includes(group.code)}
                    onCheckedChange={(checked) =>
                      setGroupCodes((prev) =>
                        checked === true ? [...new Set([...prev, group.code])] : prev.filter((code) => code !== group.code),
                      )
                    }
                  />
                  <Text size="sm">{group.name}</Text>
                </div>
              ))}
            </div>
          </div>
        )}
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除 WAF策略"
        description={`确定要删除 WAF策略「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
