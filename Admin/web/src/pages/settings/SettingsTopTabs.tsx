import { Tabs } from '@cloudflare/kumo/components/tabs'
import { useLayoutEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'

export type SettingsSection = 'basic' | 'advanced'

export interface SettingsTabDef {
  key: string
  label: string
  to: string
  isActive: (pathname: string, queryTab: string) => boolean
}

export const BASIC_SETTINGS_TABS: SettingsTabDef[] = [
  {
    key: 'server',
    label: 'Web服务',
    to: '/settings/server',
    isActive: (pathname) => pathname === '/settings/server',
  },
  {
    key: 'ui',
    label: '管理界面设置',
    to: '/settings',
    isActive: (pathname, queryTab) =>
      (pathname === '/settings' || pathname === '/settings/ui') && (!queryTab || queryTab === 'ui'),
  },
  {
    key: 'security',
    label: '安全设置',
    to: '/settings/security',
    isActive: (pathname, queryTab) =>
      pathname === '/settings/security' || (pathname === '/settings' && queryTab === 'security'),
  },
  {
    key: 'updates',
    label: '检查更新',
    to: '/settings/updates',
    isActive: (pathname, queryTab) =>
      pathname === '/settings/updates' || (pathname === '/settings' && queryTab === 'updates'),
  },
  {
    key: 'profile',
    label: '个人资料',
    to: '/settings/profile',
    isActive: (pathname, queryTab) =>
      pathname === '/settings/profile' || (pathname === '/settings' && queryTab === 'profile'),
  },
  {
    key: 'login',
    label: '登录设置',
    to: '/settings/login',
    isActive: (pathname) => pathname === '/settings/login',
  },
]

export const ADVANCED_SETTINGS_TABS: SettingsTabDef[] = [
  {
    key: 'database',
    label: '数据库',
    to: '/settings/database',
    isActive: (pathname) =>
      pathname === '/settings/advanced' ||
      pathname === '/settings/database' ||
      pathname.startsWith('/settings/database/'),
  },
  {
    key: 'api',
    label: 'API节点',
    to: '/settings/api',
    isActive: (pathname) => pathname === '/settings/api' || pathname.startsWith('/settings/api/'),
  },
  {
    key: 'db',
    label: '日志数据库',
    to: '/db',
    isActive: (pathname) => pathname === '/db' || pathname.startsWith('/db/'),
  },
  {
    key: 'transfer',
    label: '迁移',
    to: '/settings/transfer',
    isActive: (pathname) => pathname === '/settings/transfer' || pathname.startsWith('/settings/transfer/'),
  },
]

export function isBasicSettingsPath(pathname: string) {
  return BASIC_SETTINGS_TABS.some((tab) => tab.isActive(pathname, ''))
}

export function isAdvancedSettingsPath(pathname: string) {
  return ADVANCED_SETTINGS_TABS.some((tab) => tab.isActive(pathname, ''))
}

export function SettingsTopTabs({ section }: { section: SettingsSection }) {
  const location = useLocation()
  const navigate = useNavigate()
  const queryTab = new URLSearchParams(location.search).get('tab') ?? ''
  const tabs = section === 'basic' ? BASIC_SETTINGS_TABS : ADVANCED_SETTINGS_TABS
  const activeKey = tabs.find((tab) => tab.isActive(location.pathname, queryTab))?.key ?? tabs[0].key

  return (
    <Tabs
      variant="underline"
      value={activeKey}
      onValueChange={(value) => {
        const target = tabs.find((tab) => tab.key === value)
        if (target) {
          navigate(target.to)
        }
      }}
      tabs={tabs.map((tab) => ({ value: tab.key, label: tab.label }))}
    />
  )
}


export function SettingsTabsLayout({ section }: { section: SettingsSection }) {
  const location = useLocation()
  const queryTab = new URLSearchParams(location.search).get('tab') ?? ''
  const tabs = section === 'basic' ? BASIC_SETTINGS_TABS : ADVANCED_SETTINGS_TABS
  const activeKey = tabs.find((tab) => tab.isActive(location.pathname, queryTab))?.key ?? tabs[0].key
  const activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.key === activeKey),
  )
  const previousIndexRef = useRef(activeIndex)
  const direction = activeIndex >= previousIndexRef.current ? 'forward' : 'back'

  useLayoutEffect(() => {
    previousIndexRef.current = activeIndex
  }, [activeIndex])

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <SettingsTopTabs section={section} />
      <div
        key={`${location.pathname}${location.search}`}
        className={direction === 'forward' ? 'settings-tab-panel-forward' : 'settings-tab-panel-back'}
      >
        <Outlet />
      </div>
    </div>
  )
}
