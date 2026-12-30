import { Button } from '@cloudflare/kumo/components/button'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import { ErrorBanner, LoadingState, SuccessBanner } from '@/components/common'
import { WAFGroupDetailPage } from './WAFGroupDetailPage'
import { WAFPolicyDetailPage } from './WAFPolicyDetailPage'

type JsonObject = Record<string, unknown>

function useServerWAFPolicyId(serverId: string) {
  const [policyId, setPolicyId] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    setLoading(true)
    setError('')
    api
      .get<{ policyId?: number; firewallPolicyId?: number }>(`/servers/${serverId}/waf-policy`)
      .then((res) => setPolicyId(Number(res.policyId ?? res.firewallPolicyId) || 0))
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载网站 WAF 策略失败'))
      .finally(() => setLoading(false))
  }, [serverId])
  return { policyId, loading, error }
}

export function ServerWAFPolicyPage({ section }: { section: 'groups' | 'ipadmin' }) {
  const { serverId = '' } = useParams()
  const { policyId, loading, error } = useServerWAFPolicyId(serverId)
  if (loading) return <LoadingState />
  if (error) return <ErrorBanner message={error} />
  if (policyId <= 0) return <ErrorBanner message="未配置 WAF 策略" />
  return <WAFPolicyDetailPage policyIdOverride={String(policyId)} sectionOverride={section} serverContext={serverId} />
}


export function ServerWAFIPListPage() {
  const { serverId = '', type = 'white' } = useParams()
  const [listId, setListId] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    setLoading(true)
    setError('')
    api
      .get<{ listId?: number }>(`/servers/${serverId}/waf-ip-lists/${type}`)
      .then((res) => setListId(Number(res.listId) || 0))
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载网站 WAF IP 名单失败'))
      .finally(() => setLoading(false))
  }, [serverId, type])
  if (loading) return <LoadingState />
  if (error) return <ErrorBanner message={error} />
  if (listId <= 0) return <ErrorBanner message="无法创建 IP 名单" />
  return <Navigate to={`/servers/iplists/${listId}`} replace />
}

export function ServerWAFGroupDetailPage() {
  const { serverId = '', wafGroupId = '' } = useParams()
  const { policyId, loading, error } = useServerWAFPolicyId(serverId)
  if (loading) return <LoadingState />
  if (error) return <ErrorBanner message={error} />
  if (policyId <= 0) return <ErrorBanner message="未配置 WAF 策略" />
  return (
    <WAFGroupDetailPage
      policyIdOverride={String(policyId)}
      groupIdOverride={wafGroupId}
      backToOverride={`/servers/${serverId}/waf/groups`}
    />
  )
}

export function ServerWAFSection({ serverId }: { serverId: string }) {
  const navigate = useNavigate()
  const [config, setConfig] = useState<JsonObject>({})
  const [policyId, setPolicyId] = useState(0)
  const [policyName, setPolicyName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [data, policy] = await Promise.all([
        api.get<JsonObject>(`/servers/${serverId}/settings/waf`),
        api.get<{ policyId?: number; policyName?: string }>(`/servers/${serverId}/waf-policy`),
      ])
      setConfig(parseObject(data.waf))
      setPolicyId(Number(policy.policyId) || 0)
      setPolicyName(String(policy.policyName || ''))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 WAF 设置失败')
    } finally {
      setLoading(false)
    }
  }, [serverId])

  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/${serverId}/settings/waf`, { value: config })
      setNotice('WAF 设置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        WAF
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="max-w-xl border-t border-kumo-line pt-5">
        <ConfigForm
          value={config}
          onChange={setConfig}
          fields={[
            { path: 'isPrior', label: '优先于集群策略', type: 'switch' },
            { path: 'isOn', label: '启用 WAF', type: 'switch' },
            { path: 'firewallPolicyId', label: 'WAF 策略 ID', type: 'number' },
            { path: 'ignoreGlobalRules', label: '忽略系统全局规则', type: 'switch' },
          ]}
        />
      </div>
      <div>
        <Button variant="primary" loading={saving} onClick={() => void save()}>
          保存 WAF 设置
        </Button>
      </div>
      {policyId > 0 && (
        <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
          <Text variant="heading" as="h3">
            网站 WAF 管理{policyName ? ` · ${policyName}` : ''}
          </Text>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => navigate(`/servers/${serverId}/waf/groups`)}>
              规则分组
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate(`/servers/${serverId}/waf/ipadmin`)}>
              IP 管理
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate(`/servers/${serverId}/waf/ip-lists/white`)}>
              白名单
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate(`/servers/${serverId}/waf/ip-lists/black`)}>
              黑名单
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate(`/servers/${serverId}/waf/ip-lists/grey`)}>
              灰名单
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/servers/components/waf/${policyId}`)}
            >
              策略详情
            </Button>
          </div>
        </section>
      )}
    </div>
  )
}
