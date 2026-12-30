import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api/client'
import { FastCGISection, WebSocketSection } from './ServerFeatureSections'

vi.mock('@/api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  ApiError: class ApiError extends Error {},
}))

describe('FastCGISection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.get).mockResolvedValue({
      fastcgi: { isPrior: false, isOn: true, fastcgiIds: [1] },
      fastcgiList: [
        {
          id: 1,
          isOn: true,
          address: '127.0.0.1:9000',
          params: [],
          readTimeout: { count: 30, unit: 'second' },
          poolSize: 0,
          pathInfoPattern: '',
        },
      ],
    })
    vi.mocked(api.post).mockResolvedValue({
      fastcgi: {
        id: 2,
        isOn: true,
        address: '127.0.0.1:9001',
        params: [{ name: 'SCRIPT_FILENAME', value: '$documentRoot$requestPath' }],
        readTimeout: { count: 30, unit: 'second' },
        poolSize: 0,
        pathInfoPattern: '',
      },
    })
    vi.mocked(api.put).mockResolvedValue({ id: 2, fastcgi: {} })
  })

  it('creates a FastCGI service and saves the reference', async () => {
    render(<FastCGISection baseUrl="/servers/1" />)
    await screen.findByText('127.0.0.1:9000')
    await userEvent.click(screen.getByRole('button', { name: '添加Fastcgi服务' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Fastcgi地址 *'), '127.0.0.1:9001')
    await userEvent.click(within(dialog).getByRole('button', { name: '保存' }))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/servers/fastcgi-configs',
        expect.objectContaining({ address: '127.0.0.1:9001', isOn: true, readTimeout: 30 }),
      )
    })
    await screen.findByText('127.0.0.1:9001')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await userEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/servers/1/settings/fastcgi', {
        fastcgi: expect.objectContaining({ isOn: true, fastcgiIds: [1, 2] }),
      })
    })
  })
})

describe('WebSocketSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.get).mockResolvedValue({
      websocketRef: { isPrior: false, isOn: true, websocketId: 0 },
      websocketConfig: {
        id: 0,
        isOn: false,
        handshakeTimeout: { count: 30, unit: 'second' },
        allowAllOrigins: false,
        allowedOrigins: ['a.example.com'],
        requestSameOrigin: true,
        requestOrigin: '',
      },
    })
    vi.mocked(api.put).mockResolvedValue({ ok: true })
  })

  it('adds an allowed origin and saves the WebSocket config', async () => {
    render(<WebSocketSection baseUrl="/servers/1" />)
    await screen.findByText('a.example.com')
    await userEvent.click(screen.getByRole('button', { name: '添加来源域' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('域名 *'), 'b.example.com')
    await userEvent.click(within(dialog).getByRole('button', { name: '保存' }))
    await screen.findByText('b.example.com')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await userEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith(
        '/servers/1/settings/websocket',
        expect.objectContaining({
          websocketRef: expect.objectContaining({ isOn: true }),
          websocketConfig: expect.objectContaining({
            allowAllOrigins: false,
            allowedOrigins: ['a.example.com', 'b.example.com'],
          }),
        }),
      )
    })
  })
})
