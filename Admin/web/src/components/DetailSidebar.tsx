import { Button } from '@cloudflare/kumo/components/button'
import { Text } from '@cloudflare/kumo/components/text'
import {
  ArrowBendUpRightIcon,
  ArrowLeftIcon,
  ArrowsClockwiseIcon,
  ArrowsLeftRightIcon,
  ChartBarIcon,
  ChartLineUpIcon,
  ClockCounterClockwiseIcon,
  CloudArrowUpIcon,
  CubeIcon,
  DatabaseIcon,
  FileTextIcon,
  FolderOpenIcon,
  FunnelIcon,
  GaugeIcon,
  GearIcon,
  GlobeIcon,
  GlobeSimpleIcon,
  ImageIcon,
  KeyIcon,
  LightningIcon,
  LinkBreakIcon,
  ListChecksIcon,
  LockKeyIcon,
  PathIcon,
  PlugsConnectedIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  SquaresFourIcon,
  TerminalWindowIcon,
  TrashIcon,
  UserIcon,
  UsersIcon,
  WrenchIcon,
  type Icon,
} from '@phosphor-icons/react'
import { useLayoutEffect, useState, type ComponentType, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, useNavigate } from 'react-router-dom'
import { useConsoleSidebar } from '@/layouts/ConsoleSidebarContext'

export interface SideNavItem {
  label: string
  to: string
  end?: boolean
  icon?: ComponentType<{ className?: string }>
}

const NAV_ICONS: Record<string, Icon> = {
  概述: SquaresFourIcon,
  基础设置: SlidersHorizontalIcon,
  修改配置: SlidersHorizontalIcon,
  修改名单: SlidersHorizontalIcon,
  修改分组: SlidersHorizontalIcon,
  修改策略: SlidersHorizontalIcon,
  域名: GlobeIcon,
  DNS: GlobeSimpleIcon,
  解析记录: GlobeSimpleIcon,
  HTTP: GlobeIcon,
  HTTPS: LockKeyIcon,
  TCP: PlugsConnectedIcon,
  TLS: LockKeyIcon,
  UDP: PlugsConnectedIcon,
  'Unix 监听': TerminalWindowIcon,
  源站: FolderOpenIcon,
  路由规则: PathIcon,
  重定向: ArrowBendUpRightIcon,
  重写规则: ArrowsClockwiseIcon,
  条件编辑: FunnelIcon,
  流量限制: GaugeIcon,
  WAF: ShieldCheckIcon,
  缓存: DatabaseIcon,
  刷新缓存: ArrowsClockwiseIcon,
  预热缓存: LightningIcon,
  认证: LockKeyIcon,
  防盗链: LinkBreakIcon,
  'User-Agent': UserIcon,
  '客户端 IP': GlobeIcon,
  请求限制: GaugeIcon,
  压缩: FileTextIcon,
  页面: FileTextIcon,
  'HTTP Headers': ListChecksIcon,
  WebSocket: PlugsConnectedIcon,
  WebP: ImageIcon,
  FastCGI: PlugsConnectedIcon,
  字符编码: FileTextIcon,
  静态资源: CubeIcon,
  其他设置: GearIcon,
  流量统计: ChartBarIcon,
  地区统计: GlobeIcon,
  运营商统计: GlobeIcon,
  客户端统计: UsersIcon,
  'WAF 统计': ShieldCheckIcon,
  统计监控: ChartLineUpIcon,
  访问日志: ClockCounterClockwiseIcon,
  删除网站: TrashIcon,
  删除集群: TrashIcon,
  'API 节点': PlugsConnectedIcon,
  数据库节点: DatabaseIcon,
  迁移向导: ArrowsLeftRightIcon,
  服务器设置: GearIcon,
  登录设置: KeyIcon,
  数据库配置: DatabaseIcon,
  数据库清理: TrashIcon,
  自动清理策略: WrenchIcon,
  方法耗时统计: ChartLineUpIcon,
  安装节点: CloudArrowUpIcon,
  运行日志: ClockCounterClockwiseIcon,
  节点详情: CubeIcon,
  节点设置: SlidersHorizontalIcon,
  缓存设置: DatabaseIcon,
  'SSH 设置': TerminalWindowIcon,
  'DDoS 防护': ShieldCheckIcon,
  'Systemd 服务': GearIcon,
  区域节点: GlobeIcon,
  'TCP 反向代理': PlugsConnectedIcon,
  'UDP 反向代理': PlugsConnectedIcon,
  'HTTP 反向代理': GlobeIcon,
  'WAF 规则分组': ShieldCheckIcon,
  'WAF IP 管理': ShieldCheckIcon,
  '返回网站列表': ArrowLeftIcon,
  '返回网站分组': ArrowLeftIcon,
  '返回系统设置': ArrowLeftIcon,
  '返回缓存策略': ArrowLeftIcon,
  '返回证书列表': ArrowLeftIcon,
  '返回统计指标': ArrowLeftIcon,
  '返回 IP 名单': ArrowLeftIcon,
  '返回 WAF 策略': ArrowLeftIcon,
  '返回 API 节点': ArrowLeftIcon,
}

function resolveNavIcon(label: string, icon?: ComponentType<{ className?: string }>) {
  if (icon) return icon
  return NAV_ICONS[label.replace(/\s+/g, ' ').trim()] ?? NAV_ICONS[label.replace(/\s+/g, '')] ?? SquaresFourIcon
}

export interface SideNavGroup {
  title?: string
  items: SideNavItem[]
}

export function DetailSidebar({
  backTo,
  backLabel,
  title,
  subtitle,
  groups,
}: {
  backTo: string
  backLabel: string
  title: ReactNode
  subtitle?: ReactNode
  groups: SideNavGroup[]
}) {
  const navigate = useNavigate()
  return (
    <div className="flex w-full shrink-0 flex-col gap-4">
      <Button
        variant="ghost"
        size="sm"
        icon={ArrowLeftIcon}
        className="w-fit"
        onClick={() => navigate(backTo)}
      >
        {backLabel}
      </Button>
      <div className="flex flex-col gap-1 px-1">
        <Text variant="heading" as="h1">
          {title}
        </Text>
        {subtitle && (
          <Text variant="secondary" size="xs">
            {subtitle}
          </Text>
        )}
      </div>
      <nav className="flex flex-col gap-4">
        {groups.map((group, index) => (
          <div key={group.title ?? `group-${index}`} className="flex flex-col gap-0.5">
            {group.title && (
              <div className="px-2 pb-1">
                <Text variant="secondary" size="xs">
                  {group.title}
                </Text>
              </div>
            )}
            {group.items.map((item) => {
              const ItemIcon = resolveNavIcon(item.label, item.icon)
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors ${
                      isActive
                        ? 'bg-kumo-tint font-medium text-kumo-default'
                        : 'text-kumo-subtle hover:bg-kumo-tint hover:text-kumo-default'
                    }`
                  }
                >
                  <ItemIcon className="size-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>
    </div>
  )
}

export function DetailPageFrame({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  const sidebarContext = useConsoleSidebar()
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null)

  useLayoutEffect(() => {
    if (!sidebarContext) {
      return
    }
    sidebarContext.setDetailSidebarActive(true)
    setPortalTarget(sidebarContext.slotRef.current)
    return () => {
      sidebarContext.setDetailSidebarActive(false)
    }
  }, [sidebarContext])

  return (
    <>
      {portalTarget ? createPortal(sidebar, portalTarget) : null}
      <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6">{children}</div>
    </>
  )
}
