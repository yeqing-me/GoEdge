import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Loader } from '@cloudflare/kumo/components/loader'
import { Sidebar } from '@cloudflare/kumo/components/sidebar'
import { Text } from '@cloudflare/kumo/components/text'
import { Tooltip, TooltipProvider } from '@cloudflare/kumo/components/tooltip'
import {
  Bell as BellIcon,
  History as ClockCounterClockwiseIcon,
  Cloud as CloudIcon,
  Gauge as GaugeIcon,
  Settings as GearIcon,
  Globe as GlobeIcon,
  Earth as GlobeSimpleIcon,
  ListChecks as ListChecksIcon,
  ShieldCheck as ShieldCheckIcon,
  LogOut as SignOutIcon,
  UserCog as UserGearIcon,
  User as UserIcon,
  Users as UsersIcon,
} from 'lucide-react'
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api } from '@/api/client'
import type { BadgeSummary, SystemStatus } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import { MinimalScrollbarRail, useElementScroll } from '@/components/MinimalScrollbar'
import { ThemeColorPicker } from '@/components/ThemeColorPicker'
import {
  applyTheme,
  createHueTheme,
  DEFAULT_THEME,
  readCachedTheme,
  themeHue,
} from '@/lib/theme'
import { isAdvancedSettingsPath, isBasicSettingsPath } from '@/pages/settings/SettingsTopTabs'
import { ConsoleSidebarContext } from './ConsoleSidebarContext'

interface NavSubItem {
  label: string
  path: string
  badge?: number
}

interface NavGroupItem {
  code: string
  module: string
  label: string
  path: string
  icon: ComponentType<{ className?: string }>
  subItems?: NavSubItem[]
}

