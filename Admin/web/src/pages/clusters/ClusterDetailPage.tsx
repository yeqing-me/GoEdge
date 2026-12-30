import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon, Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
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
  countNodes?: number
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
  const [regions, setRegions] = useState<GroupItem[]>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [nodeKeyword, setNodeKeyword] = useState('')
  const [nodeSearchInput, setNodeSearchInput] = useState('')
  const [nodeGroupId, setNodeGroupId] = useState('0')
  const [nodeRegionId, setNodeRegionId] = useState('0')
  const [nodeActiveState, setNodeActiveState] = useState('-1')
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
  const [nodeMaxThreads, setNodeMaxThreads] = useState('0')
  const [maxConcurrentReads, setMaxConcurrentReads] = useState('0')
  const [maxConcurrentWrites, setMaxConcurrentWrites] = useState('0')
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
  const [editingGroupId, setEditingGroupId] = useState<number | null>(null)
  const [newGroupName, setNewGroupName] = useState('')
  const [batchOpen, setBatchOpen] = useState(false)
  const [batchIPList, setBatchIPList] = useState('')
  const [batchGroupId, setBatchGroupId] = useState('0')
  const [batchRegionId, setBatchRegionId] = useState('0')
  const [deleteNodeTarget, setDeleteNodeTarget] = useState<NodeItem | null>(null)

  const loadCluster = useCallback(async () => {
    if (!clusterId) return
    setLoading(true)
    setError('')
    try {
      const [detail, nodePage, groupRes, grantRes, regionRes] = await Promise.all([
        api.get<ClusterDetail>(`/clusters/${clusterId}`),
        api.get<PagedResult<NodeItem>>(`/clusters/${clusterId}/nodes`, {
          page,
          size: pageSize,
          keyword: nodeKeyword,
          groupId: Number(nodeGroupId) || undefined,
          regionId: Number(nodeRegionId) || undefined,
          activeState: nodeActiveState === '-1' ? undefined : Number(nodeActiveState),
        }),
        api.get<{ items: GroupItem[] }>(`/clusters/${clusterId}/groups`),
        api.get<PagedResult<GrantOption>>('/clusters/grants', { page: 1, size: 100 }),
        api.get<{ items: GroupItem[] }>('/clusters/regions'),
      ])
      setCluster(detail)
      setNodes(nodePage)
      setGroups(groupRes.items)
      setGrants(grantRes.items)
      setRegions(regionRes.items)

      setName(detail.name)
      setInstallDir(detail.installDir || '')
      setGrantId(String(detail.grantId || 0))
      setSshPort(String(detail.sshParams?.port || 22))
      setTimeZone(detail.timeZone || 'Asia/Shanghai')
      setNodeMaxThreads(String(detail.nodeMaxThreads ?? 0))
      setMaxConcurrentReads(String(detail.maxConcurrentReads ?? 0))
      setMaxConcurrentWrites(String(detail.maxConcurrentWrites ?? 0))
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
  }, [clusterId, page, pageSize, nodeKeyword, nodeGroupId, nodeRegionId, nodeActiveState])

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
        nodeMaxThreads: Number(nodeMaxThreads) || 0,
        maxConcurrentReads: Number(maxConcurrentReads) || 0,
        maxConcurrentWrites: Number(maxConcurrentWrites) || 0,
        autoOpenPorts,
        autoRemoteStart,
        autoInstallNftables,
        autoEnableBBR,
        autoSystemTuning,
        autoTrimDisks,
        clockAutoSync,
        clockServer,
      })
      setNotice('保存成功')
      void loadCluster()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存设置失败')
    } finally {
      setSaving(false)
    }
  }

  async function createBatchNodes() {
    if (!clusterId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await api.post<{ count: number }>(`/clusters/${clusterId}/nodes/batch`, {
        ipList: batchIPList,
        groupId: Number(batchGroupId) || 0,
        regionId: Number(batchRegionId) || 0,
      })
      setBatchOpen(false)
      setBatchIPList('')
      setNotice(`已批量创建 ${res.count} 个节点`)
      void loadCluster()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '批量创建节点失败')
    } finally {
      setSaving(false)
    }
  }

  async function saveGroup() {
    if (!clusterId) return
    setSaving(true)
    setError('')
    try {
      if (editingGroupId !== null) {
        await api.put(`/clusters/${clusterId}/groups/${editingGroupId}`, { name: newGroupName })
        setNotice('节点分组已更新')
      } else {
        await api.post(`/clusters/${clusterId}/groups`, { name: newGroupName })
        setNotice('节点分组已创建')
      }
      setNewGroupName('')
      setEditingGroupId(null)
      setGroupDialogOpen(false)
      void loadCluster()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存分组失败')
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

  async function moveGroup(index: number, delta: number) {
    const target = index + delta
    if (!clusterId || target < 0 || target >= groups.length) return
    const next = [...groups]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    setGroups(next)
    try {
      await api.post(`/clusters/${clusterId}/groups/sort`, { groupIds: next.map((g) => g.id) })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存分组排序失败')
      void loadCluster()
    }
  }

  async function nodeAction(node: NodeItem, action: 'start' | 'stop') {
    if (!clusterId) return
    try {
      await api.post(`/clusters/${clusterId}/nodes/${node.id}/${action}`)
      setNotice(action === 'start' ? '已发送启动指令' : '已发送停止指令')
      void loadCluster()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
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
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => navigate(`/clusters/${clusterId}/settings/basic`)}
            >
              集群设置
            </Button>
            <Button variant="secondary" icon={PlusIcon} onClick={() => setBatchOpen(true)}>
              批量创建
            </Button>
            <Button
              variant="primary"
              icon={PlusIcon}
              onClick={() => navigate(`/clusters/${clusterId}/nodes/create`)}
            >
              创建节点
            </Button>
          </div>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadCluster} />}
      {notice && <SuccessBanner message={notice} />}

      <Tabs className="w-fit max-w-full"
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
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              setPage(1)
              setNodeKeyword(nodeSearchInput.trim())
            }}
          >
            <Input
              placeholder="搜索节点名称..."
              aria-label="搜索节点"
              value={nodeSearchInput}
              onChange={(e) => setNodeSearchInput(e.target.value)}
              className="w-52"
            />
            <Select
              aria-label="节点分组"
              value={nodeGroupId}
              onValueChange={(v) => {
                setNodeGroupId(String(v ?? '0'))
                setPage(1)
              }}
              items={[{ value: '0', label: '全部分组' }, ...groups.map((g) => ({ value: String(g.id), label: g.name }))]}
            />
            <Select
              aria-label="节点区域"
              value={nodeRegionId}
              onValueChange={(v) => {
                setNodeRegionId(String(v ?? '0'))
                setPage(1)
              }}
              items={[{ value: '0', label: '全部区域' }, ...regions.map((r) => ({ value: String(r.id), label: r.name }))]}
            />
            <Select
              aria-label="节点状态"
              value={nodeActiveState}
              onValueChange={(v) => {
                setNodeActiveState(String(v ?? '-1'))
                setPage(1)
              }}
              items={[
                { value: '-1', label: '全部状态' },
                { value: '1', label: '在线' },
                { value: '0', label: '离线' },
              ]}
            />
            <Button type="submit" variant="secondary" size="sm">
              搜索
            </Button>
          </form>
          {!nodes || nodes.items.length === 0 ? (
            <EmptyState
              title="暂无边缘节点"
              description="点击右上角创建并部署边缘节点。"
              action={
                <Button
                  variant="primary"
                 
                  icon={PlusIcon}
                  onClick={() => navigate(`/clusters/${clusterId}/nodes/create`)}
                >
                  创建节点
                </Button>
              }
            />
          ) : (
            <Table
              footer={
                <PaginationBar
                  page={nodes.page}
                  perPage={nodes.size}
                  total={nodes.total}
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
                  <Table.Head>节点名称</Table.Head>
                  <Table.Head>IP地址</Table.Head>
                  <Table.Head>状态</Table.Head>
                  <Table.Head>CPU / 内存 / 负载</Table.Head>
                  <Table.Head>分组 / 区域</Table.Head>
                  <Table.Head>版本</Table.Head>
                  <Table.Head className="w-56">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {nodes.items.map((node) => (
                  <Table.Row
                    key={node.id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/clusters/${clusterId}/nodes/${node.id}`)}
                  >
                    <Table.Cell>
                      <span className="font-medium text-kumo-default">{node.name}</span>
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
                        {[node.groupName, node.regionName].filter(Boolean).join(' / ') || '-'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {node.version ? `v${node.version}` : '-'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => navigate(`/clusters/${clusterId}/nodes/${node.id}`)}
                        >
                          详情
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => void nodeAction(node, 'start')}>
                          启动
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => void nodeAction(node, 'stop')}>
                          停止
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
                label="默认 SSH认证"
                value={grantId}
                onValueChange={(val) => setGrantId(String(val ?? '0'))}
                items={[
                  { value: '0', label: '不指定' },
                  ...grants.map((g) => ({ value: String(g.id), label: g.name })),
                ]}
              />
              <Input
                label="默认 SSH端口"
                type="number"
                value={sshPort}
                onChange={(e) => setSshPort(e.target.value)}
              />
            </div>
            <Input label="集群时区" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input label="节点最大线程数（0 为默认）" type="number" value={nodeMaxThreads} onChange={(e) => setNodeMaxThreads(e.target.value)} />
              <Input label="最大并发读" type="number" value={maxConcurrentReads} onChange={(e) => setMaxConcurrentReads(e.target.value)} />
              <Input label="最大并发写" type="number" value={maxConcurrentWrites} onChange={(e) => setMaxConcurrentWrites(e.target.value)} />
            </div>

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
                保存
              </Button>
            </div>
          </div>
        </LayerCard>
      )}

      {tab === 'groups' && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <Text variant="heading" as="h2">
              节点分组
            </Text>
            <Button
              variant="primary"
              icon={PlusIcon}
              onClick={() => {
                setEditingGroupId(null)
                setNewGroupName('')
                setGroupDialogOpen(true)
              }}
            >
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
                  <Table.Head>节点数</Table.Head>
                  <Table.Head className="w-40">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {groups.map((g, index) => (
                  <Table.Row key={g.id}>
                    <Table.Cell>{g.name}</Table.Cell>
                    <Table.Cell>
                      <Badge variant="secondary">{g.countNodes ?? 0}</Badge>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" disabled={index === 0} onClick={() => void moveGroup(index, -1)}>
                          上移
                        </Button>
                        <Button variant="ghost" size="sm" disabled={index === groups.length - 1} onClick={() => void moveGroup(index, 1)}>
                          下移
                        </Button>
                        <IconActionButton
                          label="修改分组"
                          icon={PencilSimpleIcon}
                          onClick={() => {
                            setEditingGroupId(g.id)
                            setNewGroupName(g.name)
                            setGroupDialogOpen(true)
                          }}
                        />
                        <IconActionButton label="删除分组" icon={TrashIcon} onClick={() => deleteGroup(g.id)} />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </section>
      )}

      <FormDialog
        open={batchOpen}
        onOpenChange={setBatchOpen}
        title="批量创建节点"
        submitText="创建"
        loading={saving}
        onSubmit={createBatchNodes}
      >
        <Textarea
          label="节点 IP 列表（每行一个 IP） *"
          rows={10}
          value={batchIPList}
          onChange={(e) => setBatchIPList(e.target.value)}
        />
        <Select
          label="所属分组"
          value={batchGroupId}
          onValueChange={(v) => setBatchGroupId(String(v ?? '0'))}
          items={[
            { value: '0', label: '无分组' },
            ...groups.map((g) => ({ value: String(g.id), label: g.name })),
          ]}
        />
        <Select
          label="所属区域"
          value={batchRegionId}
          onValueChange={(v) => setBatchRegionId(String(v ?? '0'))}
          items={[
            { value: '0', label: '无区域' },
            ...regions.map((r) => ({ value: String(r.id), label: r.name })),
          ]}
        />
      </FormDialog>

      <FormDialog
        open={groupDialogOpen}
        onOpenChange={setGroupDialogOpen}
        title={editingGroupId !== null ? '修改节点分组' : '新建节点分组'}
        submitText={editingGroupId !== null ? '保存' : '创建'}
        loading={saving}
        onSubmit={saveGroup}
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
