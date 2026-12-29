import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { ClipboardText } from '@cloudflare/kumo/components/clipboard-text'
import { Input } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Text } from '@cloudflare/kumo/components/text'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ErrorBanner, LoadingState, SuccessBanner } from '@/components/common'

interface SetupStatus {
  configured: boolean
  canInstallMySQL: boolean
  installScript: string
}

export function SetupPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState<SetupStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [detecting, setDetecting] = useState(false)
  const [validating, setValidating] = useState(false)
  const [host, setHost] = useState('127.0.0.1')
  const [port, setPort] = useState('3306')
  const [database, setDatabase] = useState('edges')
  const [username, setUsername] = useState('root')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    api
      .get<SetupStatus>('/setup/status')
      .then((res) => {
        setStatus(res)
        if (res.configured) {
          navigate('/login', { replace: true })
        }
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载安装状态失败'))
      .finally(() => setLoading(false))
  }, [navigate])

  async function detectDB() {
    setDetecting(true)
    setError('')
    setNotice('')
    try {
      const res = await api.post<{ host: string; port: string; username: string; password: string }>(
        '/setup/detect-db',
      )
      if (res.host) {
        setHost(res.host)
        setPort(res.port || '3306')
        if (res.username) setUsername(res.username)
        if (res.password) setPassword(res.password)
        setNotice(`已探测到本地 MySQL (${res.host}:${res.port || '3306'})`)
      } else {
        setNotice('未探测到本地运行中的 MySQL，可手动填写或使用下方脚本安装')
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '探测本地数据库失败')
    } finally {
      setDetecting(false)
    }
  }

  async function validateDB() {
    setValidating(true)
    setError('')
    setNotice('')
    try {
      const res = await api.post<{ ok: boolean; needCreateDatabase: boolean }>('/setup/validate-db', {
        host,
        port,
        database,
        username,
        password,
      })
      setNotice(
        res.needCreateDatabase
          ? '数据库连接成功（安装时将自动创建数据库）'
          : '数据库连接测试通过',
      )
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '数据库连接测试失败')
    } finally {
      setValidating(false)
    }
  }

  if (loading) return <LoadingState />

  return (
    <div className="flex min-h-screen items-center justify-center bg-kumo-canvas px-4 py-10 text-kumo-default">
      <div className="flex w-full max-w-2xl flex-col gap-6">
        <div className="flex items-center justify-between">
          <Text variant="heading" size="lg" as="h1">
            GoEdge 安装向导
          </Text>
          <Badge variant="secondary">数据库配置</Badge>
        </div>

        {error && <ErrorBanner message={error} />}
        {notice && <SuccessBanner message={notice} />}

        <LayerCard className="p-6">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <Text variant="heading" as="h2">
                MySQL 数据库连接
              </Text>
              <Button variant="secondary" size="sm" loading={detecting} onClick={detectDB}>
                自动探测本地 MySQL
              </Button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="主机地址" value={host} onChange={(e) => setHost(e.target.value)} />
              <Input label="端口" value={port} onChange={(e) => setPort(e.target.value)} />
            </div>
            <Input label="数据库名" value={database} onChange={(e) => setDatabase(e.target.value)} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="用户名" value={username} onChange={(e) => setUsername(e.target.value)} />
              <Input
                label="密码"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button variant="primary" loading={validating} onClick={validateDB}>
                测试数据库连接
              </Button>
              <Button variant="ghost" onClick={() => navigate('/login')}>
                返回登录
              </Button>
            </div>
          </div>
        </LayerCard>

        {status?.installScript && (
          <LayerCard className="p-6">
            <div className="flex flex-col gap-3">
              <Text variant="heading" as="h3">
                快速安装本地 MySQL LTS
              </Text>
              <Text variant="secondary" size="sm">
                如果本机尚未安装 MySQL，可在服务器终端执行以下命令一键安装：
              </Text>
              <ClipboardText text={status.installScript} />
            </div>
          </LayerCard>
        )}
      </div>
    </div>
  )
}
