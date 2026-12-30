import { Badge } from '@cloudflare/kumo/components/badge'
import { Banner } from '@cloudflare/kumo/components/banner'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon, CircleCheck as CheckCircleIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { ErrorBanner, PageHeader } from '@/components/common'
import { NodeInspectInfo, type InspectNodeInfo } from './NodeInspectInfo'

interface OptionItem {
  id: number
  name: string
}

export function NodeCreateWizardPage() {
  const { clusterId: routeClusterId } = useParams()
  const navigate = useNavigate()
  const [clusterId, setClusterId] = useState(routeClusterId || '')

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [name, setName] = useState('')
  const [ipText, setIpText] = useState('')
  const [sshHost, setSshHost] = useState('')
  const [sshPort, setSshPort] = useState('22')
  const [grantId, setGrantId] = useState('')
  const [groupId, setGroupId] = useState('0')
  const [regionId, setRegionId] = useState('0')
  const [dnsRoutesText, setDnsRoutesText] = useState('')
  const [level, setLevel] = useState('0')
  const [secondaryClusterIds, setSecondaryClusterIds] = useState<number[]>([])
  const [lnAddrsText, setLnAddrsText] = useState('')
  const [enableIPLists, setEnableIPLists] = useState(false)

  const [clusters, setClusters] = useState<OptionItem[]>([])
  const [grants, setGrants] = useState<OptionItem[]>([])
  const [groups, setGroups] = useState<OptionItem[]>([])
  const [regions, setRegions] = useState<OptionItem[]>([])

  const [createdNodeId, setCreatedNodeId] = useState<number>(0)
  const [inspectInfo, setInspectInfo] = useState<InspectNodeInfo | null>(null)
  const [inspectLoading, setInspectLoading] = useState(false)
  const [inspectError, setInspectError] = useState('')

  const [installing, setInstalling] = useState(false)
  const [installMessage, setInstallMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([
      api.get<PagedResult<OptionItem>>('/clusters/grants', { page: 1, size: 100 }),
      api.get<{ items: OptionItem[] }>('/clusters/regions'),
      api.get<{ items: OptionItem[] }>('/clusters/options'),
    ])
      .then(([g, r, cs]) => {
        setGrants(g.items)
        setRegions(r.items)
        setClusters(cs.items ?? [])
        if (g.items.length > 0) {
          setGrantId(String(g.items[0].id))
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!clusterId) {
      setGroups([])
      return
    }
    api
      .get<{ items: OptionItem[] }>(`/clusters/${clusterId}/groups`)
      .then((res) => setGroups(res.items))
      .catch(() => setGroups([]))
  }, [clusterId])

  async function runInspect(nodeId: number) {
    if (!clusterId) return
    setInspectLoading(true)
    setInspectError('')
    try {
      const info = await api.post<InspectNodeInfo>(`/clusters/${clusterId}/nodes/inspect`, { nodeId })
      setInspectInfo(info)
    } catch (err) {
      setInspectError(err instanceof ApiError ? err.message : '检查节点失败')
    } finally {
      setInspectLoading(false)
    }
  }

  async function handleStep1Submit(e: FormEvent) {
    e.preventDefault()
    if (!clusterId) return
    setError('')
    if (!clusterId) {
      setError('请选择所属集群')
      return
    }
    setSubmitting(true)
    try {
      const ipAddresses = ipText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      const res = await api.post<{ nodeId: number }>(`/clusters/${clusterId}/nodes`, {
        name,
        ipAddresses,
        sshHost,
        sshPort: Number(sshPort) || 22,
        grantId: Number(grantId) || 0,
        groupId: Number(groupId) || 0,
        regionId: Number(regionId) || 0,
        dnsRoutes: dnsRoutesText
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        secondaryClusterIds,
        level: Number(level) || 0,
        lnAddrs: lnAddrsText
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        enableIPLists,
      })
      setCreatedNodeId(res.nodeId)
      setStep(2)
      void runInspect(res.nodeId)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建节点失败')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleRemoteInstall() {
    if (!clusterId || !createdNodeId) return
    setInstalling(true)
    setError('')
    setInstallMessage('正在启动远程安装...')
    try {
      await api.post(`/clusters/${clusterId}/nodes/${createdNodeId}/install`)
      const poll = async () => {
        const status = await api.get<{
          isRunning: boolean
          isFinished: boolean
          isOk: boolean
          error: string
        }>(`/clusters/${clusterId}/nodes/${createdNodeId}/install-status`)
        if (status.isRunning) {
          setInstallMessage('正在通过 SSH 远程安装边缘节点，请稍候...')
          window.setTimeout(() => void poll(), 2000)
          return
        }
        setInstalling(false)
        if (status.isOk) {
          setStep(3)
        } else {
          setError(status.error || '远程安装失败，请检查 SSH连接或改用手动安装')
        }
      }
      window.setTimeout(() => void poll(), 1500)
    } catch (err) {
      setInstalling(false)
      setError(err instanceof ApiError ? err.message : '启动远程安装失败')
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate(clusterId ? `/clusters/${clusterId}` : '/clusters/nodes')}>
            {clusterId ? '返回集群' : '返回所有节点'}
          </Button>
        }
        title="创建节点"
        description="按步骤添加边缘节点、检查系统环境并完成安装"
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={step === 1 ? 'primary' : 'success'}>1. 填写节点信息</Badge>
        <Text variant="secondary" size="xs">
          →
        </Text>
        <Badge variant={step === 2 ? 'primary' : step > 2 ? 'success' : 'secondary'}>2. 安装节点</Badge>
        <Text variant="secondary" size="xs">
          →
        </Text>
        <Badge variant={step === 3 ? 'success' : 'secondary'}>3. 完成</Badge>
      </div>

      {error && <ErrorBanner message={error} />}

      {step === 1 && (
        <LayerCard className="p-6">
          <form onSubmit={handleStep1Submit} className="flex flex-col gap-4">
            {!routeClusterId && (
              <Select
                label="所属集群 *"
                placeholder="请选择集群"
                value={clusterId}
                onValueChange={(val) => setClusterId(String(val ?? ''))}
                items={clusters.map((c) => ({ value: String(c.id), label: c.name }))}
              />
            )}
            <Input
              label="节点名称 *"
              placeholder="例如：华东-边缘节点-01"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <div className="flex flex-col gap-1">
              <Input
                label="节点 IP地址（多个用逗号分隔，留空默认使用 SSH主机地址）"
                placeholder="例如：1.2.3.4"
                value={ipText}
                onChange={(e) => setIpText(e.target.value)}
              />
              <Text variant="secondary" size="xs">用于访问节点和域名解析等，如果没有填写默认为SSH主机地址。</Text>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <Input
                  label="SSH主机地址 *"
                  placeholder="例如：1.2.3.4"
                  value={sshHost}
                  onChange={(e) => setSshHost(e.target.value)}
                  required
                />
                <Text variant="secondary" size="xs">比如192.168.1.100，用于远程安装节点应用程序。</Text>
              </div>
              <div className="flex flex-col gap-1">
                <Input
                  label="SSH端口 *"
                  type="number"
                  value={sshPort}
                  onChange={(e) => setSshPort(e.target.value)}
                  required
                />
                <Text variant="secondary" size="xs">常见的比如22。</Text>
              </div>
            </div>

            <Select
              label="SSH登录认证 *"
              placeholder="请选择 SSH认证"
              value={grantId}
              onValueChange={(val) => setGrantId(String(val ?? ''))}
              items={grants.map((g) => ({ value: String(g.id), label: g.name }))}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <Select
                  label="所属分组"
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
                  label="所属区域"
                  value={regionId}
                  onValueChange={(val) => setRegionId(String(val ?? '0'))}
                  items={[
                    { value: '0', label: '无区域' },
                    ...regions.map((r) => ({ value: String(r.id), label: r.name })),
                  ]}
                />
                <Text variant="secondary" size="xs">设置区域后可以根据区域进行流量统计和计费。</Text>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="节点级别"
                value={level}
                onValueChange={(val) => setLevel(String(val ?? '0'))}
                items={[
                  { value: '0', label: '默认' },
                  { value: '1', label: 'L1 一级节点' },
                  { value: '2', label: 'L2 二级节点' },
                ]}
              />
              <div className="flex flex-col gap-1">
                <Input
                  label="DNS线路（逗号分隔）"
                  placeholder="例如：ct, cu"
                  value={dnsRoutesText}
                  onChange={(e) => setDnsRoutesText(e.target.value)}
                />
                <Text variant="secondary" size="xs">当前节点对应的DNS线路，可用线路是根据集群设置的域名获取的，注意DNS服务商可能对这些线路有其他限制。</Text>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Text size="sm">从集群（可选）</Text>
              <div className="flex flex-wrap gap-2">
                {clusters
                  .filter((c) => String(c.id) !== clusterId)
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
              <Input
                label="Ln节点访问地址（逗号分隔）"
                value={lnAddrsText}
                onChange={(e) => setLnAddrsText(e.target.value)}
              />
              <Text variant="secondary" size="xs">如果不为空，边缘节点访问当前L2节点时将会使用这些IP地址；如果没有设置，将会使用当前节点已经填写的IP地址。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={enableIPLists} onChange={(e) => setEnableIPLists(e.target.checked)} />
                同步 IP名单
              </label>
              <Text variant="secondary" size="xs">选中后，表示启用IP名单同步，包括来自管理员、用户添加的IP名单，以及其他节点系统自动拦截的IP名单。</Text>
            </div>

            <div className="pt-2">
              <Button type="submit" variant="primary" loading={submitting}>
                下一步：检查并安装节点
              </Button>
            </div>
          </form>
        </LayerCard>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-4">
          <NodeInspectInfo
            info={inspectInfo}
            loading={inspectLoading}
            error={inspectError}
            onRefresh={() => void runInspect(createdNodeId)}
          />

          {installing && <Banner variant="default" description={installMessage} />}

          <LayerCard className="p-4">
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" loading={installing} onClick={handleRemoteInstall}>
                远程安装
              </Button>
              <Button
                variant="secondary"
                disabled={installing}
                onClick={() => navigate(`/clusters/${clusterId}/nodes/${createdNodeId}?tab=install`)}
              >
                手动安装
              </Button>
              <Button
                variant="ghost"
                disabled={installing}
                onClick={() => setStep(3)}
              >
                跳过安装，直接完成
              </Button>
            </div>
          </LayerCard>
        </div>
      )}

      {step === 3 && (
        <LayerCard className="p-8">
          <div className="flex flex-col items-center gap-4 text-center">
            <CheckCircleIcon className="size-12 text-kumo-brand" />
            <Text variant="heading" size="lg">
              节点创建完成
            </Text>
            <Text variant="secondary" size="sm">
              节点「{name}」已添加到集群中，你可以立即查看节点详情或继续创建下一个节点。
            </Text>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                variant="primary"
                onClick={() => navigate(`/clusters/${clusterId}/nodes/${createdNodeId}`)}
              >
                查看节点详情
              </Button>
              <Button variant="secondary" onClick={() => navigate(`/clusters/${clusterId}`)}>
                返回集群节点列表
              </Button>
            </div>
          </div>
        </LayerCard>
      )}
    </div>
  )
}
