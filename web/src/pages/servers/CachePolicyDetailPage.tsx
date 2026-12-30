import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import { DetailPageFrame, DetailSidebar, type SideNavGroup } from '@/components/DetailSidebar'
import {
  ConfirmDialog,
  ErrorBanner,
  LoadingState,
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

interface CacheCluster {
  id: number
  name: string
}

interface CacheResult {
  nodeId: number
  nodeName: string
  isOk: boolean
  message: string
}

interface CacheMessageResponse {
  isAllOk: boolean
  results: CacheResult[]
}

interface CacheTaskResponse {
  submitted: boolean
  taskId?: number
  failKeys?: { key: string; reason: number }[]
}

function ResultList({ results }: { results: CacheResult[] }) {
  if (results.length === 0) {
    return (
      <Text variant="secondary" size="sm">
        此集群下没有任何可用的节点
      </Text>
    )
  }
  return (
    <div className="flex flex-wrap gap-2">
      {results.map((result) => (
        <Badge key={result.nodeId} variant={result.isOk ? 'success' : 'error'}>
          {result.nodeName}：{result.message || (result.isOk ? '成功' : '失败')}
        </Badge>
      ))}
    </div>
  )
}

export function CachePolicyDetailPage() {
  const { policyId = '', section = 'overview' } = useParams()
  const navigate = useNavigate()
  const base = `/servers/components/cache/${policyId}`
  const [config, setConfig] = useState<JsonObject>({})
  const [clusters, setClusters] = useState<CacheCluster[]>([])
  const [clusterId, setClusterId] = useState('')
  const [testKey, setTestKey] = useState('my-key')
  const [testValue, setTestValue] = useState('my-value')
  const [writeResult, setWriteResult] = useState<CacheMessageResponse | null>(null)
  const [readResult, setReadResult] = useState<CacheMessageResponse | null>(null)
  const [statResult, setStatResult] = useState<CacheMessageResponse | null>(null)
  const [cleanResult, setCleanResult] = useState<CacheMessageResponse | null>(null)
  const [cleanOpen, setCleanOpen] = useState(false)
  const [cleanReason, setCleanReason] = useState('')
  const [purgeKeyType, setPurgeKeyType] = useState('key')
  const [purgeKeys, setPurgeKeys] = useState('')
  const [fetchKeys, setFetchKeys] = useState('')
  const [failKeys, setFailKeys] = useState<{ key: string; reason: number }[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!policyId) return
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/servers/cache-policies/${policyId}`)
      setConfig(parseObject(data.config))
      const nextClusters = Array.isArray(data.clusters) ? (data.clusters as CacheCluster[]) : []
      setClusters(nextClusters)
      setClusterId((current) => {
        if (current && nextClusters.some((c) => String(c.id) === current)) return current
        return nextClusters[0] ? String(nextClusters[0].id) : ''
      })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载缓存策略失败')
    } finally {
      setLoading(false)
    }
  }, [policyId])

  useEffect(() => {
    void load()
  }, [load])

  async function savePolicy() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/cache-policies/${policyId}`, config)
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function runCacheMessage(path: string, body: JsonObject, onDone: (res: CacheMessageResponse) => void) {
    if (!clusterId) {
      setError('请选择集群')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await api.post<CacheMessageResponse>(`/servers/cache-policies/${policyId}/${path}`, {
        clusterId: Number(clusterId),
        ...body,
      })
      onDone(res)
      setNotice(res.isAllOk ? '操作已完成' : '操作完成，但部分节点失败')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    } finally {
      setSaving(false)
    }
  }

  async function submitTask(type: 'purge' | 'fetch') {
    const raw = type === 'purge' ? purgeKeys : fetchKeys
    const keys = raw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
    if (keys.length === 0) {
      setError(type === 'fetch' ? '请输入要预热的 URL 列表' : '请输入要刷新的 URL 列表')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    setFailKeys([])
    try {
      const res = await api.post<CacheTaskResponse>(`/servers/cache-policies/${policyId}/${type}`, {
        keyType: type === 'purge' ? purgeKeyType : 'key',
        keys,
      })
      if (res.submitted) {
        if (type === 'purge') setPurgeKeys('')
        else setFetchKeys('')
        setNotice(`${type === 'purge' ? '刷新' : '预热'}任务已提交`)
      } else {
        setFailKeys(res.failKeys ?? [])
        setNotice('')
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '提交任务失败')
    } finally {
      setSaving(false)
    }
  }

  const name = String(config.name ?? '')
  const capacity = parseObject(config.capacity)
  const maxSize = parseObject(config.maxSize)
  const fetchTimeout = parseObject(config.fetchTimeout)
  const options = parseObject(config.options)
  const memoryPolicy = parseObject(options.memoryPolicy)
  const memoryCapacity = parseObject(memoryPolicy.capacity)
  const minFreeSize = parseObject(options.minFreeSize)
  const openFileCache = parseObject(options.openFileCache)
  const policyType = String(config.type ?? 'file')

  function updateCapacity(key: 'capacity' | 'maxSize' | 'fetchTimeout', field: 'count' | 'unit', value: string | number) {
    const source = key === 'fetchTimeout' ? fetchTimeout : key === 'maxSize' ? maxSize : capacity
    setConfig({
      ...config,
      [key]: {
        ...source,
        count: field === 'count' ? Number(value) || 0 : Number(source.count ?? 0),
        unit: field === 'unit' ? String(value) : String(source.unit ?? (key === 'fetchTimeout' ? 'second' : 'gb')),
      },
    })
  }
  function updateOption(key: string, value: unknown) {
    setConfig({ ...config, options: { ...options, [key]: value } })
  }
  function updateMemoryCapacity(field: 'count' | 'unit', value: string | number) {
    updateOption('memoryPolicy', {
      ...memoryPolicy,
      capacity: {
        ...memoryCapacity,
        count: field === 'count' ? Number(value) || 0 : Number(memoryCapacity.count ?? 0),
        unit: field === 'unit' ? String(value) : String(memoryCapacity.unit ?? 'gb'),
      },
    })
  }
  function updateMinFreeSize(field: 'count' | 'unit', value: string | number) {
    updateOption('minFreeSize', {
      ...minFreeSize,
      count: field === 'count' ? Number(value) || 0 : Number(minFreeSize.count ?? 0),
      unit: field === 'unit' ? String(value) : String(minFreeSize.unit ?? 'gb'),
    })
  }
  const groups: SideNavGroup[] = [
    {
      title: '缓存策略',
      items: [
        { label: '概述', to: base, end: true },
        { label: '测试', to: `${base}/test` },
        { label: '统计', to: `${base}/stat` },
        { label: '清理', to: `${base}/clean` },
        { label: '刷新', to: `${base}/purge` },
        { label: '预热', to: `${base}/fetch` },
        { label: '修改', to: `${base}/update` },
      ],
    },
    { title: '其他', items: [{ label: '返回缓存策略', to: '/servers/components/cache', end: true }] },
  ]

  const clusterSelect = clusters.length > 0 && (
    <Select
      label="选择集群"
      value={clusterId}
      onValueChange={(v) => setClusterId(String(v ?? ''))}
      items={clusters.map((c) => ({ value: String(c.id), label: c.name }))}
      className="w-72"
    />
  )

  const failKeyList = failKeys.length > 0 && (
    <div className="flex flex-col gap-1">
      {failKeys.map((item) => (
        <Text key={item.key} variant="error" size="sm">
          {item.key}: 无法处理 (原因代码 {item.reason})
        </Text>
      ))}
    </div>
  )

  return (
    <DetailPageFrame
      sidebar={
        <DetailSidebar
          backTo="/servers/components/cache"
          backLabel="返回缓存策略"
          title={name || `缓存策略 #${policyId}`}
          subtitle={String(config.description ?? '') || undefined}
          groups={groups}
        />
      }
    >
      {error && <ErrorBanner message={error} onRetry={section === 'overview' || section === 'update' ? load : undefined} />}
      {notice && <SuccessBanner message={notice} />}

      {section === 'overview' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            缓存策略概述
          </Text>
          {loading ? (
            <LoadingState />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 border-t border-kumo-line pt-5 sm:grid-cols-3">
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    存储类型
                  </Text>
                  <Text size="sm">{String(config.type ?? 'file') === 'memory' ? '内存缓存' : '文件磁盘缓存'}</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    容量限制
                  </Text>
                  <Text size="sm">
                    {capacity.count ? `${String(capacity.count)} ${String(capacity.unit ?? '')}` : '不限'}
                  </Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    状态
                  </Text>
                  <div>
                    <Badge variant={config.isOn === false ? 'secondary' : 'success'}>
                      {config.isOn === false ? '停用' : '启用'}
                    </Badge>
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    缓存目录
                  </Text>
                  <Text size="sm">{String(options.dir ?? '-')}</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    同步写入压缩缓存
                  </Text>
                  <Text size="sm">{config.syncCompressionCache ? '是' : '否'}</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    描述
                  </Text>
                  <Text size="sm">{String(config.description ?? '') || '-'}</Text>
                </div>
              </div>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  使用此策略的集群
                </Text>
                {clusters.length === 0 ? (
                  <Text variant="secondary" size="sm">
                    暂无集群使用此策略
                  </Text>
                ) : (
                  <Table>
                    <Table.Header>
                      <Table.Row>
                        <Table.Head>集群名称</Table.Head>
                        <Table.Head className="w-24">操作</Table.Head>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {clusters.map((cluster) => (
                        <Table.Row
                          key={cluster.id}
                          className="cursor-pointer"
                          onClick={() => navigate(`/clusters/${cluster.id}/settings/cache`)}
                        >
                          <Table.Cell>{cluster.name}</Table.Cell>
                          <Table.Cell onClick={(e) => e.stopPropagation()}>
                            <Button variant="ghost" size="sm" onClick={() => navigate(`/clusters/${cluster.id}/settings/cache`)}>
                              设置
                            </Button>
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {section === 'test' && (
        <div className="flex flex-col gap-6">
          <Text variant="heading" size="lg" as="h2">
            测试缓存
          </Text>
          <div className="border-t border-kumo-line pt-5">{clusterSelect}</div>
          {clusterSelect && (
            <>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  测试写入
                </Text>
                <div className="flex max-w-xl flex-col gap-3">
                  <Input label="Key" value={testKey} onChange={(e) => setTestKey(e.target.value)} />
                  <Textarea label="Value" rows={3} value={testValue} onChange={(e) => setTestValue(e.target.value)} />
                  <div>
                    <Button
                      variant="secondary"
                      loading={saving}
                      onClick={() => void runCacheMessage('test-write', { key: testKey, value: testValue }, setWriteResult)}
                    >
                      提交写入
                    </Button>
                  </div>
                  {writeResult && <ResultList results={writeResult.results} />}
                </div>
              </section>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  测试读取
                </Text>
                <div className="flex max-w-xl flex-col gap-3">
                  <Input label="Key" value={testKey} onChange={(e) => setTestKey(e.target.value)} />
                  <div>
                    <Button
                      variant="secondary"
                      loading={saving}
                      onClick={() => void runCacheMessage('test-read', { key: testKey }, setReadResult)}
                    >
                      提交读取
                    </Button>
                  </div>
                  {readResult && <ResultList results={readResult.results} />}
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {section === 'stat' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            缓存统计
          </Text>
          <div className="border-t border-kumo-line pt-5">{clusterSelect}</div>
          {clusterSelect && (
            <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
              <div>
                <Button
                  variant="secondary"
                  loading={saving}
                  onClick={() => void runCacheMessage('stat', {}, setStatResult)}
                >
                  获取统计
                </Button>
              </div>
              {statResult && <ResultList results={statResult.results} />}
            </section>
          )}
        </div>
      )}

      {section === 'clean' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            清理全部缓存
          </Text>
          <Text variant="secondary" size="sm">
            该操作会清理集群所有节点上由当前缓存策略产生的缓存，如果只需清理单个 URL 请使用刷新功能。
          </Text>
          <div className="border-t border-kumo-line pt-5">{clusterSelect}</div>
          {clusterSelect && (
            <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
              <Select
                label="操作原因 *"
                value={cleanReason}
                onValueChange={(v) => setCleanReason(String(v ?? ''))}
                items={[
                  { value: '', label: '请选择操作原因' },
                  { value: 'newbie', label: '我是一名新手，我不知道怎么清除缓存' },
                  { value: 'batch', label: '要清理的域名太多，我比较懒，我不想用刷新预热功能' },
                  { value: 'maintains', label: '因节点硬盘空间不足或缓存设置错误，想清除所有缓存重新开始' },
                  { value: 'issue', label: '我怀疑刷新预热功能不起作用' },
                ]}
                className="max-w-xl"
              />
              <div>
                <Button variant="destructive" loading={saving} disabled={!cleanReason} onClick={() => setCleanOpen(true)}>
                  清理全部缓存
                </Button>
              </div>
              {cleanResult && <ResultList results={cleanResult.results} />}
            </section>
          )}
          <ConfirmDialog
            open={cleanOpen}
            onOpenChange={setCleanOpen}
            title="清理全部缓存"
            description={`确定要清理所选集群中当前策略产生的全部缓存吗？操作原因：${cleanReason}`}
            confirmText="清理"
            loading={saving}
            onConfirm={() => {
              setCleanOpen(false)
              void runCacheMessage('clean', {}, setCleanResult)
            }}
          />
        </div>
      )}

      {section === 'purge' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            刷新缓存
          </Text>
          <div className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
            <Select
              label="URL 类型"
              value={purgeKeyType}
              onValueChange={(v) => setPurgeKeyType(String(v ?? 'key'))}
              items={[
                { value: 'key', label: '按 URL 刷新' },
                { value: 'prefix', label: '按目录前缀刷新' },
              ]}
            />
            <Textarea
              label={purgeKeyType === 'key' ? 'URL 列表（每行一个）' : '目录列表（每行一个）'}
              rows={10}
              placeholder="https://example.com/hello/world.html"
              value={purgeKeys}
              onChange={(e) => setPurgeKeys(e.target.value)}
            />
            <div>
              <Button variant="secondary" loading={saving} onClick={() => void submitTask('purge')}>
                提交刷新任务
              </Button>
            </div>
            {failKeyList}
          </div>
        </div>
      )}

      {section === 'fetch' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            预热缓存
          </Text>
          <div className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
            <Textarea
              label="URL 列表（每行一个）"
              rows={10}
              placeholder="https://example.com/hello/world.html"
              value={fetchKeys}
              onChange={(e) => setFetchKeys(e.target.value)}
            />
            <div>
              <Button variant="secondary" loading={saving} onClick={() => void submitTask('fetch')}>
                提交预热任务
              </Button>
            </div>
            {failKeyList}
          </div>
        </div>
      )}

      {section === 'update' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            修改缓存策略
          </Text>
          {loading ? (
            <LoadingState />
          ) : (
            <>
              <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
                <Input
                  label="策略名称 *"
                  value={String(config.name ?? '')}
                  onChange={(e) => setConfig({ ...config, name: e.target.value })}
                />
                <Select
                  label="存储类型"
                  value={policyType}
                  onValueChange={(v) => setConfig({ ...config, type: String(v ?? 'file') })}
                  items={[
                    { value: 'file', label: '文件磁盘缓存' },
                    { value: 'memory', label: '内存缓存' },
                  ]}
                />
                {policyType === 'file' && (
                  <Input
                    label="缓存目录 *"
                    value={String(options.dir ?? '')}
                    onChange={(e) => updateOption('dir', e.target.value)}
                  />
                )}
                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label={policyType === 'file' ? '缓存硬盘最大用量' : '缓存最大容量'}
                    type="number"
                    value={String(capacity.count ?? 0)}
                    onChange={(e) => updateCapacity('capacity', 'count', e.target.value)}
                  />
                  <Select
                    label="容量单位"
                    value={String(capacity.unit ?? 'gb')}
                    onValueChange={(v) => updateCapacity('capacity', 'unit', String(v ?? 'gb'))}
                    items={[
                      { value: 'kb', label: 'KB' },
                      { value: 'mb', label: 'MB' },
                      { value: 'gb', label: 'GB' },
                      { value: 'tb', label: 'TB' },
                    ]}
                  />
                </div>
                {policyType === 'file' && (
                  <>
                    <div className="grid grid-cols-2 gap-4">
                      <Input
                        label="内存最大容量"
                        type="number"
                        value={String(memoryCapacity.count ?? 0)}
                        onChange={(e) => updateMemoryCapacity('count', e.target.value)}
                      />
                      <Select
                        label="内存容量单位"
                        value={String(memoryCapacity.unit ?? 'gb')}
                        onValueChange={(v) => updateMemoryCapacity('unit', String(v ?? 'gb'))}
                        items={[
                          { value: 'mb', label: 'MB' },
                          { value: 'gb', label: 'GB' },
                        ]}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <Input
                        label="缓存硬盘最小空余空间"
                        type="number"
                        value={String(minFreeSize.count ?? 0)}
                        onChange={(e) => updateMinFreeSize('count', e.target.value)}
                      />
                      <Select
                        label="最小空余空间单位"
                        value={String(minFreeSize.unit ?? 'gb')}
                        onValueChange={(v) => updateMinFreeSize('unit', String(v ?? 'gb'))}
                        items={[
                          { value: 'mb', label: 'MB' },
                          { value: 'gb', label: 'GB' },
                        ]}
                      />
                    </div>
                    <Input
                      label="缓存文件句柄缓存数量（0 表示不启用）"
                      type="number"
                      value={String(openFileCache.max ?? 0)}
                      onChange={(e) =>
                        updateOption('openFileCache', {
                          ...openFileCache,
                          isOn: Number(e.target.value) > 0,
                          max: Number(e.target.value) || 0,
                        })
                      }
                    />
                    <Switch
                      label="允许读取不完整的 Partial Content"
                      checked={options.enableIncompletePartialContent !== false}
                      onCheckedChange={(v) => updateOption('enableIncompletePartialContent', v)}
                    />
                    <Switch
                      label="启用 MMAP"
                      checked={Boolean(options.enableMMAP)}
                      onCheckedChange={(v) => updateOption('enableMMAP', v)}
                    />
                  </>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="最大内容长度（0 表示不限）"
                    type="number"
                    value={String(maxSize.count ?? 0)}
                    onChange={(e) => updateCapacity('maxSize', 'count', e.target.value)}
                  />
                  <Select
                    label="最大内容长度单位"
                    value={String(maxSize.unit ?? 'mb')}
                    onValueChange={(v) => updateCapacity('maxSize', 'unit', String(v ?? 'mb'))}
                    items={[
                      { value: 'kb', label: 'KB' },
                      { value: 'mb', label: 'MB' },
                      { value: 'gb', label: 'GB' },
                    ]}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="预热超时时间（默认 20 分钟）"
                    type="number"
                    value={String(fetchTimeout.count ?? 0)}
                    onChange={(e) => updateCapacity('fetchTimeout', 'count', e.target.value)}
                  />
                  <Select
                    label="超时时间单位"
                    value={String(fetchTimeout.unit ?? 'second')}
                    onValueChange={(v) => updateCapacity('fetchTimeout', 'unit', String(v ?? 'second'))}
                    items={[
                      { value: 'second', label: '秒' },
                      { value: 'minute', label: '分钟' },
                      { value: 'hour', label: '小时' },
                    ]}
                  />
                </div>
                <Switch
                  label="同步压缩缓存"
                  checked={Boolean(config.syncCompressionCache)}
                  onCheckedChange={(v) => setConfig({ ...config, syncCompressionCache: v })}
                />
                <Input
                  label="描述"
                  value={String(config.description ?? '')}
                  onChange={(e) => setConfig({ ...config, description: e.target.value })}
                />
                <Switch
                  label="启用策略"
                  checked={config.isOn !== false}
                  onCheckedChange={(v) => setConfig({ ...config, isOn: v })}
                />
              </div>
              <section className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
                <div className="flex items-center justify-between">
                  <Text variant="heading" as="h3">
                    默认缓存条件
                  </Text>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const refs = Array.isArray(config.cacheRefs) ? (config.cacheRefs as JsonObject[]) : []
                      setConfig({
                        ...config,
                        cacheRefs: [
                          ...refs,
                          {
                            isOn: true,
                            key: '${host}${requestURI}',
                            life: { count: 1, unit: 'hour' },
                            status: [200, 301, 302],
                            methods: [],
                            skipSetCookie: true,
                            skipCacheControlValues: ['private', 'no-cache', 'no-store'],
                          },
                        ],
                      })
                    }}
                  >
                    添加条件
                  </Button>
                </div>
                {(() => {
                  const refs = Array.isArray(config.cacheRefs) ? (config.cacheRefs as JsonObject[]) : []
                  if (refs.length === 0) {
                    return (
                      <Text variant="secondary" size="sm">
                        暂无缓存条件
                      </Text>
                    )
                  }
                  const updateRef = (index: number, next: JsonObject) => {
                    setConfig({
                      ...config,
                      cacheRefs: refs.map((item, i) => (i === index ? next : item)),
                    })
                  }
                  return refs.map((ref, index) => {
                    const life = parseObject(ref.life)
                    const conds = parseObject(ref.conds)
                    const simpleCond = parseObject(ref.simpleCond)
                    return (
                      <div key={index} className="flex flex-col gap-3 rounded-md border border-kumo-line p-4">
                        <div className="flex items-center justify-between">
                          <Switch
                            label={`条件 #${index + 1}`}
                            checked={ref.isOn !== false}
                            onCheckedChange={(v) => updateRef(index, { ...ref, isOn: v })}
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfig({ ...config, cacheRefs: refs.filter((_, i) => i !== index) })}
                          >
                            删除
                          </Button>
                        </div>
                        <Input
                          label="缓存 Key"
                          value={String(ref.key ?? '')}
                          onChange={(e) => updateRef(index, { ...ref, key: e.target.value })}
                        />
                        <div className="grid grid-cols-2 gap-3">
                          <Input
                            label="缓存时间"
                            type="number"
                            value={String(life.count ?? 0)}
                            onChange={(e) =>
                              updateRef(index, { ...ref, life: { ...life, count: Number(e.target.value) || 0 } })
                            }
                          />
                          <Select
                            label="时间单位"
                            value={String(life.unit ?? 'hour')}
                            onValueChange={(v) => updateRef(index, { ...ref, life: { ...life, unit: String(v ?? 'hour') } })}
                            items={[
                              { value: 'second', label: '秒' },
                              { value: 'minute', label: '分钟' },
                              { value: 'hour', label: '小时' },
                              { value: 'day', label: '天' },
                              { value: 'week', label: '周' },
                            ]}
                          />
                        </div>
                        <Input
                          label="缓存状态码（逗号分隔）"
                          value={(Array.isArray(ref.status) ? (ref.status as unknown[]) : []).join(', ')}
                          onChange={(e) =>
                            updateRef(index, {
                              ...ref,
                              status: e.target.value
                                .split(/[\s,]+/)
                                .map((s) => Number(s.trim()))
                                .filter((n) => Number.isFinite(n) && n > 0),
                            })
                          }
                        />
                        <Input
                          label="请求方法（逗号分隔，留空表示全部）"
                          value={(Array.isArray(ref.methods) ? (ref.methods as unknown[]) : []).join(', ')}
                          onChange={(e) =>
                            updateRef(index, {
                              ...ref,
                              methods: e.target.value
                                .split(/[\s,]+/)
                                .map((s) => s.trim().toUpperCase())
                                .filter(Boolean),
                            })
                          }
                        />
                        <Input
                          label="跳过的 Cache-Control（逗号分隔）"
                          value={(Array.isArray(ref.skipCacheControlValues) ? (ref.skipCacheControlValues as unknown[]) : []).join(', ')}
                          onChange={(e) =>
                            updateRef(index, {
                              ...ref,
                              skipCacheControlValues: e.target.value
                                .split(/[\s,]+/)
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                        />
                        <Switch
                          label="跳过包含 Set-Cookie 的响应"
                          checked={Boolean(ref.skipSetCookie)}
                          onCheckedChange={(v) => updateRef(index, { ...ref, skipSetCookie: v })}
                        />
                        <Switch
                          label="允许缓存分段内容"
                          checked={Boolean(ref.allowPartialContent)}
                          onCheckedChange={(v) => updateRef(index, { ...ref, allowPartialContent: v })}
                        />
                        <Switch
                          label="支持 If-None-Match"
                          checked={Boolean(ref.enableIfNoneMatch)}
                          onCheckedChange={(v) => updateRef(index, { ...ref, enableIfNoneMatch: v })}
                        />
                        <Switch
                          label="支持 If-Modified-Since"
                          checked={Boolean(ref.enableIfModifiedSince)}
                          onCheckedChange={(v) => updateRef(index, { ...ref, enableIfModifiedSince: v })}
                        />
                        {Object.keys(conds).length > 0 && (
                          <details>
                            <summary className="cursor-pointer text-xs text-kumo-subtle">复杂请求条件</summary>
                            <div className="mt-2">
                              <ConfigForm
                                value={{ conds }}
                                onChange={(next) => updateRef(index, { ...ref, conds: next.conds })}
                                fields={[]}
                                jsonRows={6}
                              />
                            </div>
                          </details>
                        )}
                        {Object.keys(simpleCond).length > 0 && (
                          <details>
                            <summary className="cursor-pointer text-xs text-kumo-subtle">简单条件</summary>
                            <div className="mt-2">
                              <ConfigForm
                                value={{ simpleCond }}
                                onChange={(next) => updateRef(index, { ...ref, simpleCond: next.simpleCond })}
                                fields={[]}
                                jsonRows={4}
                              />
                            </div>
                          </details>
                        )}
                      </div>
                    )
                  })
                })()}
              </section>
              <div>
                <Button variant="primary" loading={saving} onClick={() => void savePolicy()}>
                  保存
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {!['overview', 'test', 'stat', 'clean', 'purge', 'fetch', 'update'].includes(section) && (
        <div className="flex flex-col gap-3">
          <Text variant="heading" size="lg" as="h2">
            未找到页面
          </Text>
          <Button variant="secondary" onClick={() => navigate(base)}>
            返回概述
          </Button>
        </div>
      )}
    </DetailPageFrame>
  )
}
