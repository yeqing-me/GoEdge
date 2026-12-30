import { Banner } from '@cloudflare/kumo/components/banner'
import { Button } from '@cloudflare/kumo/components/button'
import { CircleAlert as WarningCircleIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input as UiInput } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function InitPasswordPage() {
  const navigate = useNavigate()
  const [needInit, setNeedInit] = useState<boolean | null>(null)
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .get<{ needInitPassword: boolean }>('/initPassword')
      .then((res) => {
        if (!cancelled) setNeedInit(Boolean(res.needInitPassword))
      })
      .catch((err) => {
        if (!cancelled) {
          setNeedInit(false)
          setError(err instanceof ApiError ? err.message : '加载初始化状态失败')
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (needInit === false) {
    return <Navigate to="/login" replace />
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await api.post('/initPassword', { username, password })
      navigate('/login', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-kumo-canvas px-4 text-kumo-default">
      <div className="w-full max-w-sm">
        <Card>
          <CardHeader>
            <CardTitle>初始化系统</CardTitle>
            <CardDescription>由于你是第一次登录，所以需要设置管理员用户名和密码。</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="init-username">用户名</Label>
                <UiInput
                  id="init-username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="请输入用户名"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="init-password">密码</Label>
                <UiInput
                  id="init-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="请输入密码"
                />
              </div>
              {error && (
                <Banner variant="error" size="sm" icon={<WarningCircleIcon />} description={error} />
              )}
              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? '保存中...' : '保存用户名密码'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
