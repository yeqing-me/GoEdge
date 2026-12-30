import { Button } from '@cloudflare/kumo/components/button'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ConfigForm, parseObject, type ConfigField } from '@/components/ConfigForm'
import { ErrorBanner, LoadingState, SuccessBanner } from '@/components/common'
import { CacheTaskSection } from './ServerExtraSections'
import { WAFGroupDetailPage } from './WAFGroupDetailPage'
import { WAFPolicyDetailPage } from './WAFPolicyDetailPage'

type JsonObject = Record<string, unknown>

const GROUP_WAF_FIELDS: ConfigField[] = [
  { path: 'isPrior', label: '优先于上级配置', type: 'switch' },
  { path: 'isOn', label: '启用 WAF', type: 'switch' },
  { path: 'firewallPolicyId', label: 'WAF 策略 ID', type: 'number' },
  { path: 'ignoreGlobalRules', label: '忽略系统全局规则', type: 'switch' },
]

export function GroupWAFSection({ groupId }: { groupId: string }) {
  const navigate = useNavigate()
  const [config, setConfig] = useState<JsonObject>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/servers/groups/${groupId}/settings/waf`)
      setConfig(parseObject(data.waf))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载分组 WAF 设置失败')
    } finally {
      setLoading(false)
    }
  }, [groupId])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/groups/${groupId}/settings/waf`, { value: config })
      setNotice('分组 WAF 设置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />
  const policyId = Number(config.firewallPolicyId) || 0
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        WAF
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="max-w-xl border-t border-kumo-line pt-5">
        <ConfigForm value={config} onChange={setConfig} fields={GROUP_WAF_FIELDS} jsonRows={10} />
      </div>
      <div>
        <Button variant="primary" loading={saving} onClick={() => void save()}>
          保存 WAF 设置
        </Button>
      </div>
      {policyId > 0 && (
        <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
          <Text variant="heading" as="h3">
            WAF 策略管理
          </Text>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => navigate(`/servers/groups/${groupId}/waf/groups`)}>
              规则分组
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate(`/servers/groups/${groupId}/waf/ipadmin`)}>
              IP 管理
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate(`/servers/components/waf/${policyId}`)}>
              策略详情
            </Button>
          </div>
        </section>
      )}
    </div>
  )
}

export function GroupCacheTaskSection({ groupId, kind }: { groupId: string; kind: 'purge' | 'fetch' }) {
  return (
    <CacheTaskSection
      url={`/servers/groups/${groupId}/cache/${kind}`}
      kind={kind}
      title={kind === 'purge' ? '分组刷新缓存' : '分组预热缓存'}
    />
  )
}

function useGroupWAFPolicyId() {
  const { groupId = '' } = useParams()
  const [policyId, setPolicyId] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .get<JsonObject>(`/servers/groups/${groupId}/settings/waf`)
      .then((data) => {
        const waf = parseObject(data.waf)
        setPolicyId(Number(waf.firewallPolicyId) || 0)
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载分组 WAF 设置失败'))
      .finally(() => setLoading(false))
  }, [groupId])

  return { groupId, policyId, loading, error }
}

function MissingGroupWAFPolicy({ groupId }: { groupId: string }) {
  const navigate = useNavigate()
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3">
      <Text variant="heading" size="lg" as="h2">
        未配置 WAF 策略
      </Text>
      <div>
        <Button variant="secondary" onClick={() => navigate(`/servers/groups/${groupId}/settings/waf`)}>
          返回 WAF 设置
        </Button>
      </div>
    </div>
  )
}

export function GroupWAFPolicyPage({ section }: { section: 'groups' | 'ipadmin' }) {
  const { groupId, policyId, loading, error } = useGroupWAFPolicyId()
  if (loading) return <LoadingState />
  if (error) return <ErrorBanner message={error} />
  if (policyId <= 0) return <MissingGroupWAFPolicy groupId={groupId} />
  return <WAFPolicyDetailPage policyIdOverride={String(policyId)} sectionOverride={section} groupContext={groupId} />
}

export function GroupWAFGroupDetailPage() {
  const { groupId = '', wafGroupId = '' } = useParams()
  const { policyId, loading, error } = useGroupWAFPolicyId()
  if (loading) return <LoadingState />
  if (error) return <ErrorBanner message={error} />
  if (policyId <= 0) return <MissingGroupWAFPolicy groupId={groupId} />
  return (
    <WAFGroupDetailPage
      policyIdOverride={String(policyId)}
      groupIdOverride={wafGroupId}
      backToOverride={`/servers/groups/${groupId}/waf/groups`}
    />
  )
}
