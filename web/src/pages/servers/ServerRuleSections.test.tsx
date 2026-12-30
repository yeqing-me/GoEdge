import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api/client'
import { RewriteSection } from './ServerRuleSections'

vi.mock('@/api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  ApiError: class ApiError extends Error {},
}))

describe('RewriteSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.get).mockResolvedValue({ rewrite: [] })
    vi.mocked(api.put).mockResolvedValue({ ok: true })
  })

  it('creates a rewrite rule through the dialog', async () => {
    render(<RewriteSection baseUrl="/servers/1" />)
    await screen.findByRole('heading', { name: '重写规则' })
    await userEvent.click(screen.getByRole('button', { name: '添加重写规则' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('匹配规则（正则） *'), '^/old/(.*)$')
    await userEvent.type(within(dialog).getByLabelText('目标 URL *'), '/new/$1')
    await userEvent.click(within(dialog).getByRole('button', { name: '保存' }))
    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith(
        '/servers/1/settings/rewrite',
        expect.objectContaining({
          value: [expect.objectContaining({ pattern: '^/old/(.*)$', replace: '/new/$1' })],
        }),
      )
    })
  })
})
