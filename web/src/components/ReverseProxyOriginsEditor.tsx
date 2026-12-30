import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '@/api/client'
import { ConfirmDialog, FormDialog, IconActionButton, LoadingState } from '@/components/common'

export interface ReverseProxyOrigin {
  id: number
  isOn: boolean
  name: string
  description: string
  weight: number
  protocol: string
  host: string
  portRange: string
  domains: string[]
  requestHost: string
  followPort: boolean
  http2Enabled: boolean
  maxConns: number
  maxIdleConns: number
}

interface OriginForm {
  id: number
  type: 'primary' | 'backup'
  addr: string
  protocol: string
  name: string
  description: string
  weight: string
  requestHost: string
  domains: string
  followPort: boolean
  http2Enabled: boolean
  maxConns: string
  maxIdleConns: string
  isOn: boolean
}

const EMPTY_FORM: OriginForm = {
  id: 0,
  type: 'primary',
  addr: '',
  protocol: 'http',
  name: '',
  description: '',
  weight: '10',
  requestHost: '',
  domains: '',
  followPort: false,
  http2Enabled: false,
  maxConns: '0',
  maxIdleConns: '0',
  isOn: true,
}

function originAddr(origin: ReverseProxyOrigin) {
  if (!origin.host) return ''
  let addr = origin.host
  if (origin.protocol && origin.protocol !== 'http' && origin.protocol !== 'https') {
    addr = `${origin.protocol}://${addr}`
  } else if (origin.protocol === 'https') {
    addr = `https://${addr}`
  }
  if (origin.portRange) {
    addr += `:${String(origin.portRange).split(',')[0]}`
  }
  return addr
}

