import { Badge } from '@cloudflare/kumo/components/badge'
import { Banner } from '@cloudflare/kumo/components/banner'
import { Button } from '@cloudflare/kumo/components/button'
import { Grid, GridItem } from '@cloudflare/kumo/components/grid'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Meter } from '@cloudflare/kumo/components/meter'
import { Table } from '@cloudflare/kumo/components/table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import {
  Activity as ActivityIcon,
  ArrowUpRight as ArrowUpRightIcon,
  Database as DatabaseIcon,
  Gauge as GaugeIcon,
  Globe as GlobeIcon,
  HardDrive as HardDrivesIcon,
  Layers as StackIcon,
  Users as UsersIcon,
  CircleAlert as WarningCircleIcon,
} from 'lucide-react'
import { useEffect, useState, type ComponentType } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import type { DashboardData, TrafficStatItem } from '@/api/types'
import { ErrorBanner, LoadingState, PageHeader } from '@/components/common'
import { formatBytes, formatNumber } from '@/lib/format'

interface StatCardProps {
  label: string
  value: string
  hint?: string
  offlineCount?: number
  icon: ComponentType<{ className?: string }>
  onClick?: () => void
}

function StatCard({ label, value, hint, offlineCount, icon: Icon, onClick }: StatCardProps) {
  return (
    <LayerCard
      className={`h-full min-h-28 p-4 ${onClick ? 'cursor-pointer transition-colors hover:bg-kumo-elevated' : ''}`}
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <Text variant="secondary" size="sm">
            {label}
          </Text>
          <Text variant="heading" size="lg">
            {value}
          </Text>
          {offlineCount !== undefined && offlineCount > 0 && (
            <Badge variant="error" appearance="dot">
              离线 {offlineCount}
            </Badge>
          )}
          {hint && (
            <Text variant="secondary" size="xs">
              {hint}
            </Text>
          )}
        </div>
        <Icon className="size-5 shrink-0 text-kumo-subtle" />
      </div>
    </LayerCard>
  )
}

