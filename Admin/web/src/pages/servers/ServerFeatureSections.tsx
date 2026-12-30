import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Text } from '@cloudflare/kumo/components/text'
import { Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon, X as XIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '@/api/client'
import { parseObject } from '@/components/ConfigForm'
import {
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

interface FastcgiParam {
  name: string
  value: string
}

interface FastcgiConfig {
  id: number
  isOn: boolean
  address: string
  params: FastcgiParam[]
  readTimeout: { count: number; unit: string }
  poolSize: number
  pathInfoPattern: string
}

function normalizeFastcgi(raw: unknown): FastcgiConfig {
  const value = parseObject(raw)
  const timeout = parseObject(value.readTimeout)
  const params = Array.isArray(value.params)
    ? (value.params as unknown[]).map((item) => {
        const p = parseObject(item)
        return { name: String(p.name ?? ''), value: String(p.value ?? '') }
      })
    : []
  return {
    id: Number(value.id) || 0,
    isOn: Boolean(value.isOn),
    address: String(value.address ?? ''),
    params,
    readTimeout: {
      count: Number(timeout.count) || 0,
      unit: String(timeout.unit ?? 'second'),
    },
    poolSize: Number(value.poolSize) || 0,
    pathInfoPattern: String(value.pathInfoPattern ?? ''),
  }
}

export function FastCGISection({ baseUrl }: { baseUrl: string }) {
  const [ref, setRef] = useState<{ isPrior: boolean; isOn: boolean; fastcgiIds: number[] }>({
    isPrior: false,
    isOn: false,
    fastcgiIds: [],
  })
  const [configs, setConfigs] = useState<FastcgiConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [address, setAddress] = useState('')
  const [addressIsOn, setAddressIsOn] = useState(true)
  const [params, setParams] = useState<FastcgiParam[]>([])
  const [readTimeout, setReadTimeout] = useState('30')
  const [poolSize, setPoolSize] = useState('0')
  const [pathInfoPattern, setPathInfoPattern] = useState('')
  const [dialogError, setDialogError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`${baseUrl}/settings/fastcgi`)
      const refValue = parseObject(data.fastcgi)
      const list = Array.isArray(data.fastcgiList)
        ? (data.fastcgiList as unknown[]).map(normalizeFastcgi)
        : []
      setConfigs(list)
      setRef({
        isPrior: Boolean(refValue.isPrior),
        isOn: Boolean(refValue.isOn),
        fastcgiIds: list.map((item) => item.id),
      })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 FastCGI 设置失败')
    } finally {
      setLoading(false)
    }
  }, [baseUrl])

  useEffect(() => {
    void load()
  }, [load])

  async function saveRef() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`${baseUrl}/settings/fastcgi`, { fastcgi: ref })
      setNotice('FastCGI 设置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存 FastCGI 设置失败')
    } finally {
      setSaving(false)
    }
  }

  function openCreate() {
    setEditingId(null)
    setAddress('')
    setAddressIsOn(true)
    setParams([])
    setReadTimeout('30')
    setPoolSize('0')
    setPathInfoPattern('')
    setDialogError('')
    setDialogOpen(true)
  }

  function openEdit(config: FastcgiConfig) {
    setEditingId(config.id)
    setAddress(config.address)
    setAddressIsOn(config.isOn)
    setParams(config.params.map((p) => ({ ...p })))
    setReadTimeout(String(config.readTimeout.count))
    setPoolSize(String(config.poolSize))
    setPathInfoPattern(config.pathInfoPattern)
    setDialogError('')
    setDialogOpen(true)
  }

  async function submitConfig() {
    setDialogError('')
    if (!address.trim()) {
      setDialogError('请输入 Fastcgi 地址')
      return
    }
    setSaving(true)
    try {
      const payload = {
        address: address.trim(),
        isOn: addressIsOn,
        params: params
          .map((p) => ({ name: p.name.trim(), value: p.value.trim() }))
          .filter((p) => p.name !== '' || p.value !== ''),
        readTimeout: Number(readTimeout) || 0,
        poolSize: Number(poolSize) || 0,
        pathInfoPattern: pathInfoPattern.trim(),
      }
      if (editingId === null) {
        const res = await api.post<{ fastcgi: unknown }>('/servers/fastcgi-configs', payload)
        const created = normalizeFastcgi(res.fastcgi)
        setConfigs((prev) => [...prev, created])
        setRef((prev) => ({ ...prev, fastcgiIds: [...prev.fastcgiIds, created.id] }))
        setNotice('FastCGI 服务已创建，保存设置后生效')
      } else {
        const res = await api.put<{ fastcgi: unknown }>(`/servers/fastcgi-configs/${editingId}`, payload)
        const updated = normalizeFastcgi(res.fastcgi)
        setConfigs((prev) => prev.map((item) => (item.id === editingId ? updated : item)))
        setNotice('FastCGI 服务已更新，保存设置后生效')
      }
      setDialogOpen(false)
    } catch (err) {
      setDialogError(err instanceof ApiError ? err.message : '保存 FastCGI 服务失败')
    } finally {
      setSaving(false)
    }
  }

  function removeConfig(id: number) {
    setConfigs((prev) => prev.filter((item) => item.id !== id))
    setRef((prev) => ({ ...prev, fastcgiIds: prev.fastcgiIds.filter((item) => item !== id) }))
  }

  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        FastCGI
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
        <Switch label="优先于上级配置" checked={ref.isPrior} onCheckedChange={(v) => setRef({ ...ref, isPrior: v })} />
        <Switch label="启用 FastCGI" checked={ref.isOn} onCheckedChange={(v) => setRef({ ...ref, isOn: v })} />
        {ref.isOn && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Text size="sm">FastCGI 服务</Text>
              <Button variant="secondary" size="sm" icon={PlusIcon} onClick={openCreate}>
                添加 FastCGI 服务
              </Button>
            </div>
            {configs.length === 0 ? (
              <Text variant="secondary" size="sm">
                尚未添加 FastCGI 服务
              </Text>
            ) : (
              <div className="flex flex-wrap gap-2">
                {configs.map((config) => (
                  <Badge key={config.id} variant={config.isOn ? 'secondary' : 'secondary'}>
                    <span className="inline-flex items-center gap-1.5">
                      {config.address}
                      <IconActionButton label="修改 FastCGI 服务" icon={PencilSimpleIcon} onClick={() => openEdit(config)} />
                      <IconActionButton label="移除 FastCGI 服务" icon={XIcon} onClick={() => removeConfig(config.id)} />
                    </span>
                  </Badge>
                ))}
              </div>
            )}
          </div>
        )}
        <div>
          <Button variant="primary" loading={saving} onClick={() => void saveRef()}>
            保存设置
          </Button>
        </div>
      </div>

      <FormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editingId === null ? '添加 Fastcgi 服务' : '修改 Fastcgi 服务'}
        loading={saving}
        size="lg"
        onSubmit={submitConfig}
      >
        {dialogError && <ErrorBanner message={dialogError} />}
        <Input label="Fastcgi 地址 *" placeholder="比如 127.0.0.1:9000" value={address} onChange={(e) => setAddress(e.target.value)} />
        <div className="flex flex-col gap-2">
          <Text size="sm">自定义参数集</Text>
          {params.map((param, index) => (
            <div key={index} className="flex items-center gap-2">
              <Input
                label="参数名"
                className="flex-1"
                value={param.name}
                onChange={(e) =>
                  setParams((prev) => prev.map((item, i) => (i === index ? { ...item, name: e.target.value } : item)))
                }
              />
              <Input
                label="参数值"
                className="flex-1"
                value={param.value}
                onChange={(e) =>
                  setParams((prev) => prev.map((item, i) => (i === index ? { ...item, value: e.target.value } : item)))
                }
              />
              <IconActionButton
                label="删除参数"
                icon={TrashIcon}
                onClick={() => setParams((prev) => prev.filter((_, i) => i !== index))}
              />
            </div>
          ))}
          <Button
            variant="secondary"
            size="sm"
            icon={PlusIcon}
            className="w-fit"
            onClick={() => setParams((prev) => [...prev, { name: '', value: '' }])}
          >
            添加参数
          </Button>
        </div>
        <Input label="读取超时时间（秒）" type="number" value={readTimeout} onChange={(e) => setReadTimeout(e.target.value)} />
        <Input label="连接池尺寸" type="number" value={poolSize} onChange={(e) => setPoolSize(e.target.value)} />
        <Input label="PATH_INFO 匹配" value={pathInfoPattern} onChange={(e) => setPathInfoPattern(e.target.value)} />
        <Switch label="启用当前 Fastcgi" checked={addressIsOn} onCheckedChange={setAddressIsOn} />
      </FormDialog>
    </div>
  )
}

