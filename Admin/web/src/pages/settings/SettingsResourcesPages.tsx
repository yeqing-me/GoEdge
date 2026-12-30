import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@cloudflare/kumo/components/table'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import { DetailPageFrame, DetailSidebar, type SideNavGroup } from '@/components/DetailSidebar'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  LoadingState,
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

function SettingsShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const groups: SideNavGroup[] = [
    {
      title: '系统设置',
      items: [
        { label: '服务器设置', to: '/settings/server' },
        { label: '登录设置', to: '/settings/login' },
        { label: '数据库配置', to: '/settings/database' },
        { label: '数据库清理', to: '/settings/database/clean' },
        { label: '自动清理策略', to: '/settings/database/clean-setting' },
      ],
    },
    {
      title: '其他',
      items: [
        { label: '返回系统设置', to: '/settings', end: true },
        { label: 'API 节点', to: '/settings/api' },
      ],
    },
  ]
  return (
    <DetailPageFrame
      sidebar={
        <DetailSidebar
          backTo="/settings"
          backLabel="返回系统设置"
          title={title}
          subtitle={subtitle}
          groups={groups}
        />
      }
    >
      {children}
    </DetailPageFrame>
  )
}

export function SettingsServerPage() {
  const [httpOn, setHttpOn] = useState(true)
  const [httpListens, setHttpListens] = useState('')
  const [httpsOn, setHttpsOn] = useState(false)
  const [httpsListens, setHttpsListens] = useState('')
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
      setHttpListens(Array.isArray(http.listens) ? (http.listens as string[]).join('\n') : '')
      setHttpsOn(Boolean(https.isOn))
      setHttpsListens(Array.isArray(https.listens) ? (https.listens as string[]).join('\n') : '')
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
        listens: httpListens.split('\n').map((s) => s.trim()).filter(Boolean),
      })
      await api.put('/settings/server/https', {
        isOn: httpsOn,
        listens: httpsListens.split('\n').map((s) => s.trim()).filter(Boolean),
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
    <SettingsShell title="管理平台服务设置" subtitle="HTTP / HTTPS 监听">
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
              HTTP 访问
            </Text>
            <div className="flex max-w-xl flex-col gap-4">
              <Switch label="启用 HTTP" checked={httpOn} onCheckedChange={setHttpOn} />
              <Textarea
                label="绑定地址（每行一个）"
                rows={3}
                placeholder="0.0.0.0:7788"
                value={httpListens}
                onChange={(e) => setHttpListens(e.target.value)}
              />
            </div>
          </section>
          <section className="flex flex-col gap-4 border-t border-kumo-line pt-5">
            <Text variant="heading" size="lg" as="h2">
              HTTPS 访问
            </Text>
            <div className="flex max-w-xl flex-col gap-4">
              <Switch label="启用 HTTPS" checked={httpsOn} onCheckedChange={setHttpsOn} />
              <Textarea
                label="绑定地址（每行一个）"
                rows={3}
                placeholder="0.0.0.0:7789"
                value={httpsListens}
                onChange={(e) => setHttpsListens(e.target.value)}
              />
              <Select
                label="HTTPS 证书"
                value={certId}
                onValueChange={(v) => setCertId(String(v ?? '0'))}
                items={[{ value: '0', label: '不修改证书' }, ...certs.map((cert) => ({ value: String(cert.id), label: cert.name }))]}
              />
            </div>
          </section>
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存设置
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
      setNotice('登录设置已保存')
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
          <Input label="登录用户名" value={username} onChange={(e) => setUsername(e.target.value)} />
          <Input label="新密码（留空不修改）" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Input label="确认新密码" type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} />
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存登录设置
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
      setNotice('数据库配置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SettingsShell title="数据库配置" subtitle="API 节点数据库连接">
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {loading ? (
        <LoadingState />
      ) : (
        <>
          <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="主机地址" value={host} onChange={(e) => setHost(e.target.value)} />
              <Input label="端口" type="number" value={port} onChange={(e) => setPort(e.target.value)} />
            </div>
            <Input label="数据库名" value={database} onChange={(e) => setDatabase(e.target.value)} />
            <Input label="用户名" value={username} onChange={(e) => setUsername(e.target.value)} />
            <Input
              label={hasPassword ? '密码（留空保持不变）' : '密码'}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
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
  canClean: boolean
  canDelete: boolean
  comment: string
}

export function SettingsDatabaseCleanPage() {
  const [items, setItems] = useState<DBSettingsTable[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [target, setTarget] = useState<{ name: string; action: 'clean' | 'delete' } | null>(null)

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
      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="暂无可清理数据表" />
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>表名</Table.Head>
              <Table.Head>占用空间</Table.Head>
              <Table.Head>用途</Table.Head>
              <Table.Head className="w-32">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {items.map((table) => (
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
      setNotice('自动清理策略已保存')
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
              { path: 'serverAccessLog.clean.days', label: '网站访问日志保存天数', type: 'number' },
              { path: 'httpCacheTask.clean.days', label: '缓存任务保存天数', type: 'number' },
              { path: 'nodeTrafficDailyStat.clean.days', label: '节点按天流量统计保存天数', type: 'number' },
              { path: 'serverBandwidthStat.clean.days', label: '网站带宽统计保存天数', type: 'number' },
              { path: 'serverDailyStat.clean.days', label: '网站流量统计保存天数', type: 'number' },
              { path: 'userBandwidthStat.clean.days', label: '用户带宽统计保存天数', type: 'number' },
              { path: 'userPlanBandwidthStat.clean.days', label: '用户套餐带宽统计保存天数', type: 'number' },
              { path: 'nodeClusterTrafficDailyStat.clean.days', label: '集群按天流量统计保存天数', type: 'number' },
              { path: 'nodeTrafficHourlyStat.clean.days', label: '节点按小时流量统计保存天数', type: 'number' },
              { path: 'serverDomainHourlyStat.clean.days', label: '网站域名小时统计保存天数', type: 'number' },
              { path: 'trafficDailyStat.clean.days', label: '系统按天流量统计保存天数', type: 'number' },
              { path: 'trafficHourlyStat.clean.days', label: '系统按小时流量统计保存天数', type: 'number' },
            ]}
            jsonRows={14}
          />
        </div>
      )}
      <div>
        <Button variant="primary" loading={saving} onClick={save}>
          保存策略
        </Button>
      </div>
    </SettingsShell>
  )
}


