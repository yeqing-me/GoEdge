import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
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
} from '@/components/common'

interface GrantItem {
  id: number
  name: string
  method: string
  username: string
  su: boolean
  description: string
  clusterCount?: number
  nodeCount?: number
}

export function GrantsPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<GrantItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<GrantItem | null>(null)
  const [name, setName] = useState('')
  const [method, setMethod] = useState('user')
  const [username, setUsername] = useState('root')
  const [password, setPassword] = useState('')
  const [privateKey, setPrivateKey] = useState('')
  const [passphrase, setPassphrase] = useState('')
  const [description, setDescription] = useState('')
  const [su, setSu] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<GrantItem | null>(null)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<GrantItem>>('/clusters/grants', { page: p, size: pageSize, keyword })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载 SSH认证失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, keyword],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  function openCreate() {
    setEditing(null)
    setName('')
    setMethod('user')
    setUsername('root')
    setPassword('')
    setPrivateKey('')
    setPassphrase('')
    setDescription('')
    setSu(false)
    setDialogOpen(true)
  }

  function openEdit(item: GrantItem) {
    setEditing(item)
    setName(item.name)
    setMethod(item.method || 'user')
    setUsername(item.username || 'root')
    setPassword('')
    setPrivateKey('')
    setPassphrase('')
    setDescription(item.description || '')
    setSu(item.su)
    setDialogOpen(true)
  }

  async function save() {
    setSaving(true)
    setError('')
    try {
      const payload = { name, method, username, password, privateKey, passphrase, description, su }
      if (editing) {
        await api.put(`/clusters/grants/${editing.id}`, payload)
      } else {
        await api.post('/clusters/grants', payload)
      }
      setDialogOpen(false)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/clusters/grants/${deleteTarget.id}`)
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
        title="SSH认证"
        description="管理用于节点检查与远程安装的 SSH 登录凭据"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={openCreate}>
            添加认证
          </Button>
        }
      />

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setPage(1)
          setKeyword(searchInput.trim())
        }}
      >
        <Input
          placeholder="搜索认证名称、用户名..."
          aria-label="搜索 SSH认证"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="w-64"
        />
        <Button type="submit" variant="secondary">
          搜索
        </Button>
      </form>

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无 SSH认证" />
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
              <Table.Head>认证方式</Table.Head>
              <Table.Head>用户名</Table.Head>
              <Table.Head>使用集群 / 节点</Table.Head>
              <Table.Head>备注</Table.Head>
              <Table.Head className="w-28">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((item) => (
              <Table.Row
                key={item.id}
                className="cursor-pointer"
                onClick={() => navigate(`/clusters/grants/${item.id}`)}
              >
                <Table.Cell>
                  <span className="font-medium text-kumo-default">{item.name}</span>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant="secondary">{item.method === 'privateKey' ? '私钥' : '用户名密码'}</Badge>
                </Table.Cell>
                <Table.Cell>{item.username || '-'}</Table.Cell>
                <Table.Cell>{item.clusterCount ?? 0} / {item.nodeCount ?? 0}</Table.Cell>
                <Table.Cell>
                  <Text variant="secondary" size="sm">
                    {item.description || '-'}
                  </Text>
                </Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1">
                    <IconActionButton label="修改认证" icon={PencilSimpleIcon} onClick={() => openEdit(item)} />
                    <IconActionButton label="删除认证" icon={TrashIcon} onClick={() => setDeleteTarget(item)} />
                  </div>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      <FormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editing ? '修改 SSH认证' : '添加 SSH认证'}
        loading={saving}
        onSubmit={save}
      >
        <div className="flex flex-col gap-1">
          <Input label="认证名称 *" value={name} onChange={(e) => setName(e.target.value)} />
          <Text variant="secondary" size="xs">为当前认证信息起一个容易识别的名称。</Text>
        </div>
        <Select
          label="认证方式"
          value={method}
          onValueChange={(v) => setMethod(String(v ?? 'user'))}
          items={[
            { value: 'user', label: '用户名 + 密码' },
            { value: 'privateKey', label: '私钥' },
          ]}
        />
        <div className="flex flex-col gap-1">
          <Input label="SSH用户名" value={username} onChange={(e) => setUsername(e.target.value)} />
          <Text variant="secondary" size="xs">SSH登录用户名。</Text>
        </div>
        {method === 'user' ? (
          <div className="flex flex-col gap-1">
            <Input
              label="SSH 密码"
              type="password"
              placeholder={editing ? '留空保持不变' : '请输入密码'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Text variant="secondary" size="xs">SSH登录用户密码。</Text>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <Textarea
                label="SSH 私钥内容"
                placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                value={privateKey}
                onChange={(e) => setPrivateKey(e.target.value)}
              />
              <Text variant="secondary" size="xs">用来生成登录SSH公钥的私钥。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input
                label="私钥密码（可选）"
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
              />
              <Text variant="secondary" size="xs">为私钥设置了密码（Passphrase）后需要填写。</Text>
            </div>
          </>
        )}
        <div className="flex flex-col gap-1">
          <Switch label="自动切换到 root (sudo/su)" checked={su} onCheckedChange={setSu} />
          <Text variant="secondary" size="xs">非root的用户可以使用sudo获得更高权限来执行命令，请确保当前用户已经加入到sudo分组中。</Text>
        </div>
        <Input label="备注" value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除 SSH认证"
        description={`确定要删除 SSH认证「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