export function ConsoleLayout() {
  const { admin, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [badges, setBadges] = useState<BadgeSummary | null>(null)
  const [status, setStatus] = useState<SystemStatus | null>(null)
  const [theme, setTheme] = useState<string>(() => readCachedTheme() || DEFAULT_THEME)
  const [detailSidebarActive, setDetailSidebarActive] = useState(false)
  const [detailSidebarScroll, setDetailSidebarScroll] = useState({ progress: 0, ratio: 1, scrollable: false })
  const [sidebarSlide, setSidebarSlide] = useState<'left' | 'right' | null>(null)
  const previousDetailSidebarActiveRef = useRef(detailSidebarActive)
  const detailSidebarSlotRef = useRef<HTMLDivElement | null>(null)
  const mainScrollRef = useRef<HTMLElement | null>(null)
  const mainScroll = useElementScroll(mainScrollRef, location.pathname)
  const sidebarContextValue = useMemo(
    () => ({ slotRef: detailSidebarSlotRef, setDetailSidebarActive }),
    [],
  )
  useLayoutEffect(() => {
    if (previousDetailSidebarActiveRef.current === detailSidebarActive) return
    previousDetailSidebarActiveRef.current = detailSidebarActive
    setSidebarSlide(detailSidebarActive ? 'left' : 'right')
  }, [detailSidebarActive])

  const updateDetailSidebarScroll = useCallback(() => {
    const el = detailSidebarSlotRef.current
    if (!el) return
    const maxScroll = el.scrollHeight - el.clientHeight
    const ratio = el.scrollHeight > 0 ? Math.min(1, Math.max(0.15, el.clientHeight / el.scrollHeight)) : 1
    setDetailSidebarScroll({
      progress: maxScroll > 0 ? Math.min(1, Math.max(0, el.scrollTop / maxScroll)) : 0,
      ratio,
      scrollable: maxScroll > 2,
    })
  }, [])

  useEffect(() => {
    const el = detailSidebarSlotRef.current
    if (!el) return
    el.addEventListener('scroll', updateDetailSidebarScroll, { passive: true })
    const resizeObserver = new ResizeObserver(updateDetailSidebarScroll)
    const observeContent = () => {
      resizeObserver.disconnect()
      resizeObserver.observe(el)
      if (el.firstElementChild) {
        resizeObserver.observe(el.firstElementChild)
      }
    }
    observeContent()
    updateDetailSidebarScroll()
    const mutationObserver = new MutationObserver(() => {
      observeContent()
      updateDetailSidebarScroll()
    })
    mutationObserver.observe(el, { childList: true })
    return () => {
      el.removeEventListener('scroll', updateDetailSidebarScroll)
      resizeObserver.disconnect()
      mutationObserver.disconnect()
    }
  }, [updateDetailSidebarScroll])

  useEffect(() => {
    if (!detailSidebarActive) return
    const el = detailSidebarSlotRef.current
    if (el) {
      el.scrollTop = 0
    }
    updateDetailSidebarScroll()
  }, [detailSidebarActive, updateDetailSidebarScroll])

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('goedge_sidebar_open')
      return saved === null ? true : saved === '1'
    } catch {
      return true
    }
  })

  function handleSidebarOpenChange(nextOpen: boolean) {
    setSidebarOpen(nextOpen)
    try {
      window.localStorage.setItem('goedge_sidebar_open', nextOpen ? '1' : '0')
    } catch {}
  }

  useEffect(() => {
    let cancelled = false
    const cachedTheme = readCachedTheme()
    if (cachedTheme) applyTheme(cachedTheme)
    api
      .get<SystemStatus>('/system/status')
      .then((res) => {
        if (!cancelled) setStatus(res)
      })
      .catch(() => {})

    let timer: number | undefined
    const schedule = (delay: number) => {
      timer = window.setTimeout(fetchBadges, delay)
    }
    const fetchBadges = () => {
      if (cancelled) return
      api
        .get<BadgeSummary>('/messages/badge')
        .then((res) => {
          if (cancelled) return
          setBadges(res)
          const dots = '••• '
          if (res.unreadMessages > 0) {
            if (!document.title.startsWith(dots)) document.title = dots + document.title
          } else if (document.title.startsWith(dots)) {
            document.title = document.title.substring(dots.length)
          }
          schedule(res.unreadMessages > 0 ? 30000 : 6000)
        })
        .catch(() => {
          schedule(30000)
        })
    }

    fetchBadges()
    return () => {
      cancelled = true
      if (timer !== undefined) window.clearTimeout(timer)
      if (document.title.startsWith('••• ')) document.title = document.title.substring(4)
    }
  }, [])

  const canAccess = (module: string) => {
    if (!admin) return false
    if (admin.isSuper) return true
    return admin.modules.includes(module)
  }

  const navItems: NavGroupItem[] = useMemo(
    () => [
      {
        code: 'dashboard',
        module: 'dashboard',
        label: '数据看板',
        path: '/dashboard',
        icon: GaugeIcon,
      },
      {
        code: 'servers',
        module: 'server',
        label: '网站管理',
        path: '/servers',
        icon: GlobeIcon,
        subItems: [
          { label: '网站列表', path: '/servers' },
          { label: '访问日志', path: '/servers/logs' },
          { label: '证书管理', path: '/servers/certs' },
          { label: '网站分组', path: '/servers/groups' },
          { label: '缓存策略', path: '/servers/components/cache' },
          { label: '刷新预热', path: '/servers/components/cache/batch' },
          { label: 'WAF策略', path: '/servers/components/waf' },
          { label: 'IP名单', path: '/servers/iplists', badge: badges?.unreadIPItems },
          { label: '统计指标', path: '/servers/metrics' },
        ],
      },
      {
        code: 'clusters',
        module: 'node',
        label: '边缘节点',
        path: '/clusters',
        icon: CloudIcon,
        subItems: [
          { label: '集群列表', path: '/clusters' },
          { label: '节点日志', path: '/clusters/logs', badge: badges?.unreadNodeLogs },
          { label: '区域设置', path: '/clusters/regions' },
          { label: '节点SSH', path: '/clusters/grants' },
          { label: '同步任务', path: '/clusters/tasks' },
        ],
      },
      {
        code: 'dns',
        module: 'dns',
        label: '域名解析',
        path: '/dns',
        icon: GlobeSimpleIcon,
        subItems: [
          { label: '集群列表', path: '/dns' },
          { label: 'DNS服务商', path: '/dns/providers' },
          { label: '问题修复', path: '/dns/issues' },
          { label: '同步任务', path: '/dns/tasks' },
        ],
      },
      {
        code: 'users',
        module: 'user',
        label: '平台用户',
        path: '/users',
        icon: UsersIcon,
      },
      {
        code: 'admins',
        module: 'admin',
        label: '系统用户',
        path: '/admins',
        icon: UserGearIcon,
      },
      {
        code: 'log',
        module: 'log',
        label: '日志审计',
        path: '/log',
        icon: ClockCounterClockwiseIcon,
        subItems: [
          { label: '日志列表', path: '/log' },
          { label: '日志设置', path: '/log/settings' },
          { label: '清理日志', path: '/log/clean' },
        ],
      },
      {
        code: 'settings',
        module: 'setting',
        label: '系统设置',
        path: '/settings',
        icon: GearIcon,
        subItems: [
          { label: '基础设置', path: '/settings' },
          { label: '高级设置', path: '/settings/advanced' },
        ],
      },
    ],
    [badges],
  )

  const visibleNavItems = navItems.filter((item) => canAccess(item.module))

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  function selectTheme(nextTheme: string) {
    applyTheme(nextTheme)
    setTheme(nextTheme)
  }

  function handleThemeHueCommit(hue: number) {
    selectTheme(createHueTheme(hue))
  }

  function handleThemeReset() {
    selectTheme(DEFAULT_THEME)
  }

  function isPathActive(path: string, exact = false) {
    if (exact) {
      return location.pathname === path
    }
    return location.pathname === path || location.pathname.startsWith(`${path}/`)
  }

  function isGroupActive(item: NavGroupItem) {
    if (isPathActive(item.path)) return true
    if (item.code === 'settings' && (isPathActive('/db') || isBasicSettingsPath(location.pathname) || isAdvancedSettingsPath(location.pathname))) {
      return true
    }
    return item.subItems?.some((sub) => isPathActive(sub.path)) ?? false
  }

  const activeGroupCodes = useMemo(
    () =>
      navItems
        .filter((item) => item.subItems && item.subItems.length > 0 && isGroupActive(item))
        .map((item) => item.code),
    [navItems, location.pathname],
  )

  const activeGroupKey = activeGroupCodes.join(',')
  const manualOpenRef = useRef<Record<string, boolean>>({})

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    for (const code of activeGroupCodes) {
      initial[code] = true
    }
    return initial
  })

  useEffect(() => {
    const activeSet = new Set(activeGroupCodes)
    for (const code of activeGroupCodes) {
      delete manualOpenRef.current[code]
    }
    setOpenGroups((prev) => {
      const next: Record<string, boolean> = {}
      let changed = false
      for (const item of navItems) {
        if (!item.subItems || item.subItems.length === 0) continue
        const shouldBeOpen = activeSet.has(item.code) || Boolean(manualOpenRef.current[item.code])
        next[item.code] = shouldBeOpen
        if (Boolean(prev[item.code]) !== shouldBeOpen) {
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [activeGroupKey])

  return (
    <ConsoleSidebarContext.Provider value={sidebarContextValue}>
    <TooltipProvider delay={150}>
      <Sidebar.Provider
        open={detailSidebarActive || sidebarOpen}
        onOpenChange={handleSidebarOpenChange}
        peekable
        className="h-svh overflow-hidden bg-kumo-canvas text-kumo-default"
      >
      <Sidebar>
        <Sidebar.Header className="px-[18px]">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2.5 text-left"
          >
            <ShieldCheckIcon className="size-5 shrink-0 text-kumo-brand" />
            <div className="flex min-w-0 items-center gap-2 group-data-[state=collapsed]/sidebar:hidden">
              <Text variant="heading" as="span">
                {status?.productName || 'GoEdge'}
              </Text>
              {status?.showVersion && status.version && (
                <Badge variant="secondary">v{status.version}</Badge>
              )}
            </div>
          </button>
        </Sidebar.Header>

        {!detailSidebarActive && (
        <>
        <Sidebar.Content
          className={`[&_[data-sidebar=menu-button]>div]:translate-x-[-3px]! [&_[data-sidebar=viewport]]:px-[11px]! ${
            sidebarSlide === 'right' && !detailSidebarActive ? 'sidebar-slide-in-right' : ''
          }`}
        >
          <Sidebar.Group>
            <Sidebar.Menu>
              {visibleNavItems.map((item) => {
                const groupActive = isGroupActive(item)
                if (!item.subItems || item.subItems.length === 0) {
                  return (
                    <Sidebar.MenuItem key={item.code}>
                      <Sidebar.MenuButton
                        icon={item.icon}
                        active={groupActive}
                        onClick={() => navigate(item.path)}
                      >
                        {item.label}
                      </Sidebar.MenuButton>
                    </Sidebar.MenuItem>
                  )
                }

                return (
                  <Sidebar.Collapsible
                    key={item.code}
                    open={Boolean(openGroups[item.code])}
                    onOpenChange={(open) => {
                      if (open) {
                        if (!groupActive) {
                          manualOpenRef.current[item.code] = true
                        }
                      } else {
                        delete manualOpenRef.current[item.code]
                      }
                      setOpenGroups((prev) =>
                        prev[item.code] === open ? prev : { ...prev, [item.code]: open },
                      )
                    }}
                  >
                    <Sidebar.MenuItem>
                      <Sidebar.CollapsibleTrigger
                        render={
                          <Sidebar.MenuButton icon={item.icon}>
                            {item.label}
                            <Sidebar.MenuChevron />
                          </Sidebar.MenuButton>
                        }
                      />
                      <Sidebar.CollapsibleContent>
                        <Sidebar.MenuSub>
                          {item.subItems.map((sub) => {
                            const exact =
                              sub.path === '/servers' ||
                              sub.path === '/clusters' ||
                              sub.path === '/dns' ||
                              sub.path === '/settings' ||
                              sub.path === '/log'
                            const subActive =
                              item.code === 'settings'
                                ? sub.path === '/settings/advanced'
                                  ? isAdvancedSettingsPath(location.pathname)
                                  : isBasicSettingsPath(location.pathname)
                                : isPathActive(sub.path, exact)
                            return (
                              <Sidebar.MenuSubItem key={sub.path}>
                                <Sidebar.MenuSubButton
                                  active={subActive}
                                  onClick={() => navigate(sub.path)}
                                >
                                  <span>{sub.label}</span>
                                  {sub.badge !== undefined && sub.badge > 0 && (
                                    <Sidebar.MenuBadge>
                                      {sub.badge > 99 ? '99+' : sub.badge}
                                    </Sidebar.MenuBadge>
                                  )}
                                </Sidebar.MenuSubButton>
                              </Sidebar.MenuSubItem>
                            )
                          })}
                        </Sidebar.MenuSub>
                      </Sidebar.CollapsibleContent>
                    </Sidebar.MenuItem>
                  </Sidebar.Collapsible>
                )
              })}
            </Sidebar.Menu>
          </Sidebar.Group>
        </Sidebar.Content>

        <Sidebar.Footer className="px-[11px]!">
          <Tooltip content="展开/折叠侧边栏" render={<Sidebar.Trigger aria-label="展开/折叠侧边栏" />} />
        </Sidebar.Footer>
        </>
        )}
        <div
          className={
            detailSidebarActive
              ? `relative flex min-h-0 flex-1 flex-col ${sidebarSlide === 'left' ? 'sidebar-slide-in-left' : ''}`
              : 'hidden'
          }
        >
          <div
            ref={detailSidebarSlotRef}
            className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          />
          {detailSidebarActive && detailSidebarScroll.scrollable && (
            <div className="pointer-events-none absolute right-0 top-4 bottom-4 w-1">
              <div
                className="absolute inset-x-0 rounded-full bg-muted-foreground/45"
                style={{
                  height: `${detailSidebarScroll.ratio * 100}%`,
                  top: `${detailSidebarScroll.progress * (100 - detailSidebarScroll.ratio * 100)}%`,
                }}
              />
            </div>
          )}
        </div>
      </Sidebar>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-[58px] shrink-0 items-center justify-between border-b border-kumo-line bg-kumo-base px-4">
          <div className="flex items-center gap-3">
            {status?.demoMode && <Badge variant="beta">演示模式</Badge>}
          </div>

          <div className="flex items-center gap-1.5">
            {canAccess('node') && (badges?.hasNodeTasks || badges?.hasErrorNodeTasks) && (
              <Button
                variant="ghost"
                icon={ListChecksIcon}
                aria-label="节点任务"
                title={badges.hasErrorNodeTasks ? '节点任务 (异常)' : '节点任务'}
                className={`size-8 justify-center p-0 ${isPathActive('/clusters/tasks') ? 'bg-kumo-tint' : ''}`}
                onClick={() => navigate('/clusters/tasks')}
              />
            )}

            {canAccess('dns') && (badges?.hasDNSTasks || badges?.hasErrorDNSTasks) && (
              <Button
                variant="ghost"
                icon={GlobeSimpleIcon}
                aria-label="DNS任务"
                title={badges.hasErrorDNSTasks ? 'DNS任务 (异常)' : 'DNS任务'}
                className={`size-8 justify-center p-0 ${isPathActive('/dns/tasks') ? 'bg-kumo-tint' : ''}`}
                onClick={() => navigate('/dns/tasks')}
              />
            )}

            <Button
              variant="ghost"
              icon={BellIcon}
              aria-label="消息"
              title={badges && badges.unreadMessages > 0 ? `消息 (${badges.unreadMessages > 99 ? '99+' : badges.unreadMessages})` : '消息'}
              className={`size-8 justify-center p-0 ${isPathActive('/messages') ? 'bg-kumo-tint' : ''}`}
              onClick={() => navigate('/messages')}
            />

            <ThemeColorPicker
              hue={themeHue(theme)}
              isDefault={theme === DEFAULT_THEME}
              onHueCommit={handleThemeHueCommit}
              onReset={handleThemeReset}
            />

            <Button
              variant="ghost"
              icon={UserIcon}
              aria-label={admin?.fullname || admin?.username || '个人资料'}
              title={admin?.fullname || admin?.username || '个人资料'}
              className={`size-8 justify-center p-0 ${isPathActive('/profile') ? 'bg-kumo-tint' : ''}`}
              onClick={() => navigate('/profile')}
            />

            <Button
              variant="ghost"
              icon={SignOutIcon}
              aria-label="退出"
              title="退出"
              className="size-8 justify-center p-0"
              onClick={handleLogout}
            />
          </div>
        </header>

        <div className="relative flex min-h-0 flex-1">
          <main ref={mainScrollRef} className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <Suspense
              fallback={
                <div className="flex min-h-[40vh] items-center justify-center text-kumo-subtle">
                  <Loader size="lg" aria-label="加载中" />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </main>
          <MinimalScrollbarRail state={mainScroll} />
        </div>
      </div>
    </Sidebar.Provider>
    </TooltipProvider>
    </ConsoleSidebarContext.Provider>
  )
}
