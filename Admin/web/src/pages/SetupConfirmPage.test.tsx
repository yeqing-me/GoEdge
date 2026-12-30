import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api/client'
import { SetupConfirmPage } from './SetupConfirmPage'

vi.mock('@/api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  ApiError: class ApiError extends Error {},
}))

describe('SetupConfirmPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.get).mockResolvedValue({
      endpoints: ['http://127.0.0.1:8001'],
      nodeId: 'admin-node',
      secret: 'secret',
      canInstall: false,
    })
    vi.mocked(api.post).mockResolvedValue({ ok: true })
  })

  it('submits updated migration configuration', async () => {
    render(
      <MemoryRouter>
        <SetupConfirmPage />
      </MemoryRouter>,
    )
    await screen.findByText('确认 API 节点配置')
    const inputs = screen.getAllByRole('textbox')
    const nodeInput = inputs.find((input) => (input as HTMLInputElement).value === 'admin-node') as HTMLInputElement
    await userEvent.clear(nodeInput)
    await userEvent.type(nodeInput, 'admin-node-2')
    await userEvent.click(screen.getByRole('button', { name: '确认并保存' }))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/setup/confirm',
        expect.objectContaining({
          endpoints: ['http://127.0.0.1:8001'],
          nodeId: 'admin-node-2',
          secret: 'secret',
        }),
      )
    })
  })
})
