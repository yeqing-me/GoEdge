import { Text } from '@cloudflare/kumo/components/text'
import {
  CornerUpRight as ArrowBendUpRightIcon,
  ArrowLeft as ArrowLeftIcon,
  ChevronRight as CaretRightIcon,
  RefreshCw as ArrowsClockwiseIcon,
  ArrowLeftRight as ArrowsLeftRightIcon,
  ChartColumn as ChartBarIcon,
  ChartLine as ChartLineUpIcon,
  History as ClockCounterClockwiseIcon,
  CloudUpload as CloudArrowUpIcon,
  Box as CubeIcon,
  Database as DatabaseIcon,
  FileText as FileTextIcon,
  FolderOpen as FolderOpenIcon,
  Filter as FunnelIcon,
  Gauge as GaugeIcon,
  Settings as GearIcon,
  Globe as GlobeIcon,
  Earth as GlobeSimpleIcon,
  Image as ImageIcon,
  KeyRound as KeyIcon,
  Zap as LightningIcon,
  Unlink as LinkBreakIcon,
  ListChecks as ListChecksIcon,
  LockKeyhole as LockKeyIcon,
  Route as PathIcon,
  Cable as PlugsConnectedIcon,
  ShieldCheck as ShieldCheckIcon,
  SlidersHorizontal as SlidersHorizontalIcon,
  LayoutGrid as SquaresFourIcon,
  SquareTerminal as TerminalWindowIcon,
  Trash2 as TrashIcon,
  User as UserIcon,
  Users as UsersIcon,
  Wrench as WrenchIcon,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useConsoleSidebar } from '@/layouts/ConsoleSidebarContext'

export interface SideNavItem {
  label: string
  to: string
  end?: boolean
  icon?: ComponentType<{ className?: string }>
  status?: 'on' | 'off' | 'important'
}

const NAV_ICONS: Record<string, LucideIcon> = {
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
  'WAF统计': ShieldCheckIcon,
  统计监控: ChartLineUpIcon,
  访问日志: ClockCounterClockwiseIcon,
  删除: TrashIcon,
  删除网站: TrashIcon,
  删除集群: TrashIcon,
  '主控': PlugsConnectedIcon,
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
  'SSH设置': TerminalWindowIcon,
  'DDoS防护': ShieldCheckIcon,
  'Systemd服务': GearIcon,
  区域节点: GlobeIcon,
  'TCP 反向代理': PlugsConnectedIcon,
  'UDP 反向代理': PlugsConnectedIcon,
  'HTTP 反向代理': GlobeIcon,
  'WAF 规则分组': ShieldCheckIcon,
  'WAF IP管理': ShieldCheckIcon,
  '返回网站列表': ArrowLeftIcon,
  '返回网站分组': ArrowLeftIcon,
  '返回系统设置': ArrowLeftIcon,
  '返回缓存策略': ArrowLeftIcon,
  '返回证书列表': ArrowLeftIcon,
  '返回统计指标': ArrowLeftIcon,
  '返回 IP名单': ArrowLeftIcon,
  '返回 WAF策略': ArrowLeftIcon,
  '返回主控': ArrowLeftIcon,
}

function resolveNavIcon(label: string, icon?: ComponentType<{ className?: string }>) {
  if (icon) return icon
  return NAV_ICONS[label.replace(/\s+/g, ' ').trim()] ?? NAV_ICONS[label.replace(/\s+/g, '')] ?? SquaresFourIcon
}

export interface SideNavGroup {
  title?: string
  icon?: ComponentType<{ className?: string }>
  items: SideNavItem[]
}

function isNavItemActive(pathname: string, item: SideNavItem) {
  if (item.end) return pathname === item.to
  return pathname === item.to || pathname.startsWith(`${item.to}/`)
}

