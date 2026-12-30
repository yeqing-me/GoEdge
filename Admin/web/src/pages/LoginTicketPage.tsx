import { Banner } from '@cloudflare/kumo/components/banner'
import { Button } from '@cloudflare/kumo/components/button'
import { Loader } from '@cloudflare/kumo/components/loader'
import { CircleAlert as WarningCircleIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import type { Admin } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'

export function LoginTicketPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { setAdmin } = useAuth()
  const ticket = searchParams.get('ticket') || ''
  const rawRedirect = searchParams.get('redirect') || ''
  const redirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/dashboard'
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    if (!ticket) {
      setError('无效的登录票据')
      setLoading(false)
      return
    }
    api
      .post<{ admin: Admin }>('/auth/ticket', { ticket })
      .then((res) => {
        if (cancelled) return
        setAdmin(res.admin)
        navigate(redirect, { replace: true })
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : '登录票据验证失败')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [ticket, redirect, navigate, setAdmin])

  return (
    <div className="flex min-h-screen items-center justify-center bg-kumo-canvas px-4 text-kumo-default">
      <div className="flex w-full max-w-md flex-col gap-4 rounded-xl border border-kumo-line bg-kumo-base p-6">
        <h1 className="text-lg font-semibold">登录票据验证</h1>
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-kumo-subtle">
            <Loader size="sm" aria-label="验证中" />
            正在验证登录票据...
          </div>
        ) : error ? (
          <>
            <Banner variant="error" size="sm" icon={<WarningCircleIcon />} description={error} />
            <div>
              <Button variant="primary" onClick={() => navigate('/login', { replace: true })}>
                前往登录
              </Button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  )
}
