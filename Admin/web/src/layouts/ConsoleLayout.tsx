import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Loader } from '@cloudflare/kumo/components/loader'
import { Sidebar } from '@cloudflare/kumo/components/sidebar'
import { Text } from '@cloudflare/kumo/components/text'
import { Tooltip, TooltipProvider } from '@cloudflare/kumo/components/tooltip'
import {
  BellIcon,
  ClockCounterClockwiseIcon,
  CloudIcon,
  GaugeIcon,
  GearIcon,
  GlobeIcon,
  GlobeSimpleIcon,
  InfoIcon,
  ListChecksIcon,
  PaletteIcon,
  ShieldCheckIcon,
  SignOutIcon,
  TranslateIcon,
  UserCircleIcon,
  UserGearIcon,
  UsersIcon,
} from '@phosphor-icons/react'
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api } from '@/api/client'
import type { BadgeSummary, SystemStatus } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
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
  const [detailSidebarActive, setDetailSidebarActive] = useState(false)
  const [detailSidebarScroll, setDetailSidebarScroll] = useState({ progress: 0, ratio: 1, scrollable: false })
  const [sidebarSlide, setSidebarSlide] = useState<'left' | 'right' | null>(null)
  const previousDetailSidebarActiveRef = useRef(detailSidebarActive)
  const detailSidebarSlotRef = useRef<HTMLDivElement | null>(null)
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
    const cachedTheme = (() => {
      try {
        return window.localStorage.getItem('goedge_theme') || ''
      } catch {
        return ''
      }
    })()
    if (cachedTheme) applyTheme(cachedTheme)
    api
      .get<{ theme?: string }>('/ui/theme')
      .then((res) => {
        if (!cancelled && res.theme) applyTheme(res.theme)
      })
      .catch(() => {})
    api
      .get<SystemStatus>('/system/status')
      .then((res) => {
        if (!cancelled) setStatus(res)
      })
      .catch(() => {})

    const fetchBadges = () => {
      api
        .get<BadgeSummary>('/messages/badge')
        .then((res) => {
          if (!cancelled) setBadges(res)
        })
        .catch(() => {})
    }

    fetchBadges()
    const timer = window.setInterval(fetchBadges, 30000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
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
        label: '仪表盘',
        path: '/dashboard',
        icon: GaugeIcon,
      },
      {
        code: 'servers',
        module: 'server',
        label: '网站服务',
        path: '/servers',
        icon: GlobeIcon,
        subItems: [
          { label: '网站列表', path: '/servers' },
          { label: '访问日志', path: '/servers/logs' },
          { label: 'SSL 证书', path: '/servers/certs' },
          { label: '网站分组', path: '/servers/groups' },
          { label: '缓存策略', path: '/servers/components/cache' },
          { label: '刷新/预热', path: '/servers/components/cache/batch' },
          { label: 'WAF 策略', path: '/servers/components/waf' },
          { label: 'IP 名单', path: '/servers/iplists', badge: badges?.unreadIPItems },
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
          { label: '节点集群', path: '/clusters' },
          { label: '运行日志', path: '/clusters/logs', badge: badges?.unreadNodeLogs },
          { label: '区域监控', path: '/clusters/regions' },
          { label: 'SSH 认证', path: '/clusters/grants' },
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
          { label: 'DNS 集群', path: '/dns' },
          { label: 'DNS 服务商', path: '/dns/providers' },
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
        label: '审计日志',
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
          { label: '服务器设置', path: '/settings/server' },
          { label: '登录设置', path: '/settings/login' },
          { label: '数据库配置', path: '/settings/database' },
          { label: '数据库清理', path: '/settings/database/clean' },
          { label: '自动清理策略', path: '/settings/database/clean-setting' },
          { label: 'API 节点', path: '/settings/api' },
          { label: '数据库节点', path: '/db' },
          { label: '迁移向导', path: '/settings/transfer' },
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

  async function handleSwitchLang() {
    try {
      await api.post('/settings/lang/switch')
      window.location.reload()
    } catch {}
  }

  function applyTheme(theme: string) {
    document.documentElement.dataset.theme = theme || 'theme1'
    try {
      window.localStorage.setItem('goedge_theme', theme || 'theme1')
    } catch {}
  }

  async function handleSwitchTheme() {
    try {
      const res = await api.post<{ theme: string }>('/ui/theme/switch')
      applyTheme(res.theme)
    } catch {}
  }

  function isPathActive(path: string, exact = false) {
    if (exact) {
      return location.pathname === path
    }
    return location.pathname === path || location.pathname.startsWith(`${path}/`)
  }

  function isGroupActive(item: NavGroupItem) {
    if (isPathActive(item.path)) return true
    if (item.code === 'settings' && location.pathname.startsWith('/db')) return true
    return item.subItems?.some((sub) => isPathActive(sub.path)) ?? false
  }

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
            <ShieldCheckIcon weight="fill" className="size-5 shrink-0 text-kumo-brand" />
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
                  <Sidebar.Collapsible key={item.code} defaultOpen={groupActive}>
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
                            const subActive = isPathActive(sub.path, exact)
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
              <Sidebar.MenuItem>
                <Sidebar.MenuButton
                  icon={InfoIcon}
                  active={isPathActive('/about')}
                  onClick={() => navigate('/about')}
                >
                  关于系统
                </Sidebar.MenuButton>
              </Sidebar.MenuItem>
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
            <div className="pointer-events-none absolute right-0.5 top-4 bottom-4 w-1">
              <div
                className="absolute right-0 w-1 rounded-full bg-kumo-subtle/40"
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
                className={`h-8 px-2.5 text-sm ${isPathActive('/clusters/tasks') ? 'bg-kumo-tint' : ''}`}
                onClick={() => navigate('/clusters/tasks')}
              >
                节点任务
                {badges.hasErrorNodeTasks && <Badge variant="error">异常</Badge>}
              </Button>
            )}

            {canAccess('dns') && (badges?.hasDNSTasks || badges?.hasErrorDNSTasks) && (
              <Button
                variant="ghost"
                icon={GlobeSimpleIcon}
                className={`h-8 px-2.5 text-sm ${isPathActive('/dns/tasks') ? 'bg-kumo-tint' : ''}`}
                onClick={() => navigate('/dns/tasks')}
              >
                DNS 任务
                {badges.hasErrorDNSTasks && <Badge variant="error">异常</Badge>}
              </Button>
            )}

            <Button
              variant="ghost"
              icon={BellIcon}
              className={`h-8 px-2.5 text-sm ${isPathActive('/messages') ? 'bg-kumo-tint' : ''}`}
              onClick={() => navigate('/messages')}
            >
              消息
              {badges && badges.unreadMessages > 0 && (
                <Badge variant="error">{badges.unreadMessages > 99 ? '99+' : badges.unreadMessages}</Badge>
              )}
            </Button>

            <Button
              variant="ghost"
              icon={PaletteIcon}
              aria-label="切换主题"
              title="切换主题"
              className="h-8 px-2.5"
              onClick={() => void handleSwitchTheme()}
            />

            <Button
              variant="ghost"
              icon={TranslateIcon}
              aria-label="切换语言"
              title="切换语言"
              className="h-8 px-2.5"
              onClick={() => void handleSwitchLang()}
            />

            <Button
              variant="ghost"
              icon={UserCircleIcon}
              className={`h-8 px-2.5 text-sm ${isPathActive('/settings/profile') ? 'bg-kumo-tint' : ''}`}
              onClick={() => navigate('/settings/profile')}
            >
              {admin?.fullname || admin?.username}
            </Button>

            <Button variant="ghost" icon={SignOutIcon} className="h-8 px-2.5 text-sm" onClick={handleLogout}>
              退出
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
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
      </div>
    </Sidebar.Provider>
    </TooltipProvider>
    </ConsoleSidebarContext.Provider>
  )
}
