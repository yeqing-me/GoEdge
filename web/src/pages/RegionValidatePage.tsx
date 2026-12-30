import { Banner } from '@cloudflare/kumo/components/banner'
import { Button } from '@cloudflare/kumo/components/button'
import { Loader } from '@cloudflare/kumo/components/loader'
import { CircleAlert as WarningCircleIcon } from 'lucide-react'
import { useState } from 'react'
import { ApiError, api } from '@/api/client'
import { useAuth } from '@/auth/AuthContext'

export function RegionValidatePage() {
  const { logout } = useAuth()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function confirm() {
    setSubmitting(true)
    setError('')
    try {
      await api.post('/auth/validate')
      window.location.reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '验证失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-kumo-canvas px-4 text-kumo-default">
      <div className="flex w-full max-w-md flex-col gap-4 rounded-xl border border-kumo-line bg-kumo-base p-6">
        <h1 className="text-lg font-semibold">确认登录区域变化</h1>
        {error && <Banner variant="error" size="sm" icon={<WarningCircleIcon />} description={error} />}
        <p className="text-sm text-kumo-subtle">
          检测到你当前登录所在的地理区域与登录时不同。如果这是你本人的操作，可以确认继续使用当前登录状态。
        </p>
        <div className="flex gap-2">
          <Button variant="primary" disabled={submitting} onClick={() => void confirm()}>
            {submitting && <Loader size="sm" aria-label="验证中" />}
            确认继续
          </Button>
          <Button variant="ghost" onClick={() => void logout()}>
            退出登录
          </Button>
        </div>
      </div>
    </div>
  )
}
