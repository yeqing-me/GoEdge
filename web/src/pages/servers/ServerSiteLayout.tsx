import { Loader } from '@cloudflare/kumo/components/loader'
import {
  ChartColumn as ChartBarIcon,
  FolderOpen as FolderOpenIcon,
  Settings as GearIcon,
  Globe as GlobeIcon,
  Zap as LightningIcon,
  ShieldCheck as ShieldCheckIcon,
  LayoutGrid as SquaresFourIcon,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Outlet, useOutletContext, useParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { DetailPageFrame, DetailSidebar, type SideNavGroup } from '@/components/DetailSidebar'
import { ErrorBanner } from '@/components/common'

export interface ServerSummary {
  id: number
  name: string
  description: string
  type: string
  typeName: string
  isOn: boolean
  isAuditing?: boolean
  clusterId: number
  clusterName: string
  userId?: number
  userPlanId?: number
  trafficLimitStatus?: { untilDay?: string; planId?: number; dateType?: string; targetType?: string } | null
  groupIds: number[]
  domains: string[]
  cname: string
  dnsName?: string
  supportCNAME: boolean
  http?: { isOn?: boolean; listen?: { portRange?: string }[] }
  https?: { isOn?: boolean; listen?: { portRange?: string }[] }
  tcp?: { isOn?: boolean; listen?: { portRange?: string }[] }
  tls?: { isOn?: boolean; listen?: { portRange?: string }[] }
  udp?: { isOn?: boolean; listen?: { portRange?: string }[] }
  origins: { id: number; name: string; addr: string; weight: number; isOn: boolean }[]
  webConfig?: Record<string, unknown> | null
}

export interface ServerSiteContext {
  serverId: string
  server: ServerSummary
  reload: () => Promise<void>
}

export function useServerSite() {
  return useOutletContext<ServerSiteContext>()
}

function buildGroups(serverId: string, type: string, server?: ServerSummary | null): SideNavGroup[] {
  const base = `/servers/${serverId}`
  const settings = (section: string) => `${base}/settings/${section}`
  const isHTTP = type === 'httpProxy' || type === 'httpWeb' || !type
  if (!isHTTP) {
    return [
      {
        items: [
          { label: '看板', to: base, end: true },
          { label: '域名与接入', to: `${base}/domains`, icon: GlobeIcon },
        ],
      },
      {
        title: '基本',
        icon: SquaresFourIcon,
        items: [
          { label: '基本信息', to: settings('basic') },
          { label: 'DNS', to: settings('dns') },
          ...(type === 'tcpProxy'
            ? [
                { label: 'TCP', to: settings('tcp'), status: server?.tcp?.isOn ? ('important' as const) : ('off' as const) },
                { label: 'TLS', to: settings('tls'), status: server?.tls?.isOn ? ('important' as const) : ('off' as const) },
              ]
            : [{ label: 'UDP', to: settings('udp'), status: server?.udp?.isOn ? ('important' as const) : ('off' as const) }]),
        ],
      },
      {
        title: '源站',
        icon: FolderOpenIcon,
        items: [{ label: '源站', to: settings('reverseProxy') }],
      },
      {
        title: '分析',
        icon: ChartBarIcon,
        items: [
          { label: '日志', to: `${base}/logs` },
          { label: '访问日志', to: settings('accessLog') },
          { label: '统计', to: settings('stat') },
          { label: '统计', to: `${base}/stats` },
        ],
      },
      { title: '其他', icon: GearIcon, items: [{ label: '删除', to: settings('delete') }] },
    ]
  }
  return [
    {
      items: [
        { label: '看板', to: base, end: true },
        { label: '域名与接入', to: `${base}/domains`, icon: GlobeIcon },
      ],
    },
    {
      title: '基本',
      icon: SquaresFourIcon,
      items: [
        { label: '基本信息', to: settings('basic') },
        { label: '域名', to: settings('domains') },
        { label: 'DNS', to: settings('dns') },
      ],
    },
    {
      title: '流量与协议',
      icon: GlobeIcon,
      items: [
        { label: 'HTTP', to: settings('http'), status: server?.http?.isOn ? 'important' : 'off' },
        { label: 'HTTPS', to: settings('https'), status: server?.https?.isOn ? 'important' : 'off' },
        { label: '源站', to: settings('reverseProxy') },
        { label: '路由规则', to: settings('locations') },
        { label: 'URL跳转', to: settings('redirects') },
        { label: '重写规则', to: settings('rewrite') },
        { label: '条件编辑', to: settings('conds') },
        { label: '流量限制', to: settings('traffic') },
        { label: 'Unix 监听', to: settings('unix') },
      ],
    },
    {
      title: '安全与缓存',
      icon: ShieldCheckIcon,
      items: [
        { label: 'WAF', to: settings('waf') },
        { label: '缓存', to: settings('cache') },
        { label: '刷新缓存', to: settings('cachePurge') },
        { label: '预热缓存', to: settings('cacheFetch') },
        { label: '访问鉴权', to: settings('access') },
        { label: '防盗链', to: settings('referers') },
        { label: 'UA名单', to: settings('userAgent') },
        { label: '访客IP地址', to: settings('remoteAddr') },
        { label: '请求限制', to: settings('requestLimit') },
      ],
    },
    {
      title: '内容与性能',
      icon: LightningIcon,
      items: [
        { label: '内容压缩', to: settings('compression') },
        { label: '自定义页面', to: settings('pages') },
        { label: 'HTTP报头', to: settings('headers') },
        { label: 'Websocket', to: settings('websocket') },
        { label: 'WebP', to: settings('webp') },
        { label: 'Fastcgi', to: settings('fastcgi') },
        { label: '字符编码', to: settings('charset') },
        { label: '静态分发', to: settings('web') },
        { label: '其他设置', to: settings('common') },
      ],
    },
    {
      title: '分析',
      icon: ChartBarIcon,
      items: [
        { label: '流量统计', to: `${base}/stats/traffic` },
        { label: '地域分布', to: `${base}/stats/regions` },
        { label: '运营商', to: `${base}/stats/providers` },
        { label: '终端', to: `${base}/stats/clients` },
        { label: 'WAF', to: `${base}/stats/waf` },
        { label: '日志', to: `${base}/logs` },
        { label: '访问日志', to: settings('accessLog') },
        { label: '统计', to: settings('stat') },
      ],
    },
    {
      title: '其他',
      icon: GearIcon,
      items: [{ label: '删除', to: settings('delete') }],
    },
  ]
}

export function ServerSiteLayout() {
  const { serverId } = useParams()
  const [server, setServer] = useState<ServerSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    if (!serverId) return
    setError('')
    try {
      const data = await api.get<ServerSummary>(`/servers/${serverId}`)
      setServer(data)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载网站详情失败')
    } finally {
      setLoading(false)
    }
  }, [serverId])

  useEffect(() => {
    void reload()
  }, [reload])

  if (!serverId) return null
  if (loading && !server) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader size="lg" aria-label="加载中" />
      </div>
    )
  }
  if (error && !server) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <ErrorBanner message={error} onRetry={reload} />
      </div>
    )
  }
  if (!server) return null

  return (
    <DetailPageFrame
      sidebar={
        <DetailSidebar
          backTo="/servers"
          backLabel="返回网站列表"
          groups={buildGroups(serverId, server.type, server)}
          collapsible
        />
      }
    >
      {error && <ErrorBanner message={error} onRetry={reload} />}
      <Outlet context={{ serverId, server, reload } satisfies ServerSiteContext} />
    </DetailPageFrame>
  )
}