export function ReverseProxyOriginsEditor({
  reverseProxyId,
  protocol = 'http',
}: {
  reverseProxyId: number
  protocol?: 'http' | 'tcp' | 'udp'
}) {
  const [primary, setPrimary] = useState<ReverseProxyOrigin[]>([])
  const [backup, setBackup] = useState<ReverseProxyOrigin[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState<OriginForm>(EMPTY_FORM)
  const [deleteTarget, setDeleteTarget] = useState<ReverseProxyOrigin | null>(null)

  const load = useCallback(async () => {
    if (!reverseProxyId) return
    setLoading(true)
    setError('')
    try {
      const data = await api.get<{ primaryOrigins?: ReverseProxyOrigin[]; backupOrigins?: ReverseProxyOrigin[] }>(
        `/servers/reverse-proxy/${reverseProxyId}/origins`,
      )
      setPrimary(data.primaryOrigins ?? [])
      setBackup(data.backupOrigins ?? [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载源站失败')
    } finally {
      setLoading(false)
    }
  }, [reverseProxyId])

  useEffect(() => {
    void load()
  }, [load])

  function openAdd(type: 'primary' | 'backup') {
    setForm({ ...EMPTY_FORM, type, protocol: protocol === 'udp' ? 'udp' : 'http' })
    setDialogOpen(true)
  }
  function openEdit(origin: ReverseProxyOrigin, type: 'primary' | 'backup') {
    setForm({
      id: origin.id,
      type,
      addr: originAddr(origin),
      protocol: origin.protocol || 'http',
      name: origin.name || '',
      description: origin.description || '',
      weight: String(origin.weight || 10),
      requestHost: origin.requestHost || '',
      domains: (origin.domains ?? []).join('\n'),
      followPort: Boolean(origin.followPort),
      http2Enabled: Boolean(origin.http2Enabled),
      maxConns: String(origin.maxConns || 0),
      maxIdleConns: String(origin.maxIdleConns || 0),
      isOn: origin.isOn !== false,
    })
    setDialogOpen(true)
  }
  async function saveOrigin() {
    setSaving(true)
    setError('')
    try {
      const payload = {
        type: form.type,
        addr: form.addr,
        protocol: form.protocol,
        name: form.name,
        description: form.description,
        weight: Number(form.weight) || 10,
        requestHost: form.requestHost,
        domains: form.domains
          .split(/[\n,]+/)
          .map((item) => item.trim())
          .filter(Boolean),
        followPort: form.followPort,
        http2Enabled: form.http2Enabled,
        maxConns: Number(form.maxConns) || 0,
        maxIdleConns: Number(form.maxIdleConns) || 0,
        isOn: form.isOn,
      }
      if (form.id > 0) {
        await api.put(`/servers/reverse-proxy/${reverseProxyId}/origins/${form.id}`, payload)
      } else {
        await api.post(`/servers/reverse-proxy/${reverseProxyId}/origins`, payload)
      }
      setDialogOpen(false)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存源站失败')
    } finally {
      setSaving(false)
    }
  }
  async function toggleOrigin(origin: ReverseProxyOrigin, isOn: boolean) {
    setError('')
    try {
      await api.put(`/servers/reverse-proxy/${reverseProxyId}/origins/${origin.id}/on`, { isOn })
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新源站状态失败')
    }
  }
  async function removeOrigin() {
    if (!deleteTarget) return
    setSaving(true)
    setError('')
    try {
      await api.delete(`/servers/reverse-proxy/${reverseProxyId}/origins/${deleteTarget.id}`)
      setDeleteTarget(null)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除源站失败')
    } finally {
      setSaving(false)
    }
  }

  function renderList(title: string, items: ReverseProxyOrigin[], type: 'primary' | 'backup') {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <Text variant="heading" as="h3">
            {title}
          </Text>
          <Button variant="secondary" size="sm" icon={PlusIcon} onClick={() => openAdd(type)}>
            添加源站
          </Button>
        </div>
        {items.length === 0 ? (
          <Text variant="secondary" size="sm">
            尚未配置{title}
          </Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>地址</Table.Head>
                <Table.Head>名称 / 描述</Table.Head>
                <Table.Head>回源 Host</Table.Head>
                <Table.Head>权重</Table.Head>
                <Table.Head>专属域名</Table.Head>
                <Table.Head>状态</Table.Head>
                <Table.Head className="w-24">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {items.map((origin) => (
                <Table.Row key={`${type}-${origin.id}`}>
                  <Table.Cell>
                    <div className="flex flex-col gap-0.5">
                      <Text size="sm">{originAddr(origin) || '-'}</Text>
                      <div className="flex gap-1">
                        {origin.followPort && <Badge variant="secondary">端口跟随</Badge>}
                        {origin.http2Enabled && <Badge variant="secondary">HTTP/2</Badge>}
                      </div>
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex flex-col">
                      <Text size="sm">{origin.name || '-'}</Text>
                      {origin.description && (
                        <Text variant="secondary" size="xs">
                          {origin.description}
                        </Text>
                      )}
                    </div>
                  </Table.Cell>
                  <Table.Cell>{origin.requestHost || '-'}</Table.Cell>
                  <Table.Cell>{origin.weight || 10}</Table.Cell>
                  <Table.Cell>{(origin.domains ?? []).join(', ') || '-'}</Table.Cell>
                  <Table.Cell>
                    <Switch checked={origin.isOn} onCheckedChange={(v) => void toggleOrigin(origin, v)} />
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex items-center gap-1">
                      <IconActionButton label="修改源站" icon={PencilSimpleIcon} onClick={() => openEdit(origin, type)} />
                      <IconActionButton label="删除源站" icon={TrashIcon} onClick={() => setDeleteTarget(origin)} />
                    </div>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
      </div>
    )
  }

  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      {error && <Text variant="error" size="sm">{error}</Text>}
      {renderList('主要源站', primary, 'primary')}
      {protocol !== 'udp' && renderList('备用源站', backup, 'backup')}
      <FormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={form.id ? '修改源站' : '添加源站'}
        loading={saving}
        size="lg"
        onSubmit={saveOrigin}
      >
        <Select
          label="源站分组"
          value={form.type}
          onValueChange={(v) => setForm({ ...form, type: (v as 'primary' | 'backup') ?? 'primary' })}
          items={[
            { value: 'primary', label: '主要源站' },
            { value: 'backup', label: '备用源站' },
          ]}
        />
        <div className="flex flex-col gap-1">
          <Input label="源站地址 *" placeholder="http://10.0.0.2:8080" value={form.addr} onChange={(e) => setForm({ ...form, addr: e.target.value })} />
          <Text variant="secondary" size="xs">源站服务器地址，通常是一个IP（或域名）加端口，80和443端口可以省略，不需要加 http:// 或 https://。</Text>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Input label="协议" placeholder="http / https / tcp" value={form.protocol} onChange={(e) => setForm({ ...form, protocol: e.target.value })} />
          <div className="flex flex-col gap-1">
            <Input label="权重" type="number" value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} />
            <Text variant="secondary" size="xs">数字越大，代表分配的请求比例越多。</Text>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Input label="名称" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Text variant="secondary" size="xs">给当前源站起一个容易识别的名称。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Input label="回源 Host" value={form.requestHost} onChange={(e) => setForm({ ...form, requestHost: e.target.value })} />
          <Text variant="secondary" size="xs">可选项。请求源站时的Host字段值，用于设置访问源站的站点域名，支持请求变量；如果用户访问的域名和源站域名不一致，请务必设置为源站域名。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Textarea
            label="专属域名（每行一个）"
            rows={2}
            value={form.domains}
            onChange={(e) => setForm({ ...form, domains: e.target.value })}
          />
          <Text variant="secondary" size="xs">默认不需要填写，表示支持所有域名。如果填写了专属域名，表示这些源站只会在所列的专属域名被访问时才生效。支持普通域名（example.com）、泛域名（*.example.com）、域名后缀（以点号开头，如.example.com）和正则表达式（以波浪号开头，如~.*.example.com）；如果域名后有端口，请加上端口号。</Text>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <Input label="最大连接数" type="number" value={form.maxConns} onChange={(e) => setForm({ ...form, maxConns: e.target.value })} />
            <Text variant="secondary" size="xs">源站可以接受到的最大并发连接数，0表示使用系统默认。</Text>
          </div>
          <div className="flex flex-col gap-1">
            <Input label="最大空闲连接数" type="number" value={form.maxIdleConns} onChange={(e) => setForm({ ...form, maxIdleConns: e.target.value })} />
            <Text variant="secondary" size="xs">当没有请求时，源站保持等待的最大空闲连接数量，0表示使用系统默认。</Text>
          </div>
        </div>
        <Textarea label="描述" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap gap-4">
            <Switch label="跟随源站端口" checked={form.followPort} onCheckedChange={(v) => setForm({ ...form, followPort: v })} />
            <Switch label="启用 HTTP/2" checked={form.http2Enabled} onCheckedChange={(v) => setForm({ ...form, http2Enabled: v })} />
            {form.id > 0 && <Switch label="启用源站" checked={form.isOn} onCheckedChange={(v) => setForm({ ...form, isOn: v })} />}
          </div>
          <Text variant="secondary" size="xs">选中后表示源站的端口保持和用户访问的服务端口保持一致；此时的源站地址中的端口号可以任意填写。</Text>
          <Text variant="secondary" size="xs">选中后，表示源站支持HTTP/2协议。</Text>
        </div>
      </FormDialog>
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除源站"
        description="确定要删除该源站吗？"
        confirmText="删除"
        loading={saving}
        onConfirm={removeOrigin}
      />
    </div>
  )
}
