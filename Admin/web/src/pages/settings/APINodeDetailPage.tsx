import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { ClipboardText } from '@cloudflare/kumo/components/clipboard-text'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import {
  EmptyState,
  ErrorBanner,
  LevelBadge,
  LoadingState,
  PageHeader,
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

interface APINodeDetail {
  id: number
  name: string
  description: string
  isOn: boolean
  isPrimary: boolean
  uniqueId: string
  secret: string
  accessAddrs: string[]
  accessAddrsConfig: unknown[]
  http: JsonObject
  https: JsonObject
  restIsOn: boolean
  restHttp: JsonObject
  restHttps: JsonObject
  status: JsonObject
}

interface APINodeLog {
  id: number
  tag: string
  description: string
  level: string
  createdTime: string
}

export function APINodeDetailPage() {
  const { nodeId = '', section = 'overview' } = useParams()
  const navigate = useNavigate()
  const base = `/settings/api/nodes/${nodeId}`
  const [node, setNode] = useState<APINodeDetail | null>(null)
  const [editConfig, setEditConfig] = useState<JsonObject>({})
  const [logs, setLogs] = useState<PagedResult<APINodeLog> | null>(null)
  const [install, setInstall] = useState<{ uniqueId: string; secret: string; dbConfig: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!nodeId) return
    setLoading(true)
    setError('')
    try {
      if (section === 'overview' || section === 'update') {
        const detail = await api.get<APINodeDetail>(`/settings/api-nodes/${nodeId}`)
        setNode(detail)
        setEditConfig({
          name: detail.name,
          description: detail.description || '',
          isOn: detail.isOn,
          isPrimary: detail.isPrimary,
          restIsOn: detail.restIsOn,
          http: detail.http ?? {},
          https: detail.https ?? {},
          restHttp: detail.restHttp ?? {},
          restHttps: detail.restHttps ?? {},
          accessAddrsConfig: detail.accessAddrsConfig ?? [],
        })
      }
      if (section === 'logs') {
        setLogs(await api.get<PagedResult<APINodeLog>>(`/settings/api-nodes/${nodeId}/logs`, { page: 1, size: 50 }))
      }
      if (section === 'install') {
        setInstall(await api.get<{ uniqueId: string; secret: string; dbConfig: string }>(`/settings/api-nodes/${nodeId}/install`))
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 API 节点失败')
    } finally {
      setLoading(false)
    }
  }, [nodeId, section])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/settings/api-nodes/${nodeId}`, editConfig)
      setNotice('API 节点已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  async function upgrade() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/settings/api-nodes/${nodeId}/upgrade`)
      setNotice('API 节点升级完成')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '升级失败')
    } finally {
      setSaving(false)
    }
  }

  const status = node ? parseObject(node.status) : {}

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/settings/api')}>
            返回 API 节点
          </Button>
        }
        title={node?.name || `API 节点 #${nodeId}`}
        description={status.buildVersion ? `v${String(status.buildVersion)}` : undefined}
      />
      <Tabs className="w-fit max-w-full"
        variant="underline"
        value={section}
        onValueChange={(value) => navigate(value === 'overview' ? base : `${base}/${value}`)}
        tabs={[
          { value: 'overview', label: '概述' },
          { value: 'update', label: '修改配置' },
          { value: 'logs', label: '运行日志' },
          { value: 'install', label: '安装节点' },
        ]}
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      {section === 'overview' && (
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <Text variant="heading" size="lg" as="h2">
              API 节点概述
            </Text>
            {node && (
              <Button variant="secondary" size="sm" loading={saving} onClick={upgrade}>
                远程升级
              </Button>
            )}
          </div>
          {loading && !node ? (
            <LoadingState />
          ) : node ? (
            <>
              <div className="grid grid-cols-2 gap-4 border-t border-kumo-line pt-5 sm:grid-cols-4">
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    运行状态
                  </Text>
                  <div>
                    <Badge variant={status.isActive ? 'success' : 'secondary'}>
                      {status.isActive ? '在线' : '离线'}
                    </Badge>
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    版本
                  </Text>
                  <Text size="sm">{status.buildVersion ? `v${String(status.buildVersion)}` : '-'}</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    主节点
                  </Text>
                  <Badge variant={node.isPrimary ? 'primary' : 'secondary'}>{node.isPrimary ? '是' : '否'}</Badge>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    启用状态
                  </Text>
                  <Badge variant={node.isOn ? 'success' : 'secondary'}>{node.isOn ? '启用' : '停用'}</Badge>
                </div>
              </div>
              <div className="flex flex-col gap-2 border-t border-kumo-line pt-5">
                <Text variant="secondary" size="xs">
                  访问地址
                </Text>
                <div className="flex flex-wrap gap-1.5">
                  {(node.accessAddrs ?? []).map((addr) => (
                    <Badge key={addr} variant="secondary">
                      {addr}
                    </Badge>
                  ))}
                </div>
              </div>
              {node.description && (
                <Text variant="secondary" size="sm">
                  {node.description}
                </Text>
              )}
            </>
          ) : null}
        </div>
      )}

      {section === 'update' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            修改 API 节点
          </Text>
          {loading && !node ? (
            <LoadingState />
          ) : (
            <>
              <div className="max-w-xl border-t border-kumo-line pt-5">
                <ConfigForm
                  value={editConfig}
                  onChange={setEditConfig}
                  fields={[
                    { path: 'name', label: '节点名称 *' },
                    { path: 'description', label: '描述' },
                    { path: 'isOn', label: '启用节点', type: 'switch' },
                    { path: 'isPrimary', label: '主节点', type: 'switch' },
                    { path: 'restIsOn', label: '启用 REST API', type: 'switch' },
                  ]}
                  jsonRows={12}
                />
              </div>
              <div>
                <Button variant="primary" loading={saving} onClick={save}>
                  保存修改
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {section === 'logs' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            运行日志
          </Text>
          {loading ? (
            <LoadingState />
          ) : !logs || logs.items.length === 0 ? (
            <EmptyState title="暂无运行日志" />
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head className="w-24">级别</Table.Head>
                  <Table.Head>标签</Table.Head>
                  <Table.Head>日志描述</Table.Head>
                  <Table.Head className="w-44">时间</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {logs.items.map((log) => (
                  <Table.Row key={log.id}>
                    <Table.Cell>
                      <LevelBadge level={log.level} />
                    </Table.Cell>
                    <Table.Cell>{log.tag || '-'}</Table.Cell>
                    <Table.Cell>{log.description}</Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {log.createdTime}
                      </Text>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </div>
      )}

      {section === 'install' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            安装 API 节点
          </Text>
          {loading ? (
            <LoadingState />
          ) : install ? (
            <>
              <div className="flex flex-col gap-2 border-t border-kumo-line pt-5">
                <Text variant="secondary" size="xs">
                  Unique ID
                </Text>
                <ClipboardText text={install.uniqueId} />
              </div>
              <div className="flex flex-col gap-2">
                <Text variant="secondary" size="xs">
                  Secret
                </Text>
                <ClipboardText text={install.secret} />
              </div>
              <div className="flex flex-col gap-2">
                <Text variant="secondary" size="xs">
                  本地数据库配置 (api_db.yaml)
                </Text>
                <Textarea aria-label="数据库配置" rows={8} value={install.dbConfig} readOnly />
              </div>
              <div>
                <Button variant="secondary" loading={saving} onClick={upgrade}>
                  远程升级此节点
                </Button>
              </div>
            </>
          ) : null}
        </div>
      )}

      {!['overview', 'update', 'logs', 'install'].includes(section) && (
        <div className="flex flex-col gap-3">
          <Text variant="heading" size="lg" as="h2">
            未找到页面
          </Text>
          <Button variant="secondary" onClick={() => navigate(base)}>
            返回概述
          </Button>
        </div>
      )}
    </div>
  )
}

export function APIMethodStatsPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<{ id: number; method: string; tag: string; costMs: number; peekMs: number; countCalls: number }[]>([])
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [day, setDay] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<{ items: typeof items; day: string }>('/settings/api/method-stats')
      setItems(res.items)
      setDay(res.day)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载方法耗时统计失败')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const filtered = items.filter((item) => {
    if (!keyword.trim()) return true
    const kw = keyword.trim().toLowerCase()
    return item.method.toLowerCase().includes(kw) || item.tag.toLowerCase().includes(kw)
  })

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/settings/api')}>
            返回 API 节点
          </Button>
        }
        title="API 方法耗时统计"
        description={day ? `统计日期：${day}` : '今日 API 方法调用耗时'}
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      <div className="flex items-center gap-2">
        <Input placeholder="搜索方法或标签..." aria-label="搜索方法" value={keyword} onChange={(e) => setKeyword(e.target.value)} className="w-64" />
        <Button variant="secondary" onClick={load}>
          刷新
        </Button>
      </div>
      {loading ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <EmptyState title="暂无方法统计" />
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>方法</Table.Head>
              <Table.Head>标签</Table.Head>
              <Table.Head>调用次数</Table.Head>
              <Table.Head>平均耗时 (ms)</Table.Head>
              <Table.Head>峰值耗时 (ms)</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {filtered.map((item) => (
              <Table.Row key={item.id}>
                <Table.Cell>{item.method}</Table.Cell>
                <Table.Cell>{item.tag || '-'}</Table.Cell>
                <Table.Cell>{item.countCalls}</Table.Cell>
                <Table.Cell>{item.costMs.toFixed(2)}</Table.Cell>
                <Table.Cell>{item.peekMs.toFixed(2)}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}
    </div>
  )
}
