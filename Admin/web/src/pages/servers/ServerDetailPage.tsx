import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { ClipboardText } from '@cloudflare/kumo/components/clipboard-text'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@cloudflare/kumo/components/table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeftIcon, PlusIcon } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  ErrorBanner,
  FormDialog,
  LoadingState,
  PageHeader,
  StatusBadge,
  SuccessBanner,
} from '@/components/common'

interface ServerDetail {
  id: number
  name: string
  description: string
  type: string
  typeName: string
  isOn: boolean
  clusterId: number
  clusterName: string
  groupIds: number[]
  domains: string[]
  cname: string
  http?: { isOn?: boolean; listen?: { portRange?: string }[] }
  https?: { isOn?: boolean; listen?: { portRange?: string }[] }
  origins: { id: number; name: string; addr: string; weight: number; isOn: boolean }[]
  webConfig?: Record<string, unknown> | null
}

interface OptionItem {
  id: number
  name: string
}

export function ServerDetailPage() {
  const { serverId } = useParams()
  const navigate = useNavigate()
  const [tab, setTab] = useState('basic')
  const [server, setServer] = useState<ServerDetail | null>(null)
  const [clusters, setClusters] = useState<OptionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Basic
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [clusterId, setClusterId] = useState('0')
  const [isOn, setIsOn] = useState(true)

  // Domains
  const [domainsText, setDomainsText] = useState('')

  // HTTP / HTTPS
  const [httpOn, setHttpOn] = useState(true)
  const [httpPorts, setHttpPorts] = useState('80')
  const [httpsOn, setHttpsOn] = useState(false)
  const [httpsPorts, setHttpsPorts] = useState('443')

  // Add origin dialog
  const [originOpen, setOriginOpen] = useState(false)
  const [originAddr, setOriginAddr] = useState('')
  const [originName, setOriginName] = useState('')
  const [originWeight, setOriginWeight] = useState('10')

  const load = useCallback(async () => {
    if (!serverId) return
    setLoading(true)
    setError('')
    try {
      const [detail, clusterRes] = await Promise.all([
        api.get<ServerDetail>(`/servers/${serverId}`),
        api.get<PagedResult<OptionItem>>('/clusters', { page: 1, size: 100 }),
      ])
      setServer(detail)
      setClusters(clusterRes.items)
      setName(detail.name)
      setDescription(detail.description || '')
      setClusterId(String(detail.clusterId || 0))
      setIsOn(detail.isOn)
      setDomainsText(detail.domains.join('\n'))
      setHttpOn(Boolean(detail.http?.isOn))
      setHttpPorts((detail.http?.listen ?? []).map((l) => l.portRange).filter(Boolean).join(', ') || '80')
      setHttpsOn(Boolean(detail.https?.isOn))
      setHttpsPorts((detail.https?.listen ?? []).map((l) => l.portRange).filter(Boolean).join(', ') || '443')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载网站详情失败')
    } finally {
      setLoading(false)
    }
  }, [serverId])

  useEffect(() => {
    void load()
  }, [load])

  async function saveBasic() {
    if (!serverId || !server) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/${serverId}/basic`, {
        name,
        description,
        clusterId: Number(clusterId) || server.clusterId,
        groupIds: server.groupIds,
        isOn,
      })
      setNotice('基础设置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function saveDomains() {
    if (!serverId) return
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
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存域名失败')
    } finally {
      setSaving(false)
    }
  }

  async function saveProtocols() {
    if (!serverId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/${serverId}/http`, {
        isOn: httpOn,
        ports: httpPorts.split(',').map((s) => s.trim()).filter(Boolean),
      })
      await api.put(`/servers/${serverId}/https`, {
        isOn: httpsOn,
        ports: httpsPorts.split(',').map((s) => s.trim()).filter(Boolean),
      })
      setNotice('HTTP / HTTPS 协议监听设置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存协议设置失败')
    } finally {
      setSaving(false)
    }
  }

  async function addOrigin() {
    if (!serverId) return
    setSaving(true)
    setError('')
    try {
      await api.post(`/servers/${serverId}/origins`, {
        addr: originAddr,
        name: originName,
        weight: Number(originWeight) || 10,
      })
      setOriginAddr('')
      setOriginName('')
      setOriginOpen(false)
      setNotice('源站已添加')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '添加源站失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !server) {
    return <LoadingState />
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/servers')}>
            返回网站列表
          </Button>
        }
        title={server?.name || '网站详情'}
        description={
          server ? `${server.typeName || server.type} · 集群 ${server.clusterName || '-'}` : undefined
        }
        actions={server ? <StatusBadge active={server.isOn} /> : undefined}
      />

      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      {server?.cname && (
        <LayerCard className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Text variant="secondary" size="sm">
              CNAME 解析地址
            </Text>
            <ClipboardText text={server.cname} />
          </div>
        </LayerCard>
      )}

      <Tabs
        variant="underline"
        value={tab}
        onValueChange={setTab}
        tabs={[
          { value: 'basic', label: '基础设置' },
          { value: 'domains', label: '域名管理' },
          { value: 'origins', label: '源站设置' },
          { value: 'protocols', label: 'HTTP / HTTPS' },
          { value: 'web', label: 'Web 高级配置' },
        ]}
      />

      {tab === 'basic' && (
        <LayerCard className="p-6">
          <div className="flex max-w-xl flex-col gap-4">
            <Input label="网站名称" value={name} onChange={(e) => setName(e.target.value)} />
            <Select
              label="部署集群"
              value={clusterId}
              onValueChange={(v) => setClusterId(String(v ?? '0'))}
              items={clusters.map((c) => ({ value: String(c.id), label: c.name }))}
            />
            <Input label="备注描述" value={description} onChange={(e) => setDescription(e.target.value)} />
            <Switch label="启用网站" checked={isOn} onCheckedChange={setIsOn} />
            <div>
              <Button variant="primary" loading={saving} onClick={saveBasic}>
                保存基础设置
              </Button>
            </div>
          </div>
        </LayerCard>
      )}

      {tab === 'domains' && (
        <LayerCard className="p-6">
          <div className="flex max-w-xl flex-col gap-4">
            <Textarea
              label="绑定域名（每行一个）"
              rows={8}
              value={domainsText}
              onChange={(e) => setDomainsText(e.target.value)}
            />
            <div>
              <Button variant="primary" loading={saving} onClick={saveDomains}>
                保存域名
              </Button>
            </div>
          </div>
        </LayerCard>
      )}

      {tab === 'origins' && server && (
        <LayerCard className="p-4">
          <div className="mb-4 flex items-center justify-between">
            <Text variant="heading" as="h2">
              主要源站列表
            </Text>
            <Button variant="primary" size="sm" icon={PlusIcon} onClick={() => setOriginOpen(true)}>
              添加源站
            </Button>
          </div>
          {server.origins.length === 0 ? (
            <Text variant="secondary" size="sm">
              尚未配置源站
            </Text>
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>源站地址</Table.Head>
                  <Table.Head>备注</Table.Head>
                  <Table.Head>权重</Table.Head>
                  <Table.Head>状态</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {server.origins.map((o) => (
                  <Table.Row key={o.id}>
                    <Table.Cell>{o.addr}</Table.Cell>
                    <Table.Cell>{o.name || '-'}</Table.Cell>
                    <Table.Cell>
                      <Badge variant="secondary">{o.weight || 10}</Badge>
                    </Table.Cell>
                    <Table.Cell>
                      <StatusBadge active={o.isOn} />
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </LayerCard>
      )}

      {tab === 'protocols' && (
        <LayerCard className="p-6">
          <div className="flex max-w-xl flex-col gap-5">
            <div className="flex flex-col gap-3">
              <Switch label="启用 HTTP 监听" checked={httpOn} onCheckedChange={setHttpOn} />
              {httpOn && (
                <Input
                  label="HTTP 监听端口（多个用逗号分隔）"
                  value={httpPorts}
                  onChange={(e) => setHttpPorts(e.target.value)}
                />
              )}
            </div>
            <div className="flex flex-col gap-3 border-t border-kumo-line pt-4">
              <Switch label="启用 HTTPS 监听" checked={httpsOn} onCheckedChange={setHttpsOn} />
              {httpsOn && (
                <Input
                  label="HTTPS 监听端口（多个用逗号分隔）"
                  value={httpsPorts}
                  onChange={(e) => setHttpsPorts(e.target.value)}
                />
              )}
            </div>
            <div>
              <Button variant="primary" loading={saving} onClick={saveProtocols}>
                保存协议设置
              </Button>
            </div>
          </div>
        </LayerCard>
      )}

      {tab === 'web' && (
        <LayerCard className="p-6">
          <div className="flex flex-col gap-3">
            <Text variant="heading" as="h3">
              当前 Web 配置（缓存 / WAF / 压缩 / 访问日志 / 响应头）
            </Text>
            <pre className="max-h-96 overflow-auto rounded-lg bg-kumo-elevated p-4 text-xs">
              {JSON.stringify(server?.webConfig ?? {}, null, 2)}
            </pre>
          </div>
        </LayerCard>
      )}

      <FormDialog
        open={originOpen}
        onOpenChange={setOriginOpen}
        title="添加源站"
        submitText="添加"
        loading={saving}
        onSubmit={addOrigin}
      >
        <Input
          label="源站地址 *"
          placeholder="例如：http://10.0.0.2:8080"
          value={originAddr}
          onChange={(e) => setOriginAddr(e.target.value)}
        />
        <Input label="备注名称" value={originName} onChange={(e) => setOriginName(e.target.value)} />
        <Input label="权重" type="number" value={originWeight} onChange={(e) => setOriginWeight(e.target.value)} />
      </FormDialog>
    </div>
  )
}
