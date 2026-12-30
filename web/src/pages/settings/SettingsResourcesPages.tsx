import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { TagInput } from '@cloudflare/kumo/components/tag-input'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader,
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

function SettingsShell({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: ReactNode
}) {
  return (
    <div className="flex w-full flex-col gap-6">
      <PageHeader title={title} description={subtitle} />
      {children}
    </div>
  )
}

export function SettingsServerPage() {
  const [httpOn, setHttpOn] = useState(true)
  const [httpListens, setHttpListens] = useState<string[]>([])
  const [httpsOn, setHttpsOn] = useState(false)
  const [httpsListens, setHttpsListens] = useState<string[]>([])
  const [certId, setCertId] = useState('0')
  const [certs, setCerts] = useState<{ id: number; name: string }[]>([])
  const [changed, setChanged] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>('/settings/server')
      const http = parseObject(data.http)
      const https = parseObject(data.https)
      setHttpOn(Boolean(http.isOn))
      setHttpListens(Array.isArray(http.listens) ? (http.listens as string[]) : [])
      setHttpsOn(Boolean(https.isOn))
      setHttpsListens(Array.isArray(https.listens) ? (https.listens as string[]) : [])
      setChanged(Boolean(data.changed))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载服务器设置失败')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    void load()
    api
      .get<PagedResult<{ id: number; name: string }>>('/servers/certs', { page: 1, size: 200, type: 'available' })
      .then((res) => setCerts(res.items))
      .catch(() => {})
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put('/settings/server/http', {
        isOn: httpOn,
        listens: httpListens,
      })
      await api.put('/settings/server/https', {
        isOn: httpsOn,
        listens: httpsListens,
        certId: Number(certId) || 0,
      })
      setNotice('服务器设置已保存，重启管理平台后生效')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SettingsShell title="Web服务" subtitle="通过HTTP和HTTPS访问管理平台">
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {changed && (
        <Text variant="secondary" size="sm">
          服务配置已修改，请在命令行下重启后生效（edge-admin restart）
        </Text>
      )}
      {loading ? (
        <LoadingState />
      ) : (
        <>
          <section className="flex flex-col gap-4 border-t border-kumo-line pt-5">
            <Text variant="heading" size="lg" as="h2">
              通过HTTP访问管理平台
            </Text>
            <div className="flex max-w-xl flex-col gap-4">
              <Switch label="启用HTTP访问" checked={httpOn} onCheckedChange={setHttpOn} />
              {httpOn && (
                <TagInput
                  label="绑定地址"
                  placeholder="0.0.0.0:7788"
                  value={httpListens}
                  onValueChange={setHttpListens}
                />
              )}
              {httpOn && (
                <Text variant="secondary" size="xs">访问当前管理系统的HTTP地址；地址格式为："IP:端口"，比如："127.0.0.1:7777"；如果地址中的IP是0.0.0.0，表示服务器的所有IP都可以访问。</Text>
              )}
            </div>
          </section>
          <section className="flex flex-col gap-4 border-t border-kumo-line pt-5">
            <Text variant="heading" size="lg" as="h2">
              通过HTTPS访问管理平台
            </Text>
            <div className="flex max-w-xl flex-col gap-4">
              <Switch label="启用HTTPS访问" checked={httpsOn} onCheckedChange={setHttpsOn} />
              {httpsOn && (
                <>
                  <TagInput
                    label="绑定地址"
                    placeholder="0.0.0.0:7789"
                    value={httpsListens}
                    onValueChange={setHttpsListens}
                  />
                  <Text variant="secondary" size="xs">访问当前管理系统的HTTPS地址；每行一个地址，地址格式为："IP:端口"，比如："127.0.0.1:7778"；如果地址中的IP是0.0.0.0，表示服务器的所有IP都可以访问。</Text>
                  <Select
                    label="HTTPS 证书"
                    value={certId}
                    onValueChange={(v) => setCertId(String(v ?? '0'))}
                    items={[{ value: '0', label: '不修改证书' }, ...certs.map((cert) => ({ value: String(cert.id), label: cert.name }))]}
                  />
                </>
              )}
            </div>
          </section>
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存
            </Button>
          </div>
        </>
      )}
    </SettingsShell>
  )
}

export function SettingsLoginPage() {
  const [originalUsername, setOriginalUsername] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<{ username: string; fullname: string }>('/settings/login')
      setOriginalUsername(data.username)
      setUsername(data.username)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载登录设置失败')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put('/settings/login', { username, password, password2 })
      setPassword('')
      setPassword2('')
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SettingsShell title="登录设置" subtitle={originalUsername}>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {loading ? (
        <LoadingState />
      ) : (
        <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
                    <div className="flex flex-col gap-1">
            <Input label="登录用户名 *" value={username} onChange={(e) => setUsername(e.target.value)} />
            <Text variant="secondary" size="xs">只能含有英文、数字或下划线。</Text>
          </div>
          <div className="flex flex-col gap-1">
            <Input label="登录密码" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <Text variant="secondary" size="xs">不填表示保留原有密码。</Text>
          </div>
          <div className="flex flex-col gap-1">
            <Input label="确认密码" type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} />
            <Text variant="secondary" size="xs">不填表示保留原有密码。</Text>
          </div>
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存
            </Button>
          </div>
        </div>
      )}
    </SettingsShell>
  )
}

