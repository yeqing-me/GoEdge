import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@cloudflare/kumo/components/table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeftIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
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
import { formatPercent } from '@/lib/format'

interface ClusterDetail {
  id: number
  name: string
  installDir: string
  grantId: number
  timeZone: string
  nodeMaxThreads: number
  autoOpenPorts: boolean
  autoRemoteStart: boolean
  autoInstallNftables: boolean
  autoEnableBBR: boolean
  autoSystemTuning: boolean
  autoTrimDisks: boolean
  maxConcurrentReads: number
  maxConcurrentWrites: number
  clock: { autoSync: boolean; server: string }
  sshParams: { port: number }
  countNodes: number
  countActiveNodes: number
  countServers: number
}

interface NodeItem {
  id: number
  name: string
  isOn: boolean
  isUp: boolean
  isInstalled: boolean
  isActive: boolean
  cpuUsage: number
  memUsage: number
  load1m: number
  version: string
  groupName: string
  regionName: string
  ipAddresses: { id: number; ip: string; name: string; canAccess: boolean; isOn: boolean; isUp: boolean }[]
}

interface GroupItem {
  id: number
  name: string
}

interface GrantOption {
  id: number
  name: string
}

export function ClusterDetailPage() {
  const { clusterId } = useParams()
  const navigate = useNavigate()
  const [tab, setTab] = useState('nodes')
  const [cluster, setCluster] = useState<ClusterDetail | null>(null)
  const [nodes, setNodes] = useState<PagedResult<NodeItem> | null>(null)
  const [groups, setGroups] = useState<GroupItem[]>([])
  const [grants, setGrants] = useState<GrantOption[]>([])
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)

  // Settings form
  const [name, setName] = useState('')
  const [installDir, setInstallDir] = useState('')
  const [grantId, setGrantId] = useState<string>('0')
  const [sshPort, setSshPort] = useState('22')
  const [timeZone, setTimeZone] = useState('Asia/Shanghai')
  const [autoOpenPorts, setAutoOpenPorts] = useState(true)
  const [autoRemoteStart, setAutoRemoteStart] = useState(true)
  const [autoInstallNftables, setAutoInstallNftables] = useState(true)
  const [autoEnableBBR, setAutoEnableBBR] = useState(true)
  const [autoSystemTuning, setAutoSystemTuning] = useState(true)
  const [autoTrimDisks, setAutoTrimDisks] = useState(false)
  const [clockAutoSync, setClockAutoSync] = useState(false)
  const [clockServer, setClockServer] = useState('')

  // Groups dialog
  const [groupDialogOpen, setGroupDialogOpen] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const [deleteNodeTarget, setDeleteNodeTarget] = useState<NodeItem | null>(null)

  const loadCluster = useCallback(async () => {
    if (!clusterId) return
    setLoading(true)
    setError('')
    try {
      const [detail, nodePage, groupRes, grantRes] = await Promise.all([
        api.get<ClusterDetail>(`/clusters/${clusterId}`),
        api.get<PagedResult<NodeItem>>(`/clusters/${clusterId}/nodes`, { page, size: 20 }),
        api.get<{ items: GroupItem[] }>(`/clusters/${clusterId}/groups`),
        api.get<PagedResult<GrantOption>>('/clusters/grants', { page: 1, size: 100 }),
      ])
      setCluster(detail)
      setNodes(nodePage)
      setGroups(groupRes.items)
      setGrants(grantRes.items)

      setName(detail.name)
      setInstallDir(detail.installDir || '')
      setGrantId(String(detail.grantId || 0))
      setSshPort(String(detail.sshParams?.port || 22))
      setTimeZone(detail.timeZone || 'Asia/Shanghai')
      setAutoOpenPorts(detail.autoOpenPorts)
      setAutoRemoteStart(detail.autoRemoteStart)
      setAutoInstallNftables(detail.autoInstallNftables)
      setAutoEnableBBR(detail.autoEnableBBR)
      setAutoSystemTuning(detail.autoSystemTuning)
      setAutoTrimDisks(detail.autoTrimDisks)
      setClockAutoSync(detail.clock?.autoSync ?? false)
      setClockServer(detail.clock?.server ?? '')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载集群信息失败')
    } finally {
      setLoading(false)
    }
  }, [clusterId, page])

  useEffect(() => {
    void loadCluster()
  }, [loadCluster])

  async function saveSettings() {
    if (!clusterId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/clusters/${clusterId}`, {
        name,
        installDir,
        grantId: Number(grantId) || 0,
        sshPort: Number(sshPort) || 22,
        timeZone,
        autoOpenPorts,
        autoRemoteStart,
        autoInstallNftables,
        autoEnableBBR,
        autoSystemTuning,
        autoTrimDisks,
        clockAutoSync,
        clockServer,
      })
      setNotice('集群基础设置已保存')
      void loadCluster()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存设置失败')
    } finally {
      setSaving(false)
    }
  }

  async function createGroup() {
    if (!clusterId) return
    setSaving(true)
    try {
      await api.post(`/clusters/${clusterId}/groups`, { name: newGroupName })
      setNewGroupName('')
      setGroupDialogOpen(false)
      void loadCluster()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建分组失败')
    } finally {
      setSaving(false)
    }
  }

  async function deleteGroup(groupId: number) {
    if (!clusterId) return
    try {
      await api.delete(`/clusters/${clusterId}/groups/${groupId}`)
      void loadCluster()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除分组失败')
    }
  }

  async function deleteNode() {
    if (!clusterId || !deleteNodeTarget) return
    setSaving(true)
    try {
      await api.delete(`/clusters/${clusterId}/nodes/${deleteNodeTarget.id}`)
      setDeleteNodeTarget(null)
      void loadCluster()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除节点失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !cluster) {
    return <LoadingState />
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/clusters')}>
            返回集群列表
          </Button>
        }
        title={cluster?.name || '集群详情'}
        description={
          cluster
            ? `在线节点 ${cluster.countActiveNodes}/${cluster.countNodes} · 关联网站 ${cluster.countServers}`
            : undefined
        }
        actions={
          <Button
            variant="primary"
            size="sm"
            icon={PlusIcon}
            onClick={() => navigate(`/clusters/${clusterId}/nodes/create`)}
          >
            创建节点
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadCluster} />}
      {notice && <SuccessBanner message={notice} />}

      <Tabs
        variant="underline"
        value={tab}
        onValueChange={setTab}
        tabs={[
          { value: 'nodes', label: '边缘节点' },
          { value: 'settings', label: '集群基础设置' },
          { value: 'groups', label: '节点分组' },
        ]}
      />

      {tab === 'nodes' && (
        <>
          {!nodes || nodes.items.length === 0 ? (
            <EmptyState
              title="暂无边缘节点"
              description="点击右上角创建并部署边缘节点。"
              action={
                <Button
                  variant="primary"
                  size="sm"
                  icon={PlusIcon}
                  onClick={() => navigate(`/clusters/${clusterId}/nodes/create`)}
                >
                  创建节点
                </Button>
              }
            />
          ) : (
            <LayerCard className="p-4">
              <div className="overflow-x-auto">
                <Table>
                  <Table.Header>
                    <Table.Row>
                      <Table.Head>节点名称</Table.Head>
                      <Table.Head>IP 地址</Table.Head>
                      <Table.Head>状态</Table.Head>
                      <Table.Head>CPU / 内存 / 负载</Table.Head>
                      <Table.Head>版本</Table.Head>
                      <Table.Head className="w-36">操作</Table.Head>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {nodes.items.map((node) => (
                      <Table.Row key={node.id}>
                        <Table.Cell>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate(`/clusters/${clusterId}/nodes/${node.id}`)}
                          >
                            {node.name}
                          </Button>
                        </Table.Cell>
                        <Table.Cell>
                          <div className="flex flex-wrap gap-1">
                            {node.ipAddresses.length > 0 ? (
                              node.ipAddresses.map((addr) => (
                                <Badge key={addr.id} variant="secondary">
                                  {addr.ip}
                                </Badge>
                              ))
                            ) : (
                              <Text variant="secondary" size="xs">
                                -
                              </Text>
                            )}
                          </div>
                        </Table.Cell>
                        <Table.Cell>
                          <div className="flex flex-wrap items-center gap-1">
                            <StatusBadge active={node.isActive} activeText="在线" inactiveText="离线" />
                            {!node.isInstalled && <Badge variant="beta">未安装</Badge>}
                          </div>
                        </Table.Cell>
                        <Table.Cell>
                          <Text variant="secondary" size="xs">
                            {node.isActive
                              ? `${formatPercent(node.cpuUsage * 100)} / ${formatPercent(node.memUsage * 100)} / ${node.load1m.toFixed(2)}`
                              : '-'}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Text variant="secondary" size="xs">
                            {node.version ? `v${node.version}` : '-'}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => navigate(`/clusters/${clusterId}/nodes/${node.id}`)}
                            >
                              详情
                            </Button>
                            <IconActionButton
                              label="删除节点"
                              icon={TrashIcon}
                              onClick={() => setDeleteNodeTarget(node)}
                            />
                          </div>
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table>
              </div>
              <PaginationBar page={nodes.page} perPage={nodes.size} total={nodes.total} onPageChange={setPage} />
            </LayerCard>
          )}
        </>
      )}

      {tab === 'settings' && (
        <LayerCard className="p-6">
          <div className="flex max-w-2xl flex-col gap-5">
            <Input label="集群名称" value={name} onChange={(e) => setName(e.target.value)} />
            <Input
              label="默认安装目录"
              placeholder="/usr/local/goedge"
              value={installDir}
              onChange={(e) => setInstallDir(e.target.value)}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="默认 SSH 认证"
                value={grantId}
                onValueChange={(val) => setGrantId(String(val ?? '0'))}
                items={[
                  { value: '0', label: '不指定' },
                  ...grants.map((g) => ({ value: String(g.id), label: g.name })),
                ]}
              />
              <Input
                label="默认 SSH 端口"
                type="number"
                value={sshPort}
                onChange={(e) => setSshPort(e.target.value)}
              />
            </div>
            <Input label="集群时区" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} />

            <div className="flex flex-col gap-3 border-t border-kumo-line pt-4">
              <Switch
                label="自动放行端口"
                checked={autoOpenPorts}
                onCheckedChange={setAutoOpenPorts}
              />
              <Switch
                label="自动远程启动节点"
                checked={autoRemoteStart}
                onCheckedChange={setAutoRemoteStart}
              />
              <Switch
                label="自动安装 nftables"
                checked={autoInstallNftables}
                onCheckedChange={setAutoInstallNftables}
              />
              <Switch
                label="自动启用 BBR"
                checked={autoEnableBBR}
                onCheckedChange={setAutoEnableBBR}
              />
              <Switch
                label="自动系统参数调优"
                checked={autoSystemTuning}
                onCheckedChange={setAutoSystemTuning}
              />
              <Switch
                label="自动 SSD TRIM"
                checked={autoTrimDisks}
                onCheckedChange={setAutoTrimDisks}
              />
              <Switch
                label="自动同步节点时钟（chrony + 时区同步）"
                checked={clockAutoSync}
                onCheckedChange={setClockAutoSync}
              />
              {clockAutoSync && (
                <Input
                  label="NTP 时钟服务器（留空默认 pool.ntp.org）"
                  placeholder="pool.ntp.org"
                  value={clockServer}
                  onChange={(e) => setClockServer(e.target.value)}
                />
              )}
            </div>

            <div>
              <Button variant="primary" loading={saving} onClick={saveSettings}>
                保存设置
              </Button>
            </div>
          </div>
        </LayerCard>
      )}

      {tab === 'groups' && (
        <LayerCard className="p-4">
          <div className="mb-4 flex items-center justify-between">
            <Text variant="heading" as="h2">
              节点分组
            </Text>
            <Button variant="primary" size="sm" icon={PlusIcon} onClick={() => setGroupDialogOpen(true)}>
              新建分组
            </Button>
          </div>
          {groups.length === 0 ? (
            <Text variant="secondary" size="sm">
              暂无节点分组
            </Text>
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>分组名称</Table.Head>
                  <Table.Head className="w-24">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {groups.map((g) => (
                  <Table.Row key={g.id}>
                    <Table.Cell>{g.name}</Table.Cell>
                    <Table.Cell>
                      <IconActionButton label="删除分组" icon={TrashIcon} onClick={() => deleteGroup(g.id)} />
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </LayerCard>
      )}

      <FormDialog
        open={groupDialogOpen}
        onOpenChange={setGroupDialogOpen}
        title="新建节点分组"
        submitText="创建"
        loading={saving}
        onSubmit={createGroup}
      >
        <Input label="分组名称" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} />
      </FormDialog>

      <ConfirmDialog
        open={deleteNodeTarget !== null}
        onOpenChange={(open) => !open && setDeleteNodeTarget(null)}
        title="删除节点"
        description={`确定要删除边缘节点「${deleteNodeTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={deleteNode}
      />
    </div>
  )
}
