import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { ClipboardText } from '@cloudflare/kumo/components/clipboard-text'
import { Input } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Text } from '@cloudflare/kumo/components/text'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ErrorBanner, LoadingState, SuccessBanner } from '@/components/common'

interface SetupStatus {
  configured: boolean
  canInstallMySQL: boolean
  installScript: string
}

type Step = 'intro' | 'api' | 'db' | 'admin' | 'finish'

interface APINodeInfo {
  mode: string
  newPort?: string
  newHost?: string
  oldProtocol?: string
  oldHost?: string
  oldPort?: string
  oldNodeId?: string
  oldNodeSecret?: string
}

interface DBInfo {
  host?: string
  port?: string
  database?: string
  username?: string
  password?: string
  passwordMask?: string
  accessLogKeepDays?: number
}

interface AdminInfo {
  username: string
  password: string
  passwordMask: string
}

const STEPS: { value: Step; label: string }[] = [
  { value: 'intro', label: '1. 介绍' },
  { value: 'api', label: '2. 设置主控' },
  { value: 'db', label: '3. 设置 MySQL 数据库' },
  { value: 'admin', label: '4. 设置管理员账号' },
  { value: 'finish', label: '5. 完成安装' },
]

export function SetupPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState<SetupStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [step, setStep] = useState<Step>('intro')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // API node
  const [apiMode, setApiMode] = useState('new')
  const [newHost, setNewHost] = useState(() => {
    const host = window.location.hostname
    return host && host !== 'localhost' && host !== '127.0.0.1' ? host : ''
  })
  const [newPort, setNewPort] = useState('8001')
  const [oldProtocol, setOldProtocol] = useState('http')
  const [oldHost, setOldHost] = useState('')
  const [oldPort, setOldPort] = useState('8001')
  const [oldNodeId, setOldNodeId] = useState('')
  const [oldNodeSecret, setOldNodeSecret] = useState('')
  const [apiNodeInfo, setApiNodeInfo] = useState<APINodeInfo | null>(null)

  // Database
  const [detecting, setDetecting] = useState(false)
  const [host, setHost] = useState('127.0.0.1')
  const [port, setPort] = useState('3306')
  const [database, setDatabase] = useState('edges')
  const [username, setUsername] = useState('root')
  const [password, setPassword] = useState('')
  const [accessLogKeepDays, setAccessLogKeepDays] = useState('7')
  const [isLocalDB, setIsLocalDB] = useState(true)
  const [dbInfo, setDbInfo] = useState<DBInfo>({})

  // Admin
  const [adminUsername, setAdminUsername] = useState('admin')
  const [adminPassword, setAdminPassword] = useState('')
  const [adminPassword2, setAdminPassword2] = useState('')
  const [adminInfo, setAdminInfo] = useState<AdminInfo | null>(null)

  // Install
  const [installing, setInstalling] = useState(false)
  const [installStatusText, setInstallStatusText] = useState('')
  const [installLogs, setInstallLogs] = useState<string[]>([])
  const [installed, setInstalled] = useState(false)

  // MySQL auto install
  const [mysqlRunning, setMysqlRunning] = useState(false)
  const [mysqlLogs, setMysqlLogs] = useState<string[]>([])
  const [mysqlStatus, setMysqlStatus] = useState<{ isRunning?: boolean; isOk?: boolean; error?: string; user?: string; password?: string; dir?: string } | null>(null)
  const mysqlTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (mysqlTimer.current !== null) {
        window.clearInterval(mysqlTimer.current)
      }
    }
  }, [])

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

  async function checkDBIP(value: string) {
    if (!value.trim()) {
      setIsLocalDB(true)
      return
    }
    try {
      const res = await api.post<{ isLocal: boolean }>('/setup/check-local-ip', { host: value.trim() })
      setIsLocalDB(res.isLocal)
    } catch {}
  }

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

  async function submitAPI() {
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const res = await api.post<{ apiNode: APINodeInfo }>('/setup/validate-api', {
        mode: apiMode,
        newPort,
        newHost,
        oldProtocol,
        oldHost,
        oldPort,
        oldNodeId,
        oldNodeSecret,
      })
      setApiNodeInfo(res.apiNode)
      if (apiMode === 'new') {
        setStep('db')
        void detectDB()
      } else {
        setDbInfo({ accessLogKeepDays: 0 })
        setStep('admin')
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '校验主控失败')
    } finally {
      setSubmitting(false)
    }
  }

  async function submitDB() {
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const res = await api.post<{ db: DBInfo }>('/setup/validate-db-config', {
        host,
        port,
        database,
        username,
        password,
        accessLogKeepDays: Number(accessLogKeepDays) || 0,
      })
      setDbInfo(res.db)
      setStep('admin')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '校验数据库失败')
    } finally {
      setSubmitting(false)
    }
  }

  async function submitAdmin() {
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const res = await api.post<{ admin: AdminInfo }>('/setup/validate-admin', {
        adminUsername,
        adminPassword,
        adminPassword2,
      })
      setAdminInfo(res.admin)
      setStep('finish')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '校验管理员失败')
    } finally {
      setSubmitting(false)
    }
  }


  async function startMySQLInstall() {
    setMysqlRunning(true)
    setMysqlLogs([])
    setMysqlStatus(null)
    setError('')
    setNotice('')
    try {
      await api.post('/setup/mysql/install')
    } catch (err) {
      setMysqlRunning(false)
      setError(err instanceof ApiError ? err.message : '启动 MySQL 自动安装失败')
      return
    }
    if (mysqlTimer.current !== null) {
      window.clearInterval(mysqlTimer.current)
    }
    mysqlTimer.current = window.setInterval(() => {
      Promise.all([
        api.get<{ logs?: string[] }>('/setup/mysql/install-logs'),
        api.get<{ isRunning?: boolean; isOk?: boolean; error?: string; user?: string; password?: string; dir?: string }>('/setup/mysql/install-status'),
      ])
        .then(([logRes, statusRes]) => {
          if (logRes.logs && logRes.logs.length > 0) {
            setMysqlLogs((prev) => [...prev, ...(logRes.logs ?? [])])
          }
          setMysqlStatus(statusRes)
          if (!statusRes.isRunning) {
            if (mysqlTimer.current !== null) {
              window.clearInterval(mysqlTimer.current)
              mysqlTimer.current = null
            }
            setMysqlRunning(false)
            if (statusRes.isOk) {
              setNotice('MySQL 自动安装完成')
              if (statusRes.user) setUsername(statusRes.user)
              if (statusRes.password) setPassword(statusRes.password)
              void detectDB()
            } else {
              setError(statusRes.error || 'MySQL 自动安装失败')
            }
          }
        })
        .catch(() => {})
    }, 1000)
  }

  async function startInstall() {
    if (!apiNodeInfo || !adminInfo) return
    setInstalling(true)
    setError('')
    setNotice('')
    setInstallLogs([])
    const timer = window.setInterval(() => {
      api
        .get<{ statusText: string; logs?: string[] }>('/setup/install-status')
        .then((res) => {
          setInstallStatusText(res.statusText || '')
          setInstallLogs(res.logs ?? [])
        })
        .catch(() => {})
    }, 1000)
    try {
      await api.post('/setup/install', {
        apiNode: apiNodeInfo,
        db: dbInfo,
        admin: adminInfo,
      })
      setInstalled(true)
      setNotice('安装完成，请使用刚刚创建的管理员账号登录')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '安装失败')
    } finally {
      window.clearInterval(timer)
      setInstalling(false)
      setInstallStatusText('')
    }
  }

  if (loading) return <LoadingState />

  return (
    <div className="flex min-h-screen items-center justify-center bg-kumo-canvas px-4 py-10 text-kumo-default">
      <div className="flex w-full max-w-3xl flex-col gap-6">
        <div className="flex items-center justify-between">
          <Text variant="heading" size="lg" as="h1">
            GoEdge 安装向导
          </Text>
          <Badge variant="secondary">{STEPS.find((item) => item.value === step)?.label}</Badge>
        </div>

        <div className="flex flex-wrap gap-2">
          {STEPS.map((item) => {
            const activeIndex = STEPS.findIndex((s) => s.value === step)
            const itemIndex = STEPS.findIndex((s) => s.value === item.value)
            return (
              <Badge key={item.value} variant={item.value === step ? 'info' : itemIndex < activeIndex ? 'success' : 'secondary'}>
                {item.label}
              </Badge>
            )
          })}
        </div>

        {error && <ErrorBanner message={error} />}
        {notice && <SuccessBanner message={notice} />}

        {step === 'intro' && (
          <LayerCard className="p-6">
            <div className="flex flex-col gap-4">
              <Text size="sm">感谢你选择使用 GoEdge CDN 系统，下面让我们一起开始配置系统。</Text>
              <Text variant="secondary" size="sm">
                安装前请准备可用的 MySQL 数据库（支持 MySQL 5.7.8/8.0/8.1/TiDB 3.0 及以上版本）。
              </Text>
              <Text variant="secondary" size="sm">
                免责声明：GoEdge软件开发者并不对您的软件使用方法、服务对象、服务内容负道德或法律上的约束责任，在使用本软件时产生的一切法律风险自负。
              </Text>
              <Text variant="secondary" size="sm">
                用户协议：请在遵守中华人民共和国政策、法律、法规的前提下使用本软件；自愿承担因不当使用本软件产生的一切法律后果；承认GoEdge开发者拥有本软件的所有著作权；点击"开始"安装表示你同意此用户协议。
              </Text>
              <div>
                <Button variant="primary" onClick={() => setStep('api')}>
                  开始安装
                </Button>
              </div>
            </div>
          </LayerCard>
        )}

        {step === 'api' && (
          <LayerCard className="p-6">
            <div className="flex flex-col gap-4">
              <Text variant="heading" as="h2">
                设置主控
              </Text>
              <Text variant="secondary" size="xs">
                API节点是管理系统和数据库之间通讯的桥梁，新安装时可以先使用自动启动的API节点，等系统变得庞大时再扩展新的API节点。
              </Text>
              <Select
                label="主控类型"
                value={apiMode}
                onValueChange={(v) => setApiMode(String(v ?? 'new'))}
                items={[
                  { value: 'new', label: '自动启动新主控' },
                  { value: 'old', label: '使用已安装节点' },
                ]}
              />
              {apiMode === 'new' ? (
                <>
                  <div className="flex flex-col gap-1">
                    <Input label="节点端口 *" value={newPort} onChange={(e) => setNewPort(e.target.value)} />
                    <Text variant="secondary" size="xs">
                      选一个在1024-65535之间并且没有正在使用的端口作为要启动的节点端口。如果你的服务器上有防火墙或者其他安全策略，请记得设置这个端口为通过。如果你是一名Linux新手，请不要轻易修改此端口。
                    </Text>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Input
                      label="节点主机地址 *"
                      placeholder="例如：1.2.3.4"
                      value={newHost}
                      onChange={(e) => setNewHost(e.target.value)}
                    />
                    <Text variant="secondary" size="xs">
                      API节点IP地址或者域名。其他节点访问此API节点的主机地址，可以是IP或者域名，第一次安装时通常是当前服务器的公网IP地址。后期可以修改这个地址。
                    </Text>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-col gap-1">
                    <Select
                      label="节点协议 *"
                      value={oldProtocol}
                      onValueChange={(v) => setOldProtocol(String(v ?? 'http'))}
                      items={[
                        { value: 'http', label: 'HTTP' },
                        { value: 'https', label: 'HTTPS' },
                      ]}
                    />
                    <Text variant="secondary" size="xs">API节点使用的协议。</Text>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Input label="主机地址 *" value={oldHost} onChange={(e) => setOldHost(e.target.value)} />
                    <Text variant="secondary" size="xs">API节点所在主机地址。</Text>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Input label="服务端口 *" value={oldPort} onChange={(e) => setOldPort(e.target.value)} />
                    <Text variant="secondary" size="xs">API节点启动的端口。</Text>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Input label="节点 nodeId *" value={oldNodeId} onChange={(e) => setOldNodeId(e.target.value)} />
                    <Text variant="secondary" size="xs">在节点的配置文件中configs/api.yaml中获取，不需要带双引号。</Text>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Input label="节点 secret *" value={oldNodeSecret} onChange={(e) => setOldNodeSecret(e.target.value)} />
                    <Text variant="secondary" size="xs">在节点的配置文件中configs/api.yaml中获取，不需要带双引号。</Text>
                  </div>
                </>
              )}
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setStep('intro')}>
                  上一步
                </Button>
                <Button variant="primary" loading={submitting} onClick={() => void submitAPI()}>
                  下一步
                </Button>
              </div>
            </div>
          </LayerCard>
        )}

        {step === 'db' && (
          <LayerCard className="p-6">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <Text variant="heading" as="h2">
                  MySQL 数据库连接
                </Text>
                <Button variant="secondary" size="sm" loading={detecting} onClick={() => void detectDB()}>
                  自动探测本地 MySQL
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <Input
                    label="主机地址 *"
                    value={host}
                    onChange={(e) => setHost(e.target.value)}
                    onBlur={() => void checkDBIP(host)}
                  />
                  {!isLocalDB && (
                    <Text variant="secondary" size="xs">
                      当前地址不是局域网 IP，可能会严重影响系统运行性能，请优先选择局域网 IP。
                    </Text>
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  <Input label="端口 *" value={port} onChange={(e) => setPort(e.target.value)} />
                  <Text variant="secondary" size="xs">MySQL默认端口为3306。</Text>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <Input label="数据库名 *" value={database} onChange={(e) => setDatabase(e.target.value)} />
                <Text variant="secondary" size="xs">请事先创建好此数据库，如果不存在，则会尝试自动创建。手动创建数据库语句 CREATE DATABASE `数据库名称` CHARSET utf8mb4;。</Text>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <Input label="用户名 *" value={username} onChange={(e) => setUsername(e.target.value)} />
                  <Text variant="secondary" size="xs">此用户需要可以在数据库中有操作数据和创建数据表的权限。</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Input
                    label="密码"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <Text variant="secondary" size="xs">连接数据库所需密码，没有密码的话就不需要填写。</Text>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <Input
                  label="访问日志保留天数"
                  type="number"
                  value={accessLogKeepDays}
                  onChange={(e) => setAccessLogKeepDays(e.target.value)}
                />
                <Text variant="secondary" size="xs">网站等服务记录的访问日志保留天数，防止无限制地占用数据库空间，如果你的数据库空间比较小，请适当调小此值。</Text>
              </div>
              {status?.canInstallMySQL && (
                <div className="flex flex-col gap-3 rounded-lg border border-kumo-line p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Text size="sm">本机自动安装 MySQL LTS（Linux amd64 / root）</Text>
                    <Button variant="secondary" size="sm" loading={mysqlRunning} onClick={() => void startMySQLInstall()}>
                      {mysqlRunning ? '安装中...' : '自动安装本地 MySQL'}
                    </Button>
                  </div>
                  <Text variant="secondary" size="xs">
                    如果你想在当前管理系统所在服务器上安装MySQL，可以点击下面的按钮自动开始尝试安装，如果安装不成功，请自行安装（建议仅在小流量应用场景或测试期间使用此功能）。
                  </Text>
                  {mysqlStatus && !mysqlRunning && (
                    <Text variant={mysqlStatus.isOk ? 'success' : 'secondary'} size="sm">
                      {mysqlStatus.isOk
                        ? `安装完成：${mysqlStatus.dir || '/usr/local/mysql'}（用户 ${mysqlStatus.user || 'root'}）`
                        : mysqlStatus.error || '安装失败'}
                    </Text>
                  )}
                  {(mysqlRunning || mysqlLogs.length > 0) && (
                    <div className="max-h-56 overflow-y-auto rounded border border-kumo-line bg-kumo-recessed p-2 font-mono text-xs">
                      {mysqlLogs.length === 0 ? (
                        <Text variant="secondary" size="xs">
                          正在安装，等待日志输出...
                        </Text>
                      ) : (
                        mysqlLogs.map((line, index) => <div key={index}>{line}</div>)
                      )}
                    </div>
                  )}
                </div>
              )}
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setStep('api')}>
                  上一步
                </Button>
                <Button variant="primary" loading={submitting} onClick={() => void submitDB()}>
                  下一步
                </Button>
              </div>
            </div>
          </LayerCard>
        )}

        {step === 'admin' && (
          <LayerCard className="p-6">
            <div className="flex flex-col gap-4">
              <Text variant="heading" as="h2">
                设置管理员账号
              </Text>
              <div className="flex flex-col gap-1">
                <Input label="登录用户名 *" value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} />
                <Text variant="secondary" size="xs">只能是英文、数字和下划线的组合。</Text>
              </div>
              <div className="flex flex-col gap-1">
                <Input
                  label="登录密码 *"
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                />
                <Text variant="secondary" size="xs">只能是英文、数字和下划线的组合。</Text>
              </div>
              <div className="flex flex-col gap-1">
                <Input
                  label="确认密码 *"
                  type="password"
                  value={adminPassword2}
                  onChange={(e) => setAdminPassword2(e.target.value)}
                />
                <Text variant="secondary" size="xs">再次输入密码以便于确认。</Text>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setStep(apiMode === 'new' ? 'db' : 'api')}>
                  上一步
                </Button>
                <Button variant="primary" loading={submitting} onClick={() => void submitAdmin()}>
                  下一步
                </Button>
              </div>
            </div>
          </LayerCard>
        )}

        {step === 'finish' && (
          <LayerCard className="p-6">
            <div className="flex flex-col gap-4">
              <Text variant="heading" as="h2">
                确认安装信息
              </Text>
              <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                <Text size="sm">主控: {apiNodeInfo?.mode === 'old' ? `${apiNodeInfo.oldProtocol}://${apiNodeInfo.oldHost}:${apiNodeInfo.oldPort}` : `${apiNodeInfo?.newHost}:${apiNodeInfo?.newPort}`}</Text>
                {apiNodeInfo?.mode === 'new' && (
                  <Text size="sm">
                    MySQL: {dbInfo.host}:{dbInfo.port}/{dbInfo.database}
                  </Text>
                )}
                <Text size="sm">管理员: {adminInfo?.username}</Text>
              </div>
              {installStatusText && (
                <Text variant="secondary" size="sm">
                  {installStatusText}
                </Text>
              )}
              {installLogs.length > 0 && (
                <div className="max-h-56 overflow-y-auto rounded border border-kumo-line bg-kumo-recessed p-2 font-mono text-xs">
                  {installLogs.map((line, index) => (
                    <div key={`${index}-${line}`}>{line}</div>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" disabled={installing} onClick={() => setStep('admin')}>
                  上一步
                </Button>
                {!installed ? (
                  <Button variant="primary" loading={installing} onClick={() => void startInstall()}>
                    确认并开始安装
                  </Button>
                ) : (
                  <Button variant="primary" onClick={() => navigate('/login', { replace: true })}>
                    前往登录
                  </Button>
                )}
              </div>
            </div>
          </LayerCard>
        )}

        {status?.installScript && step === 'db' && (
          <LayerCard className="p-6">
            <div className="flex flex-col gap-3">
              <Text variant="heading" as="h3">
                快速安装本地 MySQL LTS
              </Text>
              <Text variant="secondary" size="sm">
                可以在你要安装MySQL的服务器上运行以下命令（目前仅支持Linux系统，安装后的MySQL版本是最新的LTS版本）：
              </Text>
              <ClipboardText text={status.installScript} />
            </div>
          </LayerCard>
        )}
      </div>
    </div>
  )
}