export function SettingsDatabasePage() {
  const [host, setHost] = useState('')
  const [port, setPort] = useState('3306')
  const [database, setDatabase] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [hasPassword, setHasPassword] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const navigate = useNavigate()

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>('/settings/database')
      setHost(String(data.host ?? ''))
      setPort(String(data.port ?? '3306'))
      setDatabase(String(data.database ?? ''))
      setUsername(String(data.username ?? ''))
      setHasPassword(Boolean(data.hasPassword))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载数据库配置失败')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put('/settings/database', { host, port: Number(port) || 3306, database, username, password })
      setPassword('')
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SettingsShell title="数据库配置" subtitle="主控数据库连接">
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {loading ? (
        <LoadingState />
      ) : (
        <>
          <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
            <Text variant="secondary" size="xs">这里只能修改配置模板文件里的配置信息，并不能直接修改数据库自身的用户名、密码等信息。</Text>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="主机地址" value={host} onChange={(e) => setHost(e.target.value)} />
              <Input label="端口" type="number" value={port} onChange={(e) => setPort(e.target.value)} />
            </div>
            <Input label="数据库名" value={database} onChange={(e) => setDatabase(e.target.value)} />
            <div className="flex flex-col gap-1">
              <Input label="用户名" value={username} onChange={(e) => setUsername(e.target.value)} />
              <Text variant="secondary" size="xs">用来连接数据库的用户名。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input
                label={hasPassword ? '密码（留空保持不变）' : '密码'}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Text variant="secondary" size="xs">用来连接数据库的密码。</Text>
            </div>
            <div>
              <Button variant="primary" loading={saving} onClick={save}>
                保存数据库配置
              </Button>
            </div>
          </div>
          <div className="flex gap-2 border-t border-kumo-line pt-5">
            <Button variant="secondary" size="sm" onClick={() => navigate('/settings/database/clean')}>
              清理数据表
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate('/settings/database/clean-setting')}>
              自动清理策略
            </Button>
          </div>
        </>
      )}
    </SettingsShell>
  )
}

interface DBSettingsTable {
  name: string
  rows: number
  size: string
  sizeBytes?: number
  canClean: boolean
  canDelete: boolean
  comment: string
}

function parseDBSize(text: string): number {
  const match = text.trim().match(/^([\d.]+)\s*(B|KB|MB|GB|TB)?$/i)
  if (!match) return 0
  const value = Number(match[1]) || 0
  const units: Record<string, number> = { b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4 }
  return value * (units[(match[2] || 'b').toLowerCase()] || 1)
}

