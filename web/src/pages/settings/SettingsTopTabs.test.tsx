import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { SettingsTopTabs } from './SettingsTopTabs'

describe('SettingsTopTabs', () => {
  it('navigates between basic settings tabs', async () => {
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <SettingsTopTabs section="basic" />
        <Routes>
          <Route path="/settings" element={<div>管理界面设置页</div>} />
          <Route path="/settings/security" element={<div>安全设置页</div>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('管理界面设置')).toBeTruthy()
    expect(screen.getByText('检查更新')).toBeTruthy()
    expect(screen.queryByText('Web服务')).toBeNull()
    expect(screen.queryByText('个人资料')).toBeNull()
    expect(screen.queryByText('登录设置')).toBeNull()
    await userEvent.click(screen.getByText('安全设置'))
    expect(await screen.findByText('安全设置页')).toBeTruthy()
  })

  it('navigates between advanced settings tabs', async () => {
    render(
      <MemoryRouter initialEntries={['/settings/database']}>
        <SettingsTopTabs section="advanced" />
        <Routes>
          <Route path="/settings/database" element={<div>数据库页</div>} />
          <Route path="/settings/master" element={<div>主控页</div>} />
          <Route path="/db" element={<div>数据库节点页</div>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('日志数据库')).toBeTruthy()
    const tabs = screen.getAllByRole('tab').map((el) => el.textContent)
    expect(tabs).toEqual(['主控', '数据库', '日志数据库', '迁移'])
    await userEvent.click(screen.getByText('主控'))
    expect(await screen.findByText('主控页')).toBeTruthy()
  })
})