interface WebsocketConfig {
  id: number
  isOn: boolean
  handshakeTimeout: JsonObject
  allowAllOrigins: boolean
  allowedOrigins: string[]
  requestSameOrigin: boolean
  requestOrigin: string
}

export function WebSocketSection({ baseUrl }: { baseUrl: string }) {
  const [ref, setRef] = useState<{ isPrior: boolean; isOn: boolean; websocketId: number }>({
    isPrior: false,
    isOn: false,
    websocketId: 0,
  })
  const [config, setConfig] = useState<WebsocketConfig>({
    id: 0,
    isOn: false,
    handshakeTimeout: { count: 30, unit: 'second' },
    allowAllOrigins: true,
    allowedOrigins: [],
    requestSameOrigin: true,
    requestOrigin: '',
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [originDialogOpen, setOriginDialogOpen] = useState(false)
  const [originInput, setOriginInput] = useState('')
  const [originError, setOriginError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`${baseUrl}/settings/websocket`)
      const refValue = parseObject(data.websocketRef ?? data.websocket)
      const cfgValue = parseObject(data.websocketConfig)
      setRef({
        isPrior: Boolean(refValue.isPrior),
        isOn: Boolean(refValue.isOn),
        websocketId: Number(refValue.websocketId) || 0,
      })
      setConfig({
        id: Number(cfgValue.id) || 0,
        isOn: Boolean(cfgValue.isOn),
        handshakeTimeout: parseObject(cfgValue.handshakeTimeout),
        allowAllOrigins: cfgValue.allowAllOrigins === undefined ? true : Boolean(cfgValue.allowAllOrigins),
        allowedOrigins: Array.isArray(cfgValue.allowedOrigins)
          ? (cfgValue.allowedOrigins as unknown[]).map((item) => String(item))
          : [],
        requestSameOrigin: cfgValue.requestSameOrigin === undefined ? true : Boolean(cfgValue.requestSameOrigin),
        requestOrigin: String(cfgValue.requestOrigin ?? ''),
      })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 WebSocket 设置失败')
    } finally {
      setLoading(false)
    }
  }, [baseUrl])

  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`${baseUrl}/settings/websocket`, {
        websocketRef: ref,
        websocketConfig: config,
      })
      setNotice('WebSocket 设置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存 WebSocket 设置失败')
    } finally {
      setSaving(false)
    }
  }

  function addOrigin() {
    const value = originInput.trim()
    if (!value) {
      setOriginError('请输入域名')
      return
    }
    if (config.allowedOrigins.includes(value)) {
      setOriginError('该来源域已存在')
      return
    }
    setConfig({ ...config, allowedOrigins: [...config.allowedOrigins, value] })
    setOriginInput('')
    setOriginError('')
    setOriginDialogOpen(false)
  }

  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        WebSocket
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
        <Switch label="优先于上级配置" checked={ref.isPrior} onCheckedChange={(v) => setRef({ ...ref, isPrior: v })} />
        <Switch label="启用 WebSocket" checked={ref.isOn} onCheckedChange={(v) => setRef({ ...ref, isOn: v })} />
        {ref.isOn && (
          <>
            <Switch
              label="允许所有来源域（Origin）"
              checked={config.allowAllOrigins}
              onCheckedChange={(v) => setConfig({ ...config, allowAllOrigins: v })}
            />
            {!config.allowAllOrigins && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <Text size="sm">允许的来源域列表（Origin）</Text>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={PlusIcon}
                    onClick={() => {
                      setOriginInput('')
                      setOriginError('')
                      setOriginDialogOpen(true)
                    }}
                  >
                    添加来源域
                  </Button>
                </div>
                {config.allowedOrigins.length === 0 ? (
                  <Text variant="secondary" size="sm">
                    尚未添加来源域
                  </Text>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {config.allowedOrigins.map((origin, index) => (
                      <Badge key={`${origin}-${index}`} variant="secondary">
                        <span className="inline-flex items-center gap-1.5">
                          {origin}
                          <IconActionButton
                            label="删除来源域"
                            icon={XIcon}
                            onClick={() =>
                              setConfig({
                                ...config,
                                allowedOrigins: config.allowedOrigins.filter((_, i) => i !== index),
                              })
                            }
                          />
                        </span>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}
            <Switch
              label="传递请求来源域"
              checked={config.requestSameOrigin}
              onCheckedChange={(v) => setConfig({ ...config, requestSameOrigin: v })}
            />
            {!config.requestSameOrigin && (
              <Input
                label="指定传递的来源域"
                value={config.requestOrigin}
                onChange={(e) => setConfig({ ...config, requestOrigin: e.target.value })}
              />
            )}
          </>
        )}
        <div>
          <Button variant="primary" loading={saving} onClick={() => void save()}>
            保存设置
          </Button>
        </div>
      </div>

      <FormDialog
        open={originDialogOpen}
        onOpenChange={setOriginDialogOpen}
        title="添加来源域"
        loading={saving}
        onSubmit={addOrigin}
      >
        {originError && <ErrorBanner message={originError} />}
        <Input label="域名 *" placeholder="比如 www.example.com" value={originInput} onChange={(e) => setOriginInput(e.target.value)} />
      </FormDialog>
    </div>
  )
}
