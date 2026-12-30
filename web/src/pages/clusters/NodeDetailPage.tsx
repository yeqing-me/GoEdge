import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon, Pencil as PencilSimpleIcon, Play as PlayIcon, Plus as PlusIcon, Square as StopIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  ConfirmDialog,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  PageHeader,
  StatusBadge,
  SuccessBanner,
} from '@/components/common'
import { formatPercent } from '@/lib/format'
import { NodeInspectInfo, type InspectNodeInfo } from './NodeInspectInfo'

interface NodeDetail {
  id: number
  name: string
  uniqueId: string
  secret: string
  isOn: boolean
  isUp: boolean
  isInstalled: boolean
  clusterId: number
  clusterName: string
  groupId: number
  groupName: string
  regionId: number
  regionName: string
  level?: number
  lnAddrs?: string[]
  enableIPLists?: boolean
  dnsRoutes?: { code: string; name: string }[]
  secondaryClusters?: { id: number; name: string }[]
  maxCPU?: number
  cacheDiskDir?: string
  maxCacheDiskCapacity?: { count: number; unit: string }
  maxCacheMemoryCapacity?: { count: number; unit: string }
  dnsResolver?: Record<string, unknown>
  apiNodeAddrs?: unknown[]
  status: {
    isActive?: boolean
    cpuUsage?: number
    memUsage?: number
    load1m?: number
    buildVersion?: string
    hostname?: string
    osName?: string
  }
  ssh: {
    loginId: number
    host: string
    port: number
    grantId: number
  }
  ipAddresses: {
    id: number
    ip: string
    name: string
    description?: string
    backupIP?: string
    canAccess: boolean
    isOn: boolean
    isUp: boolean
    isHealthy?: boolean
    clusters?: { id: number; name: string }[]
  }[]
  apiEndpoints: string[]
  installStatus?: {
    isRunning: boolean
    isFinished: boolean
    isOk: boolean
    updatedAt: number
    error: string
    errorCode: string
  } | null
}

interface OptionItem {
  id: number
  name: string
}

