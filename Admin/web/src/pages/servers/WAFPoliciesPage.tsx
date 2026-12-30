import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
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
}

export function WAFPoliciesPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<WAFPolicyItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<WAFPolicyItem | null>(null)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<WAFPolicyItem>>('/servers/waf-policies', { page: p, size: pageSize })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载 WAF 策略失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  async function handleCreate() {
    setSaving(true)
    try {
      await api.post('/servers/waf-policies', { name, description })
      setOpen(false)
      setName('')
      setDescription('')
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建 WAF 策略失败')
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
        title="WAF 防护策略"
        description="管理 Web 应用防火墙规则组与拦截策略"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={() => setOpen(true)}>
            创建 WAF 策略
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无 WAF 策略" />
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
                  <Badge variant="secondary">{item.mode || 'defend'}</Badge>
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

      <FormDialog open={open} onOpenChange={setOpen} title="创建 WAF 策略" loading={saving} onSubmit={handleCreate}>
        <Input label="策略名称 *" value={name} onChange={(e) => setName(e.target.value)} />
        <Input label="备注描述" value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除 WAF 策略"
        description={`确定要删除 WAF 策略「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
