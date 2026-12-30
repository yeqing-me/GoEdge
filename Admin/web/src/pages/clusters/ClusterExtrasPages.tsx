import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon, Plus as PlusIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader,
  PaginationBar,
  SuccessBanner,
} from '@/components/common'

interface RegionNode {
  id: number
  name: string
  clusterId: number
  clusterName: string
  regionId: number
  regionName: string
}

export function RegionNodesPage() {
  const { regionId: routeRegionId = '' } = useParams()
  const navigate = useNavigate()
  const [regionId, setRegionId] = useState(routeRegionId)
  const [data, setData] = useState<PagedResult<RegionNode> | null>(null)
  const [regions, setRegions] = useState<{ id: number; name: string }[]>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [moveTarget, setMoveTarget] = useState<RegionNode | null>(null)
  const [moveRegionId, setMoveRegionId] = useState(routeRegionId)

  const load = useCallback(
    async (p = page) => {
      setLoading(true)
      setError('')
      try {
        const url = regionId ? `/clusters/regions/${regionId}/nodes` : '/clusters/regions/nodes'
        const [nodes, regionsRes] = await Promise.all([
          api.get<PagedResult<RegionNode>>(url, { page: p, size: pageSize }),
          api.get<{ items: { id: number; name: string }[] }>('/clusters/regions'),
        ])
        setData(nodes)
        setRegions(regionsRes.items)
      } catch (err) {
        setError(err instanceof ApiError ? err.message : '加载区域节点失败')
      } finally {
        setLoading(false)
      }
    },
    [regionId, page, pageSize],
  )
  useEffect(() => {
    void load(page)
  }, [load])

  async function moveNode() {
    if (!moveTarget) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/clusters/regions/nodes/${moveTarget.id}`, { regionId: Number(moveRegionId) || 0 })
      setMoveTarget(null)
      setNotice('节点所属区域已更新')
      void load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新节点区域失败')
    } finally {
      setSaving(false)
    }
  }

  const currentRegion = regions.find((r) => String(r.id) === regionId)

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/clusters/regions')}>
            返回区域列表
          </Button>
        }
        title={currentRegion ? `${currentRegion.name} · 节点` : '区域节点'}
        description="查看并调整该区域下的边缘节点"
      />
      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}
      {notice && <SuccessBanner message={notice} />}
      {!routeRegionId && (
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="按区域筛选"
            value={regionId || '0'}
            onValueChange={(v) => {
              setRegionId(String(v) === '0' ? '' : String(v ?? ''))
              setPage(1)
            }}
            items={[{ value: '0', label: '全部区域' }, ...regions.map((r) => ({ value: String(r.id), label: r.name }))]}
          />
        </div>
      )}
      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title={regionId ? '该区域暂无节点' : '暂无节点'} />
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
              <Table.Head>节点名称</Table.Head>
              <Table.Head>所属集群</Table.Head>
              <Table.Head>区域</Table.Head>
              <Table.Head className="w-32">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((node) => (
              <Table.Row
                key={node.id}
                className={node.clusterId ? 'cursor-pointer' : ''}
                onClick={() => {
                  if (node.clusterId) navigate(`/clusters/${node.clusterId}/nodes/${node.id}`)
                }}
              >
                <Table.Cell>{node.name}</Table.Cell>
                <Table.Cell>{node.clusterName || '-'}</Table.Cell>
                <Table.Cell>{node.regionName || '-'}</Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setMoveTarget(node)
                      setMoveRegionId(String(node.regionId || 0))
                    }}
                  >
                    调整区域
                  </Button>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      {moveTarget && (
        <div className="flex max-w-md flex-col gap-3 border-t border-kumo-line pt-5">
          <Text size="sm">调整节点「{moveTarget.name}」所属区域</Text>
          <Select
            label="所属区域"
            value={moveRegionId}
            onValueChange={(v) => setMoveRegionId(String(v ?? '0'))}
            items={[
              { value: '0', label: '移出区域' },
              ...regions.map((r) => ({ value: String(r.id), label: r.name })),
            ]}
          />
          <div className="flex gap-2">
            <Button variant="primary" size="sm" loading={saving} onClick={moveNode}>
              保存
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setMoveTarget(null)}>
              取消
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

interface GrantDetail {
  id: number
  name: string
  method: string
  username: string
  password: string
  privateKey: string
  passphrase: string
  description: string
  su: boolean
  clusters: { id: number; name: string }[]
  nodes: { id: number; name: string; isOn: boolean; clusterId: number; clusterName: string }[]
}

export function GrantDetailPage() {
  const { grantId = '' } = useParams()
  const navigate = useNavigate()
  const [grant, setGrant] = useState<GrantDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [host, setHost] = useState('')
  const [port, setPort] = useState('22')
  const [testResult, setTestResult] = useState<{ isOk: boolean; error: string } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setGrant(await api.get<GrantDetail>(`/clusters/grants/${grantId}`))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 SSH认证失败')
    } finally {
      setLoading(false)
    }
  }, [grantId])
  useEffect(() => {
    void load()
  }, [load])

  async function test() {
    setSaving(true)
    setError('')
    setTestResult(null)
    try {
      setTestResult(
        await api.post<{ isOk: boolean; error: string }>(`/clusters/grants/${grantId}/test`, {
          host,
          port: Number(port) || 22,
        }),
      )
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'SSH连接测试失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !grant) return <LoadingState />
  if (!grant) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <ErrorBanner message={error || '找不到认证'} onRetry={load} />
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/clusters/grants')}>
            返回 SSH认证
          </Button>
        }
        title={grant.name}
        description={grant.description || ''}
        actions={
          <Button variant="secondary" size="sm" onClick={() => navigate('/clusters/grants')}>
            修改认证
          </Button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="grid grid-cols-2 gap-4 border-t border-kumo-line pt-5 sm:grid-cols-4">
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            认证方式
          </Text>
          <Text size="sm">{grant.method === 'privateKey' ? '私钥' : '用户名密码'}</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            用户名
          </Text>
          <Text size="sm">{grant.username || '-'}</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            切换 root
          </Text>
          <Badge variant={grant.su ? 'success' : 'secondary'}>{grant.su ? '启用' : '停用'}</Badge>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            使用集群 / 节点
          </Text>
          <Text size="sm">
            {grant.clusters.length} / {grant.nodes.length}
          </Text>
        </div>
        {grant.method === 'privateKey' ? (
          <>
            <div className="flex flex-col gap-1 sm:col-span-3">
              <Text variant="secondary" size="xs">
                私钥
              </Text>
              <div className="whitespace-pre-wrap break-all text-sm text-kumo-default">
                {grant.privateKey || '-'}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                私钥密码
              </Text>
              <Text size="sm">{grant.passphrase || '-'}</Text>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-1">
            <Text variant="secondary" size="xs">
              密码
            </Text>
            <Text size="sm">{grant.password || '-'}</Text>
          </div>
        )}
      </div>

      <section className="flex flex-col gap-3">
        <Text variant="heading" as="h3">
          测试 SSH连接
        </Text>
        <div className="flex max-w-xl flex-wrap items-end gap-3">
          <Input label="主机地址" placeholder="1.2.3.4" value={host} onChange={(e) => setHost(e.target.value)} className="w-52" />
          <Input label="端口" type="number" value={port} onChange={(e) => setPort(e.target.value)} className="w-28" />
          <Button variant="secondary" loading={saving} onClick={test}>
            测试
          </Button>
        </div>
        {testResult && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={testResult.isOk ? 'success' : 'error'}>{testResult.isOk ? '连接成功' : '连接失败'}</Badge>
            {testResult.error && (
              <Text variant="secondary" size="sm">
                {testResult.error}
              </Text>
            )}
          </div>
        )}
      </section>

      {grant.clusters.length > 0 && (
        <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
          <Text variant="heading" as="h3">
            使用此认证的集群
          </Text>
          <div className="flex flex-wrap gap-2">
            {grant.clusters.map((cluster) => (
              <Button key={cluster.id} variant="secondary" size="sm" onClick={() => navigate(`/clusters/${cluster.id}`)}>
                {cluster.name}
              </Button>
            ))}
          </div>
        </section>
      )}

      {grant.nodes.length > 0 && (
        <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
          <Text variant="heading" as="h3">
            使用此认证的节点
          </Text>
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>节点名称</Table.Head>
                <Table.Head>集群</Table.Head>
                <Table.Head>状态</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {grant.nodes.map((node) => (
                <Table.Row key={node.id}>
                  <Table.Cell>{node.name}</Table.Cell>
                  <Table.Cell>{node.clusterName}</Table.Cell>
                  <Table.Cell>
                    <Badge variant={node.isOn ? 'success' : 'secondary'}>{node.isOn ? '启用' : '停用'}</Badge>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </section>
      )}
    </div>
  )
}

interface NodeTaskDetail {
  id: number
  type: string
  isOk: boolean
  isDone: boolean
  error: string
  clusterId: number
  clusterName: string
  nodeName: string
}

export function NodeTaskDetailPage() {
  const { taskId = '' } = useParams()
  const navigate = useNavigate()
  const [task, setTask] = useState<NodeTaskDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setTask(await api.get<NodeTaskDetail>(`/clusters/tasks/${taskId}`))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载任务失败')
    } finally {
      setLoading(false)
    }
  }, [taskId])
  useEffect(() => {
    void load()
  }, [load])

  if (loading) return <LoadingState />
  if (!task) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <ErrorBanner message={error || '找不到任务'} onRetry={load} />
      </div>
    )
  }
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/clusters/tasks')}>
            返回同步任务
          </Button>
        }
        title={`同步任务 #${task.id}`}
        description={task.type}
      />
      <div className="grid grid-cols-2 gap-4 border-t border-kumo-line pt-5 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            集群
          </Text>
          <Text size="sm">{task.clusterName || '-'}</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            节点
          </Text>
          <Text size="sm">{task.nodeName || '-'}</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            状态
          </Text>
          <div>
            <Badge variant={task.isDone ? (task.isOk ? 'success' : 'error') : 'beta'}>
              {task.isDone ? (task.isOk ? '完成' : '失败') : '同步中'}
            </Badge>
          </div>
        </div>
      </div>
      {task.error && (
        <div className="flex flex-col gap-2 border-t border-kumo-line pt-5">
          <Text variant="heading" as="h3">
            错误信息
          </Text>
          <Text variant="secondary" size="sm">
            {task.error}
          </Text>
        </div>
      )}
    </div>
  )
}

