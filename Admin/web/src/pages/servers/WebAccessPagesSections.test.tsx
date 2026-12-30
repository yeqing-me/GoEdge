import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api/client'
import { WebAccessSection, WebPagesSection } from './WebAccessPagesSections'

vi.mock('@/api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  ApiError: class ApiError extends Error {},
}))

describe('WebAccessSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url.includes('auth-policy-options')) {
        return Promise.resolve({
          items: [
            { code: 'basicAuth', name: '基本认证' },
            { code: 'subRequest', name: '子请求' },
          ],
        })
      }
      return Promise.resolve({ access: { isOn: false, isPrior: false, policyRefs: [] } })
    })
    vi.mocked(api.put).mockResolvedValue({ ok: true })
    vi.mocked(api.post).mockResolvedValue({ id: 1 })
  })

  it('creates a basic auth policy through the dialog', async () => {
    render(<WebAccessSection baseUrl="/servers/1" />)
    await screen.findByRole('heading', { name: '访问认证' })
    await userEvent.click(screen.getByRole('button', { name: '添加鉴权方式' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('名称 *'), 'AdminAuth')
    await userEvent.type(within(dialog).getByLabelText('用户名'), 'alice')
    await userEvent.type(within(dialog).getByLabelText('密码'), 'secret')
    await userEvent.click(within(dialog).getByRole('button', { name: '保存' }))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/servers/1/settings/access/policies',
        expect.objectContaining({
          name: 'AdminAuth',
          type: 'basicAuth',
          params: expect.objectContaining({
            users: [expect.objectContaining({ username: 'alice' })],
          }),
        }),
      )
    })
  })
})

describe('WebPagesSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.get).mockResolvedValue({
      pages: [],
      enableGlobalPages: false,
      shutdown: { isOn: false, bodyType: 'html', url: '', body: '', status: 0 },
    })
    vi.mocked(api.post).mockResolvedValue({ id: 12 })
    vi.mocked(api.put).mockResolvedValue({ ok: true })
  })

  it('creates an error page through the dialog', async () => {
    render(<WebPagesSection baseUrl="/servers/1" />)
    await screen.findByRole('heading', { name: '页面' })
    await userEvent.click(screen.getByRole('button', { name: '添加自定义页面' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('响应状态码 *'), '404')
    await userEvent.type(within(dialog).getByLabelText('显示页面 HTML *'), '<h1>Not Found</h1>')
    await userEvent.click(within(dialog).getByRole('button', { name: '保存' }))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/servers/1/settings/pages/items',
        expect.objectContaining({ status: '404', bodyType: 'html', body: '<h1>Not Found</h1>' }),
      )
    })
  })
})
