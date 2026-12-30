import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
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
} from '@/components/common'

interface ClusterItem {
  id: number
  name: string
  installDir: string
  timeZone: string
  dnsName: string
  dnsDomainId: number
  dnsDomainName: string
  countAllNodes: number
  countActiveNodes: number
  countUpgradeNodes: number
  countServers?: number
  isPinned?: boolean
}

interface OptionItem {
  id: number
  name: string
}

export function ClustersPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<ClusterItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [createName, setCreateName] = useState('')
  const [createInstallDir, setCreateInstallDir] = useState('')
  const [createGrantId, setCreateGrantId] = useState('0')
  const [createCachePolicyId, setCreateCachePolicyId] = useState('0')
  const [createFirewallPolicyId, setCreateFirewallPolicyId] = useState('0')
  const [createDnsDomainId, setCreateDnsDomainId] = useState('0')
  const [createDnsName, setCreateDnsName] = useState('')
  const [createDnsTTL, setCreateDnsTTL] = useState('600')
  const [createAutoNftables, setCreateAutoNftables] = useState(true)
  const [createAutoSystemTuning, setCreateAutoSystemTuning] = useState(true)
  const [createAutoTrimDisks, setCreateAutoTrimDisks] = useState(false)
  const [createAutoBBR, setCreateAutoBBR] = useState(true)
  const [createMaxReads, setCreateMaxReads] = useState('0')
  const [createMaxWrites, setCreateMaxWrites] = useState('0')
  const [grants, setGrants] = useState<OptionItem[]>([])
  const [cachePolicies, setCachePolicies] = useState<OptionItem[]>([])
  const [firewallPolicies, setFirewallPolicies] = useState<OptionItem[]>([])
  const [dnsDomains, setDnsDomains] = useState<{ id: number; name: string; providerName?: string }[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ClusterItem | null>(null)

  const load = useCallback(
    (targetPage = page, kw = keyword) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<ClusterItem>>('/clusters', { page: targetPage, size: pageSize, keyword: kw })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载集群列表失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, keyword],
  )

  useEffect(() => {
    load(page, keyword)
  }, [page, keyword, load])

  useEffect(() => {
    Promise.all([
      api.get<PagedResult<OptionItem>>('/clusters/grants', { page: 1, size: 200 }),
      api.get<PagedResult<OptionItem>>('/servers/cache-policies', { page: 1, size: 200 }),
      api.get<PagedResult<OptionItem>>('/servers/waf-policies', { page: 1, size: 200 }),
      api.get<PagedResult<OptionItem>>('/dns/providers', { page: 1, size: 100 }),
    ])
      .then(async ([grantRes, cacheRes, wafRes, providerRes]) => {
        setGrants(grantRes.items)
        setCachePolicies(cacheRes.items)
        setFirewallPolicies(wafRes.items)
        const domains: { id: number; name: string; providerName?: string }[] = []
        for (const provider of providerRes.items) {
          try {
            const domainRes = await api.get<PagedResult<{ id: number; name: string }>>(`/dns/providers/${provider.id}/domains`, { page: 1, size: 200 })
            for (const domain of domainRes.items) {
              domains.push({ id: domain.id, name: domain.name, providerName: provider.name })
            }
          } catch {
            // ignore provider failure
          }
        }
        setDnsDomains(domains)
      })
      .catch(() => {})
  }, [])

  async function handleCreate() {
    setSubmitting(true)
    setError('')
    try {
      await api.post('/clusters', {
        name: createName,
        installDir: createInstallDir,
        grantId: Number(createGrantId) || 0,
        cachePolicyId: Number(createCachePolicyId) || 0,
        httpFirewallPolicyId: Number(createFirewallPolicyId) || 0,
        dnsDomainId: Number(createDnsDomainId) || 0,
        dnsName: createDnsName,
        dnsTTL: Number(createDnsTTL) || 600,
        autoInstallNftables: createAutoNftables,
        autoSystemTuning: createAutoSystemTuning,
        autoTrimDisks: createAutoTrimDisks,
        autoEnableBBR: createAutoBBR,
        maxConcurrentReads: Number(createMaxReads) || 0,
        maxConcurrentWrites: Number(createMaxWrites) || 0,
      })
      setCreateOpen(false)
      setCreateName('')
      setCreateInstallDir('')
      setCreateDnsName('')
      load(1, keyword)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建集群失败')
    } finally {
      setSubmitting(false)
    }
  }

  async function togglePin(cluster: ClusterItem) {
    setError('')
    try {
      await api.put(`/clusters/${cluster.id}/pinned`, { isPinned: !cluster.isPinned })
      load(page, keyword)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新置顶状态失败')
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSubmitting(true)
    try {
      await api.delete(`/clusters/${deleteTarget.id}`)
      setDeleteTarget(null)
      load(page, keyword)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除集群失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="集群列表"
        description="管理边缘节点集群、部署节点与同步配置"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={() => setCreateOpen(true)}>
            创建集群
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
          placeholder="搜索集群名称..."
          aria-label="搜索集群名称"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="w-64"
        />
        <Button type="submit" variant="secondary">
          搜索
        </Button>
        {keyword && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setSearchInput('')
              setKeyword('')
              setPage(1)
            }}
          >
            重置
          </Button>
        )}
      </form>

      {error && <ErrorBanner message={error} onRetry={() => load(page, keyword)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title="暂无集群"
          description="点击右上角创建第一个边缘节点集群。"
          action={
            <Button variant="primary" icon={PlusIcon} onClick={() => setCreateOpen(true)}>
              创建集群
            </Button>
          }
        />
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
              <Table.Head>集群名称</Table.Head>
              <Table.Head>节点数 / 在线</Table.Head>
              <Table.Head>网站数</Table.Head>
              <Table.Head>时区</Table.Head>
              <Table.Head>DNS子域名</Table.Head>
              <Table.Head>安装目录</Table.Head>
              <Table.Head className="w-40">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((cluster) => (
              <Table.Row
                key={cluster.id}
                className="cursor-pointer"
                onClick={() => navigate(`/clusters/${cluster.id}`)}
              >
                <Table.Cell>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-kumo-default">{cluster.name}</span>
                    {cluster.isPinned && <Badge variant="beta">已置顶</Badge>}
                  </div>
                </Table.Cell>
                <Table.Cell>
                  <div className="flex items-center gap-2">
                    <Badge variant={cluster.countActiveNodes > 0 ? 'success' : 'secondary'}>
                      {cluster.countActiveNodes} / {cluster.countAllNodes}
                    </Badge>
                    {cluster.countUpgradeNodes > 0 && (
                      <Badge variant="beta">待升级 {cluster.countUpgradeNodes}</Badge>
                    )}
                  </div>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant="secondary">{cluster.countServers ?? 0}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <Text variant="secondary" size="xs">
                    {cluster.timeZone || 'Asia/Shanghai'}
                  </Text>
                </Table.Cell>
                <Table.Cell>
                  <Text variant="secondary" size="sm">
                    {cluster.dnsName && cluster.dnsDomainName
                      ? `${cluster.dnsName}.${cluster.dnsDomainName}`
                      : '-'}
                  </Text>
                </Table.Cell>
                <Table.Cell>
                  <Text variant="secondary" size="xs">
                    {cluster.installDir || '默认目录'}
                  </Text>
                </Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate(`/clusters/${cluster.id}`)}
                    >
                      管理
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => void togglePin(cluster)}>
                      {cluster.isPinned ? '取消置顶' : '置顶'}
                    </Button>
                    <IconActionButton
                      label="删除集群"
                      icon={TrashIcon}
                      onClick={() => setDeleteTarget(cluster)}
                    />
                  </div>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      <FormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="创建集群"
        submitText="创建"
        loading={submitting}
        onSubmit={handleCreate}
      >
        <div className="flex flex-col gap-1">
          <Input
            label="集群名称 *"
            placeholder="例如：华东节点集群"
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Input
            label="节点安装目录"
            placeholder="/usr/local/goedge"
            value={createInstallDir}
            onChange={(e) => setCreateInstallDir(e.target.value)}
          />
          <Text variant="secondary" size="xs">当节点没有单独设置安装目录时，默认使用此设置。如果集群和节点都没有设置安装目录，则使用 $登录用户HOME路径/edge-node 目录。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Select
            label="默认SSH登录方式"
            value={createGrantId}
            onValueChange={(v) => setCreateGrantId(String(v ?? '0'))}
            items={[{ value: '0', label: '不指定' }, ...grants.map((g) => ({ value: String(g.id), label: g.name }))]}
          />
          <Text variant="secondary" size="xs">当前集群下节点统一的登录设置；当节点没有单独设置SSH登录方式时，默认使用此设置。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Select
            label="默认缓存设置"
            value={createCachePolicyId}
            onValueChange={(v) => setCreateCachePolicyId(String(v ?? '0'))}
            items={[{ value: '0', label: '不指定' }, ...cachePolicies.map((p) => ({ value: String(p.id), label: p.name }))]}
          />
          <Text variant="secondary" size="xs">为可选项。集群中的网站可以自行设置是否启用此设置。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Select
            label="默认WAF设置"
            value={createFirewallPolicyId}
            onValueChange={(v) => setCreateFirewallPolicyId(String(v ?? '0'))}
            items={[{ value: '0', label: '不指定' }, ...firewallPolicies.map((p) => ({ value: String(p.id), label: p.name }))]}
          />
          <Text variant="secondary" size="xs">为可选项。集群中的网站可以自行设置是否启用此设置。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Select
            label="选择主域名"
            value={createDnsDomainId}
            onValueChange={(v) => setCreateDnsDomainId(String(v ?? '0'))}
            items={[
              { value: '0', label: '暂不绑定' },
              ...dnsDomains.map((d) => ({ value: String(d.id), label: d.providerName ? `${d.name} (${d.providerName})` : d.name })),
            ]}
          />
          <Text variant="secondary" size="xs">用于生成集群节点和网站的CNAME和DNS解析记录。</Text>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <Input label="DNS子域名" placeholder="例如 cluster1" value={createDnsName} onChange={(e) => setCreateDnsName(e.target.value)} />
            <Text variant="secondary" size="xs">当前集群的子域名，和主域名一起组成集群节点的子域名。</Text>
          </div>
          <div className="flex flex-col gap-1">
            <Input label="解析记录TTL（秒）" type="number" value={createDnsTTL} onChange={(e) => setCreateDnsTTL(e.target.value)} />
            <Text variant="secondary" size="xs">生成解析记录时使用的TTL；每个DNS服务商或者套餐、账号限制各有不同，请注意允许的取值范围。0表示使用默认。</Text>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <Input label="最大并发读" type="number" value={createMaxReads} onChange={(e) => setCreateMaxReads(e.target.value)} />
            <Text variant="secondary" size="xs">0表示根据系统资源自动计算；通常不需要修改，请在专业人士指导下操作。</Text>
          </div>
          <div className="flex flex-col gap-1">
            <Input label="最大并发写" type="number" value={createMaxWrites} onChange={(e) => setCreateMaxWrites(e.target.value)} />
            <Text variant="secondary" size="xs">0表示根据系统资源自动计算；通常不需要修改，请在专业人士指导下操作。</Text>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <Switch label="自动安装 nftables" checked={createAutoNftables} onCheckedChange={setCreateAutoNftables} />
            <Text variant="secondary" size="xs">选中后，表示在Linux系统中自动尝试安装nftables用于安全防御；此功能需要联网从Ubuntu、CentOS等软件库中下载安装包。</Text>
          </div>
          <div className="flex flex-col gap-1">
            <Switch label="自动调节系统参数" checked={createAutoSystemTuning} onCheckedChange={setCreateAutoSystemTuning} />
            <Text variant="secondary" size="xs">选中后，表示自动调整Linux内核等参数，以便提升性能。</Text>
          </div>
          <div className="flex flex-col gap-1">
            <Switch label="自动执行硬盘TRIM" checked={createAutoTrimDisks} onCheckedChange={setCreateAutoTrimDisks} />
            <Text variant="secondary" size="xs">执行TRIM后可以移除SSD硬盘中无效的数据，从而显著SSD硬盘提升写入性能。</Text>
          </div>
          <div className="flex flex-col gap-1">
            <Switch label="自动启用 BBR" checked={createAutoBBR} onCheckedChange={setCreateAutoBBR} />
            <Text variant="secondary" size="xs">选中后，表示在Linux系统中自动启用BBR拥塞控制算法并配置FQ队列。</Text>
          </div>
        </div>
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除集群"
        description={`确定要删除集群「${deleteTarget?.name ?? ''}」吗？此操作不可恢复。`}
        confirmText="删除"
        loading={submitting}
        onConfirm={handleDelete}
      />
    </div>
  )
}
