import { Badge } from '@cloudflare/kumo/components/badge'
import { Banner } from '@cloudflare/kumo/components/banner'
import { Loader } from '@cloudflare/kumo/components/loader'
import { CircleAlert as WarningCircleIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import type { LoginResult, OTPResult, SystemStatus } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function LoginPage() {
  const { admin, loading, setAdmin } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const rawFrom = searchParams.get('from') || ''
  const from = rawFrom.startsWith('/') && !rawFrom.startsWith('//') ? rawFrom : '/dashboard'

  const [status, setStatus] = useState<SystemStatus | null>(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [otpSid, setOtpSid] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .get<SystemStatus>('/system/status')
      .then((result) => {
        if (!cancelled) {
          setStatus(result)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus(null)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (status?.demoMode) {
      setUsername((current) => current || 'admin')
      setPassword((current) => current || '123456')
    }
  }, [status?.demoMode])

  if (!loading && admin) {
    return <Navigate to={from} replace />
  }
  if (status) {
    if (!status.configured) return <Navigate to="/setup" replace />
    if (status.newInstalled) return <Navigate to="/setup/confirm" replace />
    if (status.recoverMode) return <Navigate to="/recover" replace />
    if (status.needInitPassword) return <Navigate to="/initPassword" replace />
  }

  async function handleLogin(event: FormEvent) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const result = await api.post<LoginResult>('/auth/login', {
        username,
        'password': password,
        remember,
      })
      if (result.requireOtp && result.sid) {
        setOtpSid(result.sid)
        setPassword('')
        return
      }
      if (result.admin) {
        setAdmin(result.admin)
        navigate(from, { replace: true })
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '登录失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleOTP(event: FormEvent) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const result = await api.post<OTPResult>('/auth/otp', {
        sid: otpSid,
        otpCode,
        remember,
      })
      setAdmin(result.admin)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '验证失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-kumo-canvas px-4 text-kumo-default">
      <div className="w-full max-w-sm">
        <Card>
          <CardHeader>
            <CardTitle>{status?.systemName || 'GoEdge'}</CardTitle>
            <CardDescription>{otpSid ? '输入 OTP 动态密码' : '登录控制台'}</CardDescription>
          </CardHeader>

          <CardContent>
            {otpSid ? (
              <form onSubmit={handleOTP} className="flex flex-col gap-4">
                <p className="text-sm text-kumo-subtle">为了保护你的账户安全，需要进行OTP二次身份验证。</p>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="otpCode">动态密码</Label>
                  <Input
                    id="otpCode"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    value={otpCode}
                    onChange={(event) => setOtpCode(event.target.value)}
                    placeholder="请输入OTP动态密码"
                  />
                </div>

                {error && (
                  <Banner
                    variant="error"
                    size="sm"
                    icon={<WarningCircleIcon />}
                    description={error}
                  />
                )}

                <Button type="submit" disabled={submitting} className="w-full">
                  {submitting && <Loader size="sm" aria-label="验证中" />}
                  验证
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setOtpSid('')
                    setOtpCode('')
                    setError('')
                  }}
                >
                  返回重新登录
                </Button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="username">用户名</Label>
                  <Input
                    id="username"
                    autoComplete="username"
                    autoFocus
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="请输入用户名"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="password">密码</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="请输入密码"
                  />
                </div>

                {status?.allowRememberLogin && (
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="remember"
                      checked={remember}
                      onCheckedChange={(checked) => setRemember(checked === true)}
                    />
                    <Label htmlFor="remember" className="font-normal">
                      在这个电脑上记住登录（14天）
                    </Label>
                  </div>
                )}

                {error && (
                  <Banner
                    variant="error"
                    size="sm"
                    icon={<WarningCircleIcon />}
                    description={error}
                  />
                )}

                <Button type="submit" disabled={submitting} className="w-full">
                  {submitting && <Loader size="sm" aria-label="登录中" />}
                  登录
                </Button>
              </form>
            )}
          </CardContent>

          {status?.showVersion && status.version && (
            <CardFooter className="justify-center">
              <Badge variant="secondary">v{status.version}</Badge>
            </CardFooter>
          )}
        </Card>
      </div>
    </div>
  )
}
