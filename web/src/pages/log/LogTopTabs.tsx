import { Tabs } from '@cloudflare/kumo/components/tabs'
import { useLayoutEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'

const LOG_TABS = [
  {
    key: 'list',
    label: '日志列表',
    to: '/log',
    isActive: (pathname: string) => pathname === '/log',
  },
  {
    key: 'settings',
    label: '日志设置',
    to: '/log/settings',
    isActive: (pathname: string) => pathname === '/log/settings',
  },
  {
    key: 'clean',
    label: '清理日志',
    to: '/log/clean',
    isActive: (pathname: string) => pathname === '/log/clean',
  },
]

export function LogTabsLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const activeKey = LOG_TABS.find((tab) => tab.isActive(location.pathname))?.key ?? LOG_TABS[0].key
  const activeIndex = Math.max(
    0,
    LOG_TABS.findIndex((tab) => tab.key === activeKey),
  )
  const previousIndexRef = useRef(activeIndex)
  const direction = activeIndex >= previousIndexRef.current ? 'forward' : 'back'

  useLayoutEffect(() => {
    previousIndexRef.current = activeIndex
  }, [activeIndex])

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <Tabs
        className="w-fit max-w-full"
        variant="underline"
        value={activeKey}
        onValueChange={(value) => {
          const target = LOG_TABS.find((tab) => tab.key === value)
          if (target) {
            navigate(target.to)
          }
        }}
        tabs={LOG_TABS.map((tab) => ({ value: tab.key, label: tab.label }))}
      />
      <div
        key={`${location.pathname}${location.search}`}
        className={direction === 'forward' ? 'settings-tab-panel-forward' : 'settings-tab-panel-back'}
      >
        <Outlet />
      </div>
    </div>
  )
}
