import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api/client'
import { TipMessageBox } from './TipMessageBox'

vi.mock('@/api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  ApiError: class ApiError extends Error {},
}))

describe('TipMessageBox', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads and hides a tip', async () => {
    vi.mocked(api.get).mockResolvedValue({ visible: true })
    vi.mocked(api.post).mockResolvedValue({ ok: true })
    render(<TipMessageBox code="iplist-public-tip">这是公用 IP 名单提示</TipMessageBox>)
    expect(await screen.findByText('这是公用 IP 名单提示')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: '关闭' }))
    expect(api.post).toHaveBeenCalledWith('/ui/tips/iplist-public-tip/hide')
    expect(screen.queryByText('这是公用 IP 名单提示')).toBeNull()
  })
})
