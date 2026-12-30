import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api/client'
import { ProfilePage } from './ProfilePage'

vi.mock('@/api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  ApiError: class ApiError extends Error {},
}))

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.get).mockResolvedValue({ id: 1, username: 'cdn', fullname: '管理员' })
    vi.mocked(api.put).mockResolvedValue({ ok: true })
  })

  it('loads and saves the current profile', async () => {
    render(<ProfilePage />)
    expect(await screen.findByRole('heading', { name: '个人资料' })).toBeTruthy()
    expect(screen.getByDisplayValue('cdn')).toBeTruthy()
    expect(screen.getByDisplayValue('管理员')).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: '保存个人资料' }))
    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/settings/profile', {
        fullname: '管理员',
        username: 'cdn',
        password: '',
      })
    })
  })
})