export function DetailSidebar({
  backTo,
  backLabel,
  title,
  subtitle,
  groups,
  collapsible = false,
}: {
  backTo: string
  backLabel: string
  title?: ReactNode
  subtitle?: ReactNode
  groups: SideNavGroup[]
  collapsible?: boolean
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const activeGroupKey = groups.find((group) =>
    group.items.some((item) => isNavItemActive(location.pathname, item)),
  )?.title
  const manualOpenRef = useRef<Record<string, boolean>>({})
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    collapsible && activeGroupKey ? { [activeGroupKey]: true } : {},
  )

  useEffect(() => {
    if (!collapsible) return
    if (activeGroupKey) {
      delete manualOpenRef.current[activeGroupKey]
    }
    setOpenGroups((prev) => {
      const next: Record<string, boolean> = {}
      let changed = false
      for (const group of groups) {
        if (!group.title) continue
        const shouldBeOpen = group.title === activeGroupKey || Boolean(manualOpenRef.current[group.title])
        next[group.title] = shouldBeOpen
        if (Boolean(prev[group.title]) !== shouldBeOpen) {
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [activeGroupKey, collapsible])

  function renderItems(items: SideNavItem[]) {
    return items.map((item) => {
      const ItemIcon = resolveNavIcon(item.label, item.icon)
      return (
        <NavLink
          key={`${item.to}-${item.label}`}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            `flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors ${
              isActive ? 'bg-kumo-tint text-kumo-default' : 'text-kumo-default hover:bg-kumo-tint'
            }`
          }
        >
          <ItemIcon className="size-4 shrink-0 opacity-40" />
          <span>{item.label}</span>
          {item.status === 'off' && <span className="ml-auto text-[10px] text-kumo-subtle">关</span>}
          {item.status === 'important' && <span className="ml-auto text-[10px] text-kumo-subtle">开</span>}
        </NavLink>
      )
    })
  }

  return (
    <div className={`flex w-full shrink-0 flex-col ${collapsible ? '-mt-2 gap-0' : 'gap-4'}`}>
      <button
        type="button"
        onClick={() => navigate(backTo)}
        className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium text-kumo-default transition-colors hover:bg-kumo-tint"
      >
        <ArrowLeftIcon className="size-4 shrink-0 opacity-40" />
        <span>{backLabel}</span>
      </button>
      {collapsible && <div className="h-2" aria-hidden="true" />}
      {collapsible && <div className="h-px w-full bg-kumo-line" />}
      {(title || subtitle) && (
        <div className="flex flex-col gap-1 px-1">
          {title && (
            <Text variant="heading" as="h1">
              {title}
            </Text>
          )}
          {subtitle && (
            <Text variant="secondary" size="xs">
              {subtitle}
            </Text>
          )}
        </div>
      )}
      <nav className={`flex flex-col ${collapsible ? 'gap-0' : 'gap-2'}`}>
        {groups.map((group, index) => {
          const groupKey = group.title ?? `group-${index}`
          const GroupIcon = group.icon
          const isOpen = openGroups[groupKey] ?? (collapsible ? activeGroupKey === groupKey : true)
          if (collapsible && group.title) {
            return (
              <div key={groupKey} className={`flex flex-col ${collapsible ? 'gap-0' : 'gap-0.5'}`}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => {
                    const nextOpen = !isOpen
                    if (nextOpen) {
                      if (groupKey !== activeGroupKey) {
                        manualOpenRef.current[groupKey] = true
                      }
                    } else {
                      delete manualOpenRef.current[groupKey]
                    }
                    setOpenGroups((prev) => ({ ...prev, [groupKey]: nextOpen }))
                  }}
                  className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium text-kumo-default transition-colors hover:bg-kumo-tint"
                >
                  {GroupIcon ? (
                    <GroupIcon className="size-4 shrink-0 opacity-40" />
                  ) : (
                    <SquaresFourIcon className="size-4 shrink-0 opacity-40" />
                  )}
                  <span className="flex-1">{group.title}</span>
                  <CaretRightIcon
                    className={`size-3.5 shrink-0 opacity-60 transition-transform ${isOpen ? 'rotate-90' : ''}`}
                  />
                </button>
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                    isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                  aria-hidden={!isOpen}
                  inert={!isOpen}
                >
                  <div className="overflow-hidden">
                    <div className={`flex flex-col ${collapsible ? 'gap-0' : 'gap-0.5'} pl-4`}>
                      {renderItems(group.items)}
                    </div>
                  </div>
                </div>
              </div>
            )
          }
          return (
            <div
              key={groupKey}
              className={`flex flex-col ${collapsible ? 'gap-0' : 'gap-0.5'} ${
                collapsible && !group.title && index === 0 ? 'pt-2' : ''
              }`}
            >
              {group.title && (
                <div className="flex items-center gap-2 px-2 pb-1">
                  {GroupIcon && <GroupIcon className="size-3.5 shrink-0 text-kumo-subtle" />}
                  <Text variant="secondary" size="xs">
                    {group.title}
                  </Text>
                </div>
              )}
              {renderItems(group.items)}
            </div>
          )
        })}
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