interface GlobalNodeItem {
  id: number
  name: string
  isOn: boolean
  isUp: boolean
  isInstalled: boolean
  isActive: boolean
  level: number
  clusterId: number
  clusterName: string
  groupName: string
  regionName: string
  ipAddresses: { id: number; ip: string }[]
}

export function GlobalNodesPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<GlobalNodeItem> | null>(null)
  const [clusters, setClusters] = useState<{ id: number; name: string }[]>([])
  const [regions, setRegions] = useState<{ id: number; name: string }[]>([])
  const [clusterId, setClusterId] = useState('0')
  const [regionId, setRegionId] = useState('0')
  const [activeState, setActiveState] = useState('-1')
  const [installState, setInstallState] = useState('-1')
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (p = page) => {
    setLoading(true)
    setError('')
    try {
      setData(
        await api.get<PagedResult<GlobalNodeItem>>('/clusters/nodes', {
          page: p,
          size: pageSize,
          clusterId: Number(clusterId) || undefined,
          regionId: Number(regionId) || undefined,
          activeState: activeState === '-1' ? undefined : Number(activeState),
          installState: installState === '-1' ? undefined : Number(installState),
          keyword,
        }),
      )
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载节点列表失败')
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, clusterId, regionId, activeState, installState, keyword])

  useEffect(() => {
    void load(page)
  }, [load])

  useEffect(() => {
    api.get<PagedResult<{ id: number; name: string }>>('/clusters/options', { page: 1, size: 200 }).then((res) => setClusters(res.items)).catch(() => {})
    api.get<{ items: { id: number; name: string }[] }>('/clusters/regions/options').then((res) => setRegions(res.items)).catch(() => {})
  }, [])

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="所有节点"
        description="跨集群查看和管理全部边缘节点"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={() => navigate('/clusters')}>
            前往集群创建节点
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
        <Select
          aria-label="区域"
          value={regionId}
          onValueChange={(v) => {
            setRegionId(String(v ?? '0'))
            setPage(1)
          }}
          items={[{ value: '0', label: '全部区域' }, ...regions.map((r) => ({ value: String(r.id), label: r.name }))]}
        />
        <Select
          aria-label="在线状态"
          value={activeState}
          onValueChange={(v) => {
            setActiveState(String(v ?? '-1'))
            setPage(1)
          }}
          items={[
            { value: '-1', label: '全部在线状态' },
            { value: '1', label: '在线' },
            { value: '0', label: '离线' },
          ]}
        />
        <Select
          aria-label="安装状态"
          value={installState}
          onValueChange={(v) => {
            setInstallState(String(v ?? '-1'))
            setPage(1)
          }}
          items={[
            { value: '-1', label: '全部安装状态' },
            { value: '1', label: '已安装' },
            { value: '0', label: '未安装' },
          ]}
        />
        <Input placeholder="搜索节点名称..." aria-label="搜索节点" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className="w-56" />
        <Button type="submit" variant="secondary">
          搜索
        </Button>
      </form>
      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无边缘节点" />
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
              <Table.Head>节点</Table.Head>
              <Table.Head>集群</Table.Head>
              <Table.Head>分组 / 区域</Table.Head>
              <Table.Head>IP</Table.Head>
              <Table.Head>状态</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((node) => (
              <Table.Row
                key={node.id}
                className="cursor-pointer"
                onClick={() => node.clusterId && navigate(`/clusters/${node.clusterId}/nodes/${node.id}`)}
              >
                <Table.Cell>{node.name}</Table.Cell>
                <Table.Cell>{node.clusterName || '-'}</Table.Cell>
                <Table.Cell>{[node.groupName, node.regionName].filter(Boolean).join(' / ') || '-'}</Table.Cell>
                <Table.Cell>{(node.ipAddresses ?? []).map((addr) => addr.ip).join(', ') || '-'}</Table.Cell>
                <Table.Cell>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant={node.isActive ? 'success' : 'secondary'}>{node.isActive ? '在线' : '离线'}</Badge>
                    {!node.isInstalled && <Badge variant="beta">未安装</Badge>}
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
