import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api/client'
import { ConsoleSidebarContext } from '@/layouts/ConsoleSidebarContext'
import { ServerSiteLayout } from './ServerSiteLayout'

vi.mock('@/api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  ApiError: class ApiError extends Error {},
}))

function SidebarSlot({ children }: { children: React.ReactNode }) {
  const slotRef = useRef<HTMLDivElement>(null)
  return (
    <ConsoleSidebarContext.Provider value={{ slotRef, setDetailSidebarActive: () => {} }}>
      <div ref={slotRef} />
      {children}
    </ConsoleSidebarContext.Provider>
  )
}

describe('ServerSiteLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.get).mockResolvedValue({
      id: 1,
      name: '测试',
      description: '',
      type: 'httpProxy',
      typeName: 'CDN加速',
      isOn: true,
      clusterId: 1,
      clusterName: '默认集群',
      groupIds: [],
      domains: [],
      cname: '',
      supportCNAME: true,
      origins: [],
    })
  })

  it('hides site title and type, and uses collapsible parent menus', async () => {
    render(
      <MemoryRouter initialEntries={['/servers/1/settings/basic']}>
        <SidebarSlot>
          <Routes>
            <Route path="/servers" element={<div>网站列表页</div>} />
            <Route path="/servers/:serverId" element={<ServerSiteLayout />}>
              <Route path="settings/:section" element={<div>设置内容</div>} />
            </Route>
          </Routes>
        </SidebarSlot>
      </MemoryRouter>,
    )

    await screen.findByText('返回网站列表')
    expect(screen.queryByText('测试')).toBeNull()
    expect(screen.queryByText('CDN加速')).toBeNull()

    // 概述独立在基本分组之前
    const overviewLink = screen.getByRole('link', { name: '看板' })
    const domainsLink = screen.getByRole('link', { name: '域名与接入' })
    const basicToggle = screen.getByRole('button', { name: '基本' })
    expect(screen.queryByRole('button', { name: '看板' })).toBeNull()
    expect(
      overviewLink.compareDocumentPosition(domainsLink) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      domainsLink.compareDocumentPosition(basicToggle) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // 当前路由所在的母菜单默认展开, 其他母菜单保持折叠
    expect(screen.getByText('基本信息')).toBeTruthy()
    const trafficToggle = screen.getByRole('button', { name: '流量与协议' })
    expect(trafficToggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByText('HTTP').closest('[aria-hidden="true"]')).toBeTruthy()

    await userEvent.click(trafficToggle)
    expect(trafficToggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('HTTP')).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: '返回网站列表' }))
    await waitFor(() => {
      expect(screen.getByText('网站列表页')).toBeTruthy()
    })
  })
})