export function SettingsDatabaseCleanPage() {
  const [items, setItems] = useState<DBSettingsTable[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [target, setTarget] = useState<{ name: string; action: 'clean' | 'delete' } | null>(null)
  const [sortField, setSortField] = useState<'name' | 'size'>('name')
  const [sortDesc, setSortDesc] = useState(false)
  const [tableKeyword, setTableKeyword] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<{ items: DBSettingsTable[] }>('/settings/database/tables')
      setItems(res.items ?? [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载数据表失败')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function run() {
    if (!target) return
    setSaving(true)
    setError('')
    try {
      if (target.action === 'clean') {
        await api.post(`/settings/database/tables/${encodeURIComponent(target.name)}/clean`)
      } else {
        await api.delete(`/settings/database/tables/${encodeURIComponent(target.name)}`)
      }
      setTarget(null)
      setNotice(target.action === 'clean' ? '数据表已清空' : '数据表已删除')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SettingsShell title="数据库清理" subtitle="管理平台数据库数据表">
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <Input
        placeholder="筛选表名..."
        aria-label="筛选表名"
        value={tableKeyword}
        onChange={(e) => setTableKeyword(e.target.value)}
        className="w-56"
      />
      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="暂无可清理数据表" />
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>
                <button
                  type="button"
                  onClick={() => {
                    if (sortField === 'name') setSortDesc(!sortDesc)
                    else {
                      setSortField('name')
                      setSortDesc(false)
                    }
                  }}
                >
                  表名 {sortField === 'name' ? (sortDesc ? '↓' : '↑') : ''}
                </button>
              </Table.Head>
              <Table.Head>
                <button
                  type="button"
                  onClick={() => {
                    if (sortField === 'size') setSortDesc(!sortDesc)
                    else {
                      setSortField('size')
                      setSortDesc(true)
                    }
                  }}
                >
                  占用空间 {sortField === 'size' ? (sortDesc ? '↓' : '↑') : ''}
                </button>
              </Table.Head>
              <Table.Head>用途</Table.Head>
              <Table.Head className="w-32">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {items
              .filter((table) => !tableKeyword.trim() || table.name.toLowerCase().includes(tableKeyword.trim().toLowerCase()))
              .sort((a, b) => {
                const result =
                  sortField === 'name'
                    ? a.name.localeCompare(b.name)
                    : (a.sizeBytes ?? parseDBSize(a.size)) - (b.sizeBytes ?? parseDBSize(b.size))
                return sortDesc ? -result : result
              })
              .map((table) => (
              <Table.Row key={table.name}>
                <Table.Cell>{table.name}</Table.Cell>
                <Table.Cell>
                  {table.size}
                  {table.rows > 0 ? ` (${table.rows} 行)` : ''}
                </Table.Cell>
                <Table.Cell>{table.comment || '-'}</Table.Cell>
                <Table.Cell>
                  <div className="flex gap-2">
                    {table.canClean && (
                      <Button variant="secondary" size="sm" onClick={() => setTarget({ name: table.name, action: 'clean' })}>
                        清空
                      </Button>
                    )}
                    {table.canDelete && (
                      <Button variant="ghost" size="sm" onClick={() => setTarget({ name: table.name, action: 'delete' })}>
                        删除
                      </Button>
                    )}
                  </div>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => !open && setTarget(null)}
        title={target?.action === 'clean' ? '清空数据表' : '删除数据表'}
        description={
          target?.action === 'clean'
            ? `确定要清空数据表「${target?.name}」吗？`
            : `确定要删除数据表「${target?.name}」吗？`
        }
        confirmText={target?.action === 'clean' ? '清空' : '删除'}
        loading={saving}
        onConfirm={run}
      />
    </SettingsShell>
  )
}

export function SettingsDatabaseCleanSettingPage() {
  const [config, setConfig] = useState<JsonObject>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setConfig(parseObject(await api.get<JsonObject>('/settings/database/clean-setting')))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载清理策略失败')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put('/settings/database/clean-setting', config)
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SettingsShell title="自动清理策略" subtitle="数据库统计与日志保存天数">
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {loading ? (
        <LoadingState />
      ) : (
        <div className="max-w-xl border-t border-kumo-line pt-5">
          <ConfigForm
            value={config}
            onChange={setConfig}
            fields={[
              { path: 'serverAccessLog.clean.days', label: '网站访问日志保存天数', type: 'number', description: '天数包括当天。如果填0表示不自动清理。此设置也会同时作用于日志数据库。' },
              { path: 'httpCacheTask.clean.days', label: '缓存任务保存天数', type: 'number', description: '天数包括当天。如果填0表示不自动清理。' },
              { path: 'nodeTrafficDailyStat.clean.days', label: '节点按天流量统计保存天数', type: 'number', description: '天数包括当天。如果填0表示不自动清理。' },
              { path: 'serverBandwidthStat.clean.days', label: '网站带宽统计保存天数', type: 'number', description: '天数包括当天。如果填0表示不自动清理。' },
              { path: 'serverDailyStat.clean.days', label: '网站流量统计保存天数', type: 'number', description: '天数包括当天。如果填0表示不自动清理。' },
              { path: 'userBandwidthStat.clean.days', label: '用户带宽统计保存天数', type: 'number', description: '天数包括当天。如果填0表示不自动清理。' },
              { path: 'userPlanBandwidthStat.clean.days', label: '用户套餐带宽统计保存天数', type: 'number', description: '天数包括当天。如果填0表示不自动清理。' },
              { path: 'nodeClusterTrafficDailyStat.clean.days', label: '集群按天流量统计保存天数', type: 'number', description: '天数包括当天。如果填0表示不自动清理。' },
              { path: 'nodeTrafficHourlyStat.clean.days', label: '节点按小时流量统计保存天数', type: 'number', description: '天数包括当天。如果填0表示不自动清理。' },
              { path: 'serverDomainHourlyStat.clean.days', label: '网站域名小时统计保存天数', type: 'number', description: '天数包括当天。如果填0表示不自动清理。' },
              { path: 'trafficDailyStat.clean.days', label: '系统按天流量统计保存天数', type: 'number', description: '天数包括当天。如果填0表示不自动清理。' },
              { path: 'trafficHourlyStat.clean.days', label: '系统按小时流量统计保存天数', type: 'number', description: '天数包括当天。如果填0表示不自动清理。' },
            ]}
            jsonRows={14}
          />
        </div>
      )}
      <div>
        <Button variant="primary" loading={saving} onClick={save}>
          保存
        </Button>
      </div>
    </SettingsShell>
  )
}


