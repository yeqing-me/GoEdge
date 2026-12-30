import { render } from '@testing-library/react'
import { StrictMode } from 'react'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import { ErrorBanner, InfoBanner, SuccessBanner } from './index'

describe('banner toasts', () => {
  it('shows a single success toast under strict mode', () => {
    const notify = vi.spyOn(toast, 'success')
    render(
      <StrictMode>
        <SuccessBanner message="已清空全部同步任务" />
      </StrictMode>,
    )
    expect(notify).toHaveBeenCalledTimes(1)
    notify.mockRestore()
  })

  it('shows a single error and info toast under strict mode', () => {
    const error = vi.spyOn(toast, 'error')
    const info = vi.spyOn(toast, 'info')
    render(
      <StrictMode>
        <ErrorBanner message="操作失败" />
        <InfoBanner message="提示信息" />
      </StrictMode>,
    )
    expect(error).toHaveBeenCalledTimes(1)
    expect(info).toHaveBeenCalledTimes(1)
    error.mockRestore()
    info.mockRestore()
  })
})