export function NodeDetailPage({ initialTab }: { initialTab?: string } = {}) {
  const { clusterId, nodeId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [tab, setTab] = useState(searchParams.get('tab') || initialTab || 'detail')

  const [node, setNode] = useState<NodeDetail | null>(null)
  const [grants, setGrants] = useState<OptionItem[]>([])
  const [groups, setGroups] = useState<OptionItem[]>([])
  const [regions, setRegions] = useState<OptionItem[]>([])
  const [clusters, setClusters] = useState<OptionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)

  // Inspect state
  const [inspectInfo, setInspectInfo] = useState<InspectNodeInfo | null>(null)
  const [inspectLoading, setInspectLoading] = useState(false)
  const [inspectError, setInspectError] = useState('')

  // Basic form
  const [name, setName] = useState('')
  const [groupId, setGroupId] = useState('0')
  const [regionId, setRegionId] = useState('0')
  const [isOn, setIsOn] = useState(true)
  const [level, setLevel] = useState('0')
  const [secondaryClusterIds, setSecondaryClusterIds] = useState<number[]>([])
  const [lnAddrsText, setLnAddrsText] = useState('')
  const [enableIPLists, setEnableIPLists] = useState(false)

  // SSH form
  const [sshHost, setSshHost] = useState('')
  const [sshPort, setSshPort] = useState('22')
  const [grantId, setGrantId] = useState('0')

  // Add IP dialog
  const [addIPOpen, setAddIPOpen] = useState(false)
  const [editingIP, setEditingIP] = useState<NodeDetail['ipAddresses'][number] | null>(null)
  const [newIP, setNewIP] = useState('')
  const [newIPName, setNewIPName] = useState('')
  const [newIPDescription, setNewIPDescription] = useState('')
  const [newIPBackup, setNewIPBackup] = useState('')
  const [newIPCanAccess, setNewIPCanAccess] = useState(true)
  const [newIPIsUp, setNewIPIsUp] = useState(true)
  const [newIPIsOn, setNewIPIsOn] = useState(true)
  const [newIPClusters, setNewIPClusters] = useState<number[]>([])
  const [uninstallOpen, setUninstallOpen] = useState(false)
  const [installers, setInstallers] = useState<{ name: string; os: string; arch: string; version: string }[]>([])
  const [suggestedPorts, setSuggestedPorts] = useState<number[]>([])

  const runInspect = useCallback(async () => {
    if (!clusterId || !nodeId) return
    setInspectLoading(true)
    setInspectError('')
    try {
      const info = await api.post<InspectNodeInfo>(`/clusters/${clusterId}/nodes/inspect`, {
        nodeId: Number(nodeId),
      })
      setInspectInfo(info)
    } catch (err) {
      setInspectError(err instanceof ApiError ? err.message : '检查节点失败')
    } finally {
      setInspectLoading(false)
    }
  }, [clusterId, nodeId])

  const load = useCallback(async () => {
    if (!clusterId || !nodeId) return
    setLoading(true)
    setError('')
    try {
      const [detail, grantRes, groupRes, regionRes, clusterRes] = await Promise.all([
        api.get<NodeDetail>(`/clusters/${clusterId}/nodes/${nodeId}`),
        api.get<PagedResult<OptionItem>>('/clusters/grants', { page: 1, size: 100 }),
        api.get<{ items: OptionItem[] }>(`/clusters/${clusterId}/groups`),
        api.get<{ items: OptionItem[] }>('/clusters/regions'),
        api.get<{ items: OptionItem[] }>('/clusters/options'),
      ])
      setNode(detail)
      setGrants(grantRes.items)
      setGroups(groupRes.items)
      setRegions(regionRes.items)
      setClusters(clusterRes.items ?? [])

      setName(detail.name)
      setGroupId(String(detail.groupId || 0))
      setRegionId(String(detail.regionId || 0))
      setIsOn(detail.isOn)
      setLevel(String(detail.level || 0))
      setSecondaryClusterIds((detail.secondaryClusters ?? []).map((c) => c.id))
      setLnAddrsText((detail.lnAddrs ?? []).join('\n'))
      setEnableIPLists(Boolean(detail.enableIPLists))
      setSshHost(detail.ssh.host || '')
      setSshPort(String(detail.ssh.port || 22))
      setGrantId(String(detail.ssh.grantId || 0))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载节点详情失败')
    } finally {
      setLoading(false)
    }
  }, [clusterId, nodeId])

  useEffect(() => {
    void load()
    void runInspect()
    api
      .get<{ items: { name: string; os: string; arch: string; version: string }[] }>('/clusters/installers')
      .then((res) => setInstallers(res.items ?? []))
      .catch(() => setInstallers([]))
  }, [load, runInspect])

  async function saveBasic() {
    if (!clusterId || !nodeId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/clusters/${clusterId}/nodes/${nodeId}`, {
        name,
        groupId: Number(groupId) || 0,
        regionId: Number(regionId) || 0,
        isOn,
        level: Number(level) || 0,
        secondaryNodeClusterIds: secondaryClusterIds,
        lnAddrs: lnAddrsText
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        enableIPLists,
      })
      setNotice('节点基础信息已更新')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function saveSSH() {
    if (!clusterId || !nodeId || !node) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/clusters/${clusterId}/nodes/${nodeId}/ssh`, {
        loginId: node.ssh.loginId,
        host: sshHost,
        port: Number(sshPort) || 22,
        grantId: Number(grantId) || 0,
      })
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存 SSH设置失败')
    } finally {
      setSaving(false)
    }
  }

  async function runAction(action: 'start' | 'stop' | 'upgrade' | 'install' | 'up') {
    if (!clusterId || !nodeId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/clusters/${clusterId}/nodes/${nodeId}/${action}`)
      setNotice(
        action === 'start'
          ? '已发送启动指令'
          : action === 'stop'
            ? '已发送停止指令'
            : action === 'up'
              ? '节点已手动上线'
              : action === 'upgrade'
                ? '已触发远程升级'
                : '已启动远程安装任务',
      )
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    } finally {
      setSaving(false)
    }
  }

  async function refreshStatus() {
    if (!clusterId || !nodeId) return
    try {
      const res = await api.get<{ isInstalled: boolean; installStatus: NodeDetail['installStatus'] }>(
        `/clusters/${clusterId}/nodes/${nodeId}/status`,
      )
      setNode((prev) =>
        prev ? { ...prev, isInstalled: res.isInstalled, installStatus: res.installStatus } : prev,
      )
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '刷新节点状态失败')
    }
  }

  async function updateInstalled(isInstalled: boolean) {
    if (!clusterId || !nodeId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/clusters/${clusterId}/nodes/${nodeId}/installed`, { isInstalled })
      setNotice(isInstalled ? '已标记为已安装' : '已标记为未安装')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新安装状态失败')
    } finally {
      setSaving(false)
    }
  }

  async function uninstallNode() {
    if (!clusterId || !nodeId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/clusters/${clusterId}/nodes/${nodeId}/uninstall`)
      setUninstallOpen(false)
      setNotice('已执行卸载')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '卸载失败')
    } finally {
      setSaving(false)
    }
  }

  async function testSSH() {
    if (!grantId || grantId === '0') {
      setError('请选择 SSH 登录认证')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await api.post<{ isOk: boolean; error?: string }>(`/clusters/grants/${grantId}/test`, {
        host: sshHost.trim(),
        port: Number(sshPort) || 22,
      })
      if (res.isOk) {
        setNotice('SSH连接测试成功')
      } else {
        setError('SSH连接测试失败：' + (res.error || '未知错误'))
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'SSH连接测试失败')
    } finally {
      setSaving(false)
    }
  }

  async function suggestLoginPorts() {
    if (!sshHost.trim()) return
    try {
      const res = await api.post<{ ports: number[]; availablePorts: number[] }>('/clusters/suggest-login-ports', {
        host: sshHost.trim(),
      })
      const ports = res.availablePorts?.length ? res.availablePorts : res.ports ?? []
      setSuggestedPorts(ports)
      if (ports.length > 0 && !res.availablePorts?.length) {
        setSshPort(String(ports[0]))
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '获取建议端口失败')
    }
  }

  function openAddIP() {
    setEditingIP(null)
    setNewIP('')
    setNewIPName('')
    setNewIPDescription('')
    setNewIPBackup('')
    setNewIPCanAccess(true)
    setNewIPIsUp(true)
    setNewIPIsOn(true)
    setNewIPClusters([])
    setAddIPOpen(true)
  }
  function openEditIP(addr: NodeDetail['ipAddresses'][number]) {
    setEditingIP(addr)
    setNewIP(addr.ip)
    setNewIPName(addr.name || '')
    setNewIPDescription(addr.description || '')
    setNewIPBackup(addr.backupIP || '')
    setNewIPCanAccess(addr.canAccess)
    setNewIPIsUp(addr.isUp)
    setNewIPIsOn(addr.isOn)
    setNewIPClusters((addr.clusters ?? []).map((c) => c.id))
    setAddIPOpen(true)
  }
  async function addIPAddress() {
    if (!clusterId || !nodeId) return
    setSaving(true)
    try {
      const payload = {
        ip: newIP,
        name: newIPName,
        description: newIPDescription,
        backupIP: newIPBackup,
        canAccess: newIPCanAccess,
        isUp: newIPIsUp,
        isOn: newIPIsOn,
        nodeClusterIds: newIPClusters,
      }
      if (editingIP) {
        await api.put(`/clusters/${clusterId}/nodes/${nodeId}/ip-addresses/${editingIP.id}`, payload)
      } else {
        await api.post(`/clusters/${clusterId}/nodes/${nodeId}/ip-addresses`, payload)
      }
      setAddIPOpen(false)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存 IP 失败')
    } finally {
      setSaving(false)
    }
  }

  async function deleteIPAddress(addressId: number) {
    if (!clusterId || !nodeId) return
    try {
      await api.delete(`/clusters/${clusterId}/nodes/${nodeId}/ip-addresses/${addressId}`)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除 IP 失败')
    }
  }

  if (loading && !node) {
    return <LoadingState />
  }

  const manualConfigYaml = node
    ? `rpc.endpoints: [${node.apiEndpoints.map((e) => `"${e}"`).join(', ')}]\nnodeId: "${node.uniqueId}"\nsecret: "${node.secret}"`
    : ''

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate(`/clusters/${clusterId}`)}>
            返回集群 {node?.clusterName}
          </Button>
        }
        title={node?.name || '节点详情'}
        description={
          node
            ? `Unique ID: ${node.uniqueId} · 版本 ${node.status?.buildVersion ? `v${node.status.buildVersion}` : '未知'}`
            : undefined
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/clusters/${clusterId}/nodes/${nodeId}/settings/ssh`)}
            >
              节点设置
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/clusters/logs?nodeId=${nodeId}`)}
            >
              运行日志
            </Button>
            {node && !node.isUp && (
              <Button variant="secondary" size="sm" disabled={saving} onClick={() => runAction('up')}>
                上线
              </Button>
            )}
            {node?.isInstalled && (
              <Button variant="secondary" size="sm" disabled={saving} onClick={() => setUninstallOpen(true)}>
                卸载
              </Button>
            )}
            <Button variant="secondary" size="sm" icon={PlayIcon} disabled={saving} onClick={() => runAction('start')}>
              启动
            </Button>
            <Button variant="secondary" size="sm" icon={StopIcon} disabled={saving} onClick={() => runAction('stop')}>
              停止
            </Button>
            <Button variant="secondary" size="sm" disabled={saving} onClick={() => runAction('upgrade')}>
              远程升级
            </Button>
          </div>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      <Tabs className="w-fit max-w-full"
        variant="underline"
        value={tab}
        onValueChange={setTab}
        tabs={[
          { value: 'detail', label: '节点详情' },
          { value: 'ssh', label: 'SSH设置' },
          { value: 'install', label: '安装节点' },
          { value: 'basic', label: '基础设置' },
        ]}
      />

      {tab === 'detail' && node && (
        <div className="flex flex-col gap-6">
          <LayerCard className="p-4">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="flex flex-col gap-1">
                <Text variant="secondary" size="xs">
                  运行状态
                </Text>
                <div>
                  <StatusBadge active={Boolean(node.status?.isActive)} activeText="在线" inactiveText="离线" />
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <Text variant="secondary" size="xs">
                  CPU 使用率
                </Text>
                <Text size="sm">{formatPercent((node.status?.cpuUsage ?? 0) * 100)}</Text>
              </div>
              <div className="flex flex-col gap-1">
                <Text variant="secondary" size="xs">
                  内存使用率
                </Text>
                <Text size="sm">{formatPercent((node.status?.memUsage ?? 0) * 100)}</Text>
              </div>
              <div className="flex flex-col gap-1">
                <Text variant="secondary" size="xs">
                  1 分钟负载
                </Text>
                <Text size="sm">{(node.status?.load1m ?? 0).toFixed(2)}</Text>
              </div>
            </div>
          </LayerCard>

          <LayerCard className="p-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="flex flex-col gap-1">
                <Text variant="secondary" size="xs">节点级别</Text>
                <Text size="sm">{node.level === 1 ? 'L1' : node.level === 2 ? 'L2' : '默认'}</Text>
              </div>
              <div className="flex flex-col gap-1">
                <Text variant="secondary" size="xs">主 / 从集群</Text>
                <Text size="sm">
                  {[node.clusterName, ...(node.secondaryClusters ?? []).map((c) => c.name)].filter(Boolean).join(' / ') || '-'}
                </Text>
              </div>
              <div className="flex flex-col gap-1">
                <Text variant="secondary" size="xs">Ln 地址</Text>
                <Text size="sm">{(node.lnAddrs ?? []).join(', ') || '-'}</Text>
              </div>
              <div className="flex flex-col gap-1">
                <Text variant="secondary" size="xs">DNS 线路</Text>
                <Text size="sm">{(node.dnsRoutes ?? []).map((r) => r.name || r.code).join(', ') || '-'}</Text>
              </div>
              <div className="flex flex-col gap-1">
                <Text variant="secondary" size="xs">最大 CPU</Text>
                <Text size="sm">{node.maxCPU || 0}</Text>
              </div>
              <div className="flex flex-col gap-1">
                <Text variant="secondary" size="xs">缓存目录</Text>
                <Text size="sm">{node.cacheDiskDir || '-'}</Text>
              </div>
              <div className="flex flex-col gap-1">
                <Text variant="secondary" size="xs">同步 IP名单</Text>
                <Text size="sm">{node.enableIPLists ? '启用' : '停用'}</Text>
              </div>
              <div className="flex flex-col gap-1">
                <Text variant="secondary" size="xs">最大磁盘 / 内存缓存</Text>
                <Text size="sm">
                  {node.maxCacheDiskCapacity ? `${node.maxCacheDiskCapacity.count}${node.maxCacheDiskCapacity.unit}` : '-'} /{' '}
                  {node.maxCacheMemoryCapacity ? `${node.maxCacheMemoryCapacity.count}${node.maxCacheMemoryCapacity.unit}` : '-'}
                </Text>
              </div>
            </div>
          </LayerCard>

          <NodeInspectInfo
            info={inspectInfo}
            loading={inspectLoading}
            error={inspectError}
            onRefresh={() => void runInspect()}
          />

          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <Text variant="heading" as="h3">
                IP地址列表
              </Text>
              <Button variant="secondary" size="sm" icon={PlusIcon} onClick={openAddIP}>
                添加 IP
              </Button>
            </div>
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>IP地址</Table.Head>
                  <Table.Head>备注 / 描述</Table.Head>
                  <Table.Head>备用 IP</Table.Head>
                  <Table.Head>专属集群</Table.Head>
                  <Table.Head>状态</Table.Head>
                  <Table.Head className="w-24">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {node.ipAddresses.map((addr) => (
                  <Table.Row key={addr.id}>
                    <Table.Cell>{addr.ip}</Table.Cell>
                    <Table.Cell>{[addr.name, addr.description].filter(Boolean).join(' / ') || '-'}</Table.Cell>
                    <Table.Cell>{addr.backupIP || '-'}</Table.Cell>
                    <Table.Cell>{(addr.clusters ?? []).map((c) => c.name).join(', ') || '全部'}</Table.Cell>
                    <Table.Cell>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={addr.canAccess ? 'success' : 'secondary'}>
                          {addr.canAccess ? '可访问' : '不公开'}
                        </Badge>
                        {!addr.isOn && <Badge variant="secondary">停用</Badge>}
                        {!addr.isUp && <Badge variant="secondary">未上线</Badge>}
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex gap-1">
                        <IconActionButton label="修改 IP" icon={PencilSimpleIcon} onClick={() => openEditIP(addr)} />
                        <IconActionButton
                          label="删除 IP"
                          icon={TrashIcon}
                          onClick={() => deleteIPAddress(addr.id)}
                        />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </section>
        </div>
      )}

      {tab === 'ssh' && (
        <LayerCard className="p-6">
          <div className="flex max-w-xl flex-col gap-4">
            <div className="flex flex-col gap-1">
              <Input label="SSH主机地址 *" value={sshHost} onChange={(e) => setSshHost(e.target.value)} />
              <Text variant="secondary" size="xs">比如192.168.1.100。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-end gap-2">
                <Input
                  label="SSH端口 *"
                  type="number"
                  className="flex-1"
                  value={sshPort}
                  onChange={(e) => setSshPort(e.target.value)}
                />
                <Button variant="secondary" size="sm" loading={saving} onClick={() => void suggestLoginPorts()}>
                  检测可用端口
                </Button>
              </div>
              <Text variant="secondary" size="xs">比如22。</Text>
            </div>
            {suggestedPorts.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Text variant="secondary" size="xs">
                  可能端口:
                </Text>
                {suggestedPorts.map((port) => (
                  <Button key={port} variant="ghost" size="sm" onClick={() => setSshPort(String(port))}>
                    {port}
                  </Button>
                ))}
              </div>
            )}
            <Select
              label="SSH 登录认证 *"
              value={grantId}
              onValueChange={(val) => setGrantId(String(val ?? '0'))}
              items={grants.map((g) => ({ value: String(g.id), label: g.name }))}
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" loading={saving} onClick={saveSSH}>
                保存
              </Button>
              <Button variant="secondary" loading={saving} onClick={() => void testSSH()}>
                测试 SSH连接
              </Button>
            </div>
          </div>
        </LayerCard>
      )}

      {tab === 'install' && node && (
        <div className="flex flex-col gap-4">
          <LayerCard className="p-6">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Text variant="heading" as="h3">
                  安装状态
                </Text>
                <Badge variant={node.isInstalled ? 'success' : 'secondary'}>
                  {node.isInstalled ? '已安装' : '未安装'}
                </Badge>
              </div>
              {node.installStatus && (
                <Text variant="secondary" size="sm">
                  {node.installStatus.isRunning
                    ? '正在安装...'
                    : node.installStatus.isFinished
                      ? node.installStatus.isOk
                        ? '安装完成'
                        : `安装失败: ${node.installStatus.error || node.installStatus.errorCode}`
                      : '等待安装'}
                </Text>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => void refreshStatus()}>
                  刷新状态
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={saving}
                  onClick={() => void updateInstalled(!node.isInstalled)}
                >
                  {node.isInstalled ? '修改为未安装' : '已完成安装'}
                </Button>
              </div>
            </div>
          </LayerCard>

          {!node.isInstalled && (
            <LayerCard className="p-6">
              <div className="flex flex-col gap-3">
                <Text variant="heading" as="h3">
                  方式一：通过 SSH 远程安装
                </Text>
                <Text variant="secondary" size="sm">
                  使用已配置的 SSH连接信息自动下载并安装边缘节点服务。
                </Text>
                <div>
                  <Button variant="primary" loading={saving} onClick={() => runAction('install')}>
                    开始远程安装
                  </Button>
                </div>
              </div>
            </LayerCard>
          )}

          <LayerCard className="p-6">
            <div className="flex flex-col gap-3">
              <Text variant="heading" as="h3">
                方式二：手动安装配置 (configs/api_node.yaml)
              </Text>
              <Text variant="secondary" size="sm">
                将边缘节点安装包解压到目标服务器后，将以下内容写入 configs/api_node.yaml 并执行 bin/edge-node start。
              </Text>
              <pre className="overflow-x-auto whitespace-pre rounded-lg border border-kumo-line bg-kumo-recessed p-3 font-mono text-xs leading-relaxed text-kumo-default">
                {manualConfigYaml}
              </pre>
              <Text variant="secondary" size="xs">每个节点的配置文件内容均不相同，不能混用。</Text>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard?.writeText(manualConfigYaml).then(() => setNotice('已复制到剪贴板'))
                  }}
                >
                  复制配置
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const blob = new Blob([manualConfigYaml], { type: 'text/yaml' })
                    const link = document.createElement('a')
                    link.href = URL.createObjectURL(blob)
                    link.download = 'api_node.yaml'
                    link.click()
                    URL.revokeObjectURL(link.href)
                  }}
                >
                  下载 api_node.yaml
                </Button>
              </div>
            </div>
          </LayerCard>

          {installers.length > 0 && (
            <section className="flex flex-col gap-3">
              <Text variant="heading" as="h3">
                下载安装文件
              </Text>
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>文件名</Table.Head>
                    <Table.Head>操作系统</Table.Head>
                    <Table.Head>CPU 架构</Table.Head>
                    <Table.Head>版本</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {installers.map((file) => (
                    <Table.Row key={file.name}>
                      <Table.Cell>
                        <a
                          className="hover:underline"
                          href={`/api/v1/clusters/download-installer?name=${encodeURIComponent(file.name)}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {file.name}
                        </a>
                      </Table.Cell>
                      <Table.Cell>{file.os}</Table.Cell>
                      <Table.Cell>{file.arch}</Table.Cell>
                      <Table.Cell>v{file.version}</Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            </section>
          )}
        </div>
      )}

      {tab === 'basic' && (
        <LayerCard className="p-6">
          <div className="flex max-w-xl flex-col gap-4">
            <Input label="节点名称" value={name} onChange={(e) => setName(e.target.value)} />
            <div className="flex flex-col gap-1">
              <Select
                label="节点分组"
                value={groupId}
                onValueChange={(val) => setGroupId(String(val ?? '0'))}
                items={[
                  { value: '0', label: '无分组' },
                  ...groups.map((g) => ({ value: String(g.id), label: g.name })),
                ]}
              />
              <Text variant="secondary" size="xs">用来筛选节点，同时可以在分组中设置二级缓存节点。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Select
                label="所在区域"
                value={regionId}
                onValueChange={(val) => setRegionId(String(val ?? '0'))}
                items={[
                  { value: '0', label: '无区域' },
                  ...regions.map((r) => ({ value: String(r.id), label: r.name })),
                ]}
              />
              <Text variant="secondary" size="xs">设置区域后可以根据区域进行流量统计和计费。</Text>
            </div>
            <Select
              label="节点级别"
              value={level}
              onValueChange={(v) => setLevel(String(v ?? '0'))}
              items={[
                { value: '0', label: '默认' },
                { value: '1', label: 'L1 一级节点' },
                { value: '2', label: 'L2 二级节点' },
              ]}
            />
            <div className="flex flex-col gap-2">
              <Text size="sm">从集群</Text>
              <div className="flex flex-wrap gap-2">
                {clusters
                  .filter((c) => c.id !== node?.clusterId)
                  .map((c) => (
                    <label key={c.id} className="flex items-center gap-1.5 text-sm">
                      <input
                        type="checkbox"
                        checked={secondaryClusterIds.includes(c.id)}
                        onChange={(e) =>
                          setSecondaryClusterIds((prev) => (e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)))
                        }
                      />
                      {c.name}
                    </label>
                  ))}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Textarea
                label="Ln 节点访问地址（每行一个）"
                rows={3}
                value={lnAddrsText}
                onChange={(e) => setLnAddrsText(e.target.value)}
              />
              <Text variant="secondary" size="xs">如果不为空，边缘节点访问当前L2节点时将会使用这些IP地址；如果没有设置，将会使用当前节点已经填写的IP地址。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Switch label="同步 IP名单" checked={enableIPLists} onCheckedChange={setEnableIPLists} />
              <Text variant="secondary" size="xs">选中后，表示启用IP名单同步，包括来自管理员、用户添加的IP名单，以及其他节点系统自动拦截的IP名单。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Switch label="启用节点" checked={isOn} onCheckedChange={setIsOn} />
              <Text variant="secondary" size="xs">如果不启用此节点，此节点上的所有网站将不能访问。</Text>
            </div>
            <div>
              <Button variant="primary" loading={saving} onClick={saveBasic}>
                保存
              </Button>
            </div>
          </div>
        </LayerCard>
      )}

      <FormDialog
        open={addIPOpen}
        onOpenChange={setAddIPOpen}
        title={editingIP ? '修改 IP地址' : '添加 IP地址'}
        submitText={editingIP ? '保存' : '添加'}
        loading={saving}
        onSubmit={addIPAddress}
      >
        <div className="flex flex-col gap-1">
          <Input label="IP地址 / CIDR / IP 范围" placeholder="例如：1.2.3.4 或 1.2.3.0/24" value={newIP} onChange={(e) => setNewIP(e.target.value)} />
          <Text variant="secondary" size="xs">
            {editingIP
              ? '只支持单个IP。'
              : '支持单个IP、CIDR格式的一组IP（位数不能小于24）、IP范围（类似于x.x.x.x-x.x.x.x，最多只取256个）等。'}
          </Text>
        </div>
        <Input label="备注" value={newIPName} onChange={(e) => setNewIPName(e.target.value)} />
        <Input label="描述" value={newIPDescription} onChange={(e) => setNewIPDescription(e.target.value)} />
        <Input label="备用 IP" value={newIPBackup} onChange={(e) => setNewIPBackup(e.target.value)} />
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap gap-4">
            <Switch label="公开访问" checked={newIPCanAccess} onCheckedChange={setNewIPCanAccess} />
            <Switch label="已上线" checked={newIPIsUp} onCheckedChange={setNewIPIsUp} />
            {editingIP && <Switch label="启用" checked={newIPIsOn} onCheckedChange={setNewIPIsOn} />}
          </div>
          <Text variant="secondary" size="xs">是否为可以公开访问的IP，如果选中表示当前IP可以被公开访问，并可被加入到DNS解析记录中。</Text>
          {editingIP && <Text variant="secondary" size="xs">选中表示当前IP有效。</Text>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Text size="sm">专属集群：</Text>
          {clusters.map((c) => (
            <label key={c.id} className="flex items-center gap-1 text-sm">
              <input
                type="checkbox"
                checked={newIPClusters.includes(c.id)}
                onChange={(e) =>
                  setNewIPClusters((prev) => (e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)))
                }
              />
              {c.name}
            </label>
          ))}
        </div>
      </FormDialog>

      <ConfirmDialog
        open={uninstallOpen}
        onOpenChange={setUninstallOpen}
        title="卸载节点"
        description="确定要卸载当前节点吗？此操作将会删除节点上除缓存以外的相关文件。"
        confirmText="卸载"
        loading={saving}
        onConfirm={uninstallNode}
      />
    </div>
  )
}