function TrafficTrendCard({ stats, title }: { stats: TrafficStatItem[]; title: string }) {
  const maxBytes = Math.max(...stats.map((s) => s.bytes), 1)
  const totalBytes = stats.reduce((acc, s) => acc + s.bytes, 0)
  const totalRequests = stats.reduce((acc, s) => acc + s.countRequests, 0)
  const totalCached = stats.reduce((acc, s) => acc + s.cachedBytes, 0)
  const cacheRate = totalBytes > 0 ? ((totalCached / totalBytes) * 100).toFixed(1) : '0.0'

  return (
    <LayerCard className="p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Text variant="heading" as="h2">
          {title}
        </Text>
        <div className="flex flex-wrap items-center gap-3">
          <Text variant="secondary" size="xs">
            总流量：{formatBytes(totalBytes)}
          </Text>
          <Text variant="secondary" size="xs">
            总请求：{formatNumber(totalRequests)}
          </Text>
          <Text variant="secondary" size="xs">
            缓存命中率：{cacheRate}%
          </Text>
        </div>
      </div>

      {stats.length === 0 ? (
        <Text variant="secondary" size="sm">
          暂无流量数据
        </Text>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex h-40 items-end gap-1 overflow-x-auto pb-1">
            {stats.map((item, idx) => {
              const heightPct = Math.max(Math.round((item.bytes / maxBytes) * 100), item.bytes > 0 ? 4 : 1)
              const cachedPct = item.bytes > 0 ? Math.round((item.cachedBytes / item.bytes) * 100) : 0
              return (
                <div
                  key={`${item.day}-${item.hour ?? idx}`}
                  className="group flex min-w-5 flex-1 flex-col items-center gap-1"
                  title={`${item.day} ${item.hour ?? ''}\n流量: ${formatBytes(item.bytes)}\n缓存: ${formatBytes(item.cachedBytes)}\n请求: ${formatNumber(item.countRequests)}`}
                >
                  <div className="flex h-32 w-full items-end justify-center">
                    <div
                      className="relative w-full max-w-6 overflow-hidden rounded-t bg-kumo-brand/75 transition-opacity group-hover:opacity-100"
                      style={{ height: `${heightPct}%` }}
                    >
                      {cachedPct > 0 && (
                        <div
                          className="absolute inset-x-0 bottom-0 bg-kumo-brand"
                          style={{ height: `${cachedPct}%` }}
                        />
                      )}
                    </div>
                  </div>
                  <span className="truncate text-[10px] text-kumo-subtle">
                    {item.label}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </LayerCard>
  )
}

export function DashboardPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [chartTab, setChartTab] = useState('hourly')
  const [restartingLocalAPI, setRestartingLocalAPI] = useState(false)
  const [restartError, setRestartError] = useState('')

  const load = () => {
    setLoading(true)
    setError('')
    api
      .get<DashboardData>('/dashboard')
      .then((result) => setData(result))
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载失败，请稍后重试'))
      .finally(() => setLoading(false))
  }

  async function dismissXFFPrompt() {
    try {
      await api.post('/settings/security/dismiss-xff-prompt')
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '关闭提示失败')
    }
  }

  async function restartLocalAPINode(exePath: string) {
    if (restartingLocalAPI) return
    setRestartingLocalAPI(true)
    setRestartError('')
    try {
      await api.post('/dashboard/restart-local-api', { exePath })
      window.setTimeout(() => {
        load()
        setRestartingLocalAPI(false)
      }, 5000)
    } catch (err) {
      setRestartError(err instanceof ApiError ? err.message : '重启本地 API 节点失败')
      setRestartingLocalAPI(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const maxDomainBytes = Math.max(...(data?.topDomainStats.map((d) => d.bytes) ?? [1]), 1)

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="仪表盘"
        description="系统运行概览与流量趋势"
        actions={
          <Button variant="secondary" onClick={load}>
            刷新
          </Button>
        }
      />

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : data ? (
        <>
          {data.diskUsageWarning && (
            <Banner variant="error" icon={<WarningCircleIcon />} description={data.diskUsageWarning} />
          )}

          {data.xffPrompt && (
            <Banner
              variant="default"
              icon={<WarningCircleIcon />}
              description="检测到你正在使用反向代理访问当前系统，如果你的系统确定在一个反向代理服务的上游，为了系统的正常运行，请在安全设置中设置自定义客户端 IP 报头。"
              action={
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => navigate('/settings?tab=security')}>
                    去设置
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void dismissXFFPrompt()}>
                    关闭提示
                  </Button>
                </div>
              }
            />
          )}

          {data.countWeakAdmins > 0 && (
            <Banner
              variant="default"
              icon={<WarningCircleIcon />}
              description={`检测到 ${data.countWeakAdmins} 个管理员账号存在弱密码风险，请及时修改密码。`}
              action={
                <Button variant="secondary" size="sm" onClick={() => navigate('/admins')}>
                  前往查看
                </Button>
              }
            />
          )}

          {data.newVersion && data.newVersion !== data.currentVersion && (
            <Banner
              variant="default"
              icon={<ArrowUpRightIcon />}
              description={`发现新版本 v${data.newVersion}（当前版本 v${data.currentVersion}）`}
              action={
                <Button variant="secondary" size="sm" onClick={() => navigate('/settings/updates')}>
                  版本更新
                </Button>
              }
            />
          )}

          {restartError && (
            <Banner variant="error" icon={<WarningCircleIcon />} description={restartError} />
          )}

          {data.localLowerVersionAPINode && (
            <Banner
              variant="error"
              icon={<WarningCircleIcon />}
              description={
                restartingLocalAPI
                  ? '正在尝试重启本地 API 节点...'
                  : data.localLowerVersionAPINode.runtimeVersion === data.localLowerVersionAPINode.fileVersion
                    ? `升级提醒：发现一个正在使用的本地 API 节点版本需要升级，文件位置：${data.localLowerVersionAPINode.exePath}，当前版本：v${data.localLowerVersionAPINode.runtimeVersion}。`
                    : `升级提醒：本地 API 节点文件已经更新，但需要重启后生效，文件位置：${data.localLowerVersionAPINode.exePath}。`
              }
              action={
                data.localLowerVersionAPINode.runtimeVersion !== data.localLowerVersionAPINode.fileVersion ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={restartingLocalAPI}
                    onClick={() => void restartLocalAPINode(data.localLowerVersionAPINode?.exePath || '')}
                  >
                    帮我重启
                  </Button>
                ) : undefined
              }
            />
          )}

          {(data.nodeUpgradeInfo.count > 0 || data.apiNodeUpgradeInfo.count > 0) && (
            <Banner
              variant="default"
              description={[
                data.nodeUpgradeInfo.count > 0
                  ? `${data.nodeUpgradeInfo.count} 个边缘节点可升级至 v${data.nodeUpgradeInfo.version}`
                  : '',
                data.apiNodeUpgradeInfo.count > 0
                  ? `${data.apiNodeUpgradeInfo.count} 个 API 节点可升级至 v${data.apiNodeUpgradeInfo.version}`
                  : '',
              ]
                .filter(Boolean)
                .join('；')}
            />
          )}

          <Grid variant="3up" gap="sm">
            <GridItem>
              <StatCard
                label="网站服务"
                value={formatNumber(data.countServers)}
                hint={data.countAuditingServers > 0 ? `待审核 ${data.countAuditingServers}` : undefined}
                icon={GlobeIcon}
                onClick={data.canGoServers ? () => navigate('/servers') : undefined}
              />
            </GridItem>
            <GridItem>
              <StatCard
                label="边缘节点"
                value={formatNumber(data.countNodes)}
                offlineCount={data.countOfflineNodes}
                hint={`共 ${data.countNodeClusters} 个集群`}
                icon={HardDrivesIcon}
                onClick={data.canGoNodes ? () => navigate('/clusters') : undefined}
              />
            </GridItem>
            <GridItem>
              <StatCard
                label="今日流量"
                value={formatBytes(data.todayTrafficBytes)}
                hint={`独立 IP ${formatNumber(data.todayCountIPs)}`}
                icon={ActivityIcon}
              />
            </GridItem>
            <GridItem>
              <StatCard
                label="平台用户"
                value={formatNumber(data.countUsers)}
                icon={UsersIcon}
                onClick={data.canGoUsers ? () => navigate('/users') : undefined}
              />
            </GridItem>
            <GridItem>
              <StatCard
                label="API 节点"
                value={formatNumber(data.countAPINodes)}
                offlineCount={data.countOfflineAPINodes}
                icon={GaugeIcon}
                onClick={data.canGoSettings ? () => navigate('/settings/api') : undefined}
              />
            </GridItem>
            <GridItem>
              <StatCard
                label="数据库节点"
                value={formatNumber(data.countDBNodes)}
                icon={DatabaseIcon}
                onClick={data.canGoSettings ? () => navigate('/db') : undefined}
              />
            </GridItem>
          </Grid>

          <div className="flex flex-col gap-3">
            <Tabs
              variant="segmented"
              value={chartTab}
              onValueChange={setChartTab}
              tabs={[
                { value: 'hourly', label: '24 小时流量趋势' },
                { value: 'daily', label: '15 天流量趋势' },
              ]}
            />
            {chartTab === 'hourly' ? (
              <TrafficTrendCard title="24 小时流量趋势" stats={data.hourlyTrafficStats} />
            ) : (
              <TrafficTrendCard title="15 天流量趋势" stats={data.dailyTrafficStats} />
            )}
          </div>

          <LayerCard className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <StackIcon className="size-4 text-kumo-subtle" />
                <Text variant="heading" as="h2">
                  今日域名流量排行
                </Text>
              </div>
              {data.canGoServers && (
                <Button variant="ghost" size="sm" onClick={() => navigate('/servers')}>
                  查看全部网站
                </Button>
              )}
            </div>

            {data.topDomainStats.length === 0 ? (
              <Text variant="secondary" size="sm">
                暂无域名排行数据
              </Text>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <Table.Header>
                    <Table.Row>
                      <Table.Head>域名</Table.Head>
                      <Table.Head>请求数</Table.Head>
                      <Table.Head>流量</Table.Head>
                      <Table.Head className="w-48">占比</Table.Head>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {data.topDomainStats.map((item) => (
                      <Table.Row key={`${item.serverId}-${item.domain}`}>
                        <Table.Cell>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate(`/servers/${item.serverId}`)}
                          >
                            {item.domain}
                          </Button>
                        </Table.Cell>
                        <Table.Cell>{formatNumber(item.countRequests)}</Table.Cell>
                        <Table.Cell>{formatBytes(item.bytes)}</Table.Cell>
                        <Table.Cell>
                          <Meter
                            label={item.domain}
                            showValue={false}
                            value={Math.round((item.bytes / maxDomainBytes) * 100)}
                          />
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table>
              </div>
            )}
          </LayerCard>
        </>
      ) : null}
    </div>
  )
}
