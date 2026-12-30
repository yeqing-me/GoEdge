import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import { DateTimeInput } from '@/components/DateTimeInput'
import { DetailPageFrame, DetailSidebar, type SideNavGroup } from '@/components/DetailSidebar'
import { FileDropTextarea } from '@/components/FileDropTextarea'
import { OptionSelector } from '@/components/OptionSelector'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

interface WAFGroup {
  type: string
  id: number
  name: string
  code: string
  description: string
  isOn: boolean
  isTemplate: boolean
  countSets: number
}

function WAFSidebar({
  policyId,
  section,
  title,
  serverContext,
}: {
  policyId: string
  section: string
  title: string
  serverContext?: string
}) {
  const base = serverContext ? `/servers/${serverContext}/waf` : `/servers/components/waf/${policyId}`
  const groups: SideNavGroup[] = [
    {
      title: '策略',
      items: [
        { label: '修改', to: base, end: true },
        { label: '分组规则', to: `${base}/groups` },
        { label: 'IP管理', to: `${base}/ipadmin` },
        { label: '拦截日志', to: `${base}/logs` },
        { label: '导入 / 导出', to: `${base}/transfer` },
      ],
    },
    ...(serverContext
      ? [
          {
            title: '网站 IP名单',
            items: [
              { label: '白名单', to: `/servers/${serverContext}/waf/ip-lists/white` },
              { label: '黑名单', to: `/servers/${serverContext}/waf/ip-lists/black` },
              { label: '灰名单', to: `/servers/${serverContext}/waf/ip-lists/grey` },
            ],
          },
        ]
      : []),
    {
      title: '其他',
      items: [
        serverContext
          ? { label: '返回 WAF设置', to: `/servers/${serverContext}/settings/waf`, end: true }
          : { label: '返回 WAF策略', to: '/servers/components/waf', end: true },
      ],
    },
  ]
  return (
    <DetailSidebar
      backTo={serverContext ? `/servers/${serverContext}/settings/waf` : '/servers/components/waf'}
      backLabel={serverContext ? '返回 WAF设置' : '返回 WAF策略'}
      title={title}
      subtitle={section}
      groups={groups}
    />
  )
}

export function WAFPolicyDetailPage({
  policyIdOverride,
  sectionOverride,
  groupContext,
  serverContext,
}: {
  policyIdOverride?: string
  sectionOverride?: string
  groupContext?: string
  serverContext?: string
} = {}) {
  const params = useParams()
  const policyId = policyIdOverride || params.policyId || ''
  const ipSection = (params as { ipSection?: string }).ipSection || 'config'
  const section = sectionOverride || (params.ipSection ? 'ipadmin' : params.section || 'overview')
  const navigate = useNavigate()
  const [policy, setPolicy] = useState<JsonObject>({})
  const [config, setConfig] = useState<JsonObject>({})
  const [clusters, setClusters] = useState<{ id: number; name: string }[]>([])
  const [groups, setGroups] = useState<WAFGroup[]>([])
  const [templateGroups, setTemplateGroups] = useState<{ code: string; name: string; isOn: boolean }[]>([])
  const [selectedGroupCodes, setSelectedGroupCodes] = useState<string[]>([])
  const [modes, setModes] = useState<{ code: string; name: string; description: string }[]>([])
  const [captchaTypes, setCaptchaTypes] = useState<{ code: string; name: string }[]>([])
  const [upgradeItems, setUpgradeItems] = useState<{ name: string; isOn: boolean }[]>([])
  const [privateType, setPrivateType] = useState('black')
  const [privateListId, setPrivateListId] = useState(0)
  const [privateItems, setPrivateItems] = useState<
    { id: number; value?: string; ipFrom: string; ipTo: string; reason: string; eventLevel?: string; expiredAt?: number; createdTime: string }[]
  >([])
  const [privateDialogOpen, setPrivateDialogOpen] = useState(false)
  const [privateEditing, setPrivateEditing] = useState<{ id: number } | null>(null)
  const [privateValue, setPrivateValue] = useState('')
  const [privateReason, setPrivateReason] = useState('')
  const [privateEventLevel, setPrivateEventLevel] = useState('')
  const [privateExpiredAt, setPrivateExpiredAt] = useState(0)
  const [privateDeleteTarget, setPrivateDeleteTarget] = useState<{ id: number; value?: string; ipFrom: string } | null>(null)
  const [logDay, setLogDay] = useState(() => {
    const date = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  })
  const [logGroupId, setLogGroupId] = useState('0')
  const [logPartition, setLogPartition] = useState('')
  const [logItems, setLogItems] = useState<Record<string, unknown>[]>([])
  const [logLoading, setLogLoading] = useState(false)
  const [exportInboundIds, setExportInboundIds] = useState<number[]>([])
  const [exportOutboundIds, setExportOutboundIds] = useState<number[]>([])
  const [groupType, setGroupType] = useState('inbound')
  const [ipInbound, setIpInbound] = useState<JsonObject>({})
  const [publicListType, setPublicListType] = useState('black')
  const [publicLists, setPublicLists] = useState<{ id: number; name: string; type: string; description: string; countItems: number; isSelected: boolean }[]>([])
  const [publicListsLoading, setPublicListsLoading] = useState(false)
  const [testIP, setTestIP] = useState('')
  const [testResult, setTestResult] = useState<JsonObject | null>(null)
  const [exportText, setExportText] = useState('')
  const [importText, setImportText] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [groupOpen, setGroupOpen] = useState(false)
  const [groupName, setGroupName] = useState('')
  const [groupCode, setGroupCode] = useState('')
  const [groupDescription, setGroupDescription] = useState('')
  const [groupOn, setGroupOn] = useState(true)
  const [deleteGroup, setDeleteGroup] = useState<WAFGroup | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (section === 'overview') {
        const data = await api.get<{
          policy?: JsonObject
          config?: JsonObject
          clusters?: { id: number; name: string }[]
          templateGroups?: { code: string; name: string; isOn: boolean }[]
          modes?: { code: string; name: string; description: string }[]
          captchaTypes?: { code: string; name: string }[]
          upgradeItems?: { name: string; isOn: boolean }[]
        }>(`/servers/waf-policies/${policyId}`)
        setPolicy(parseObject(data.policy))
        const nextConfig = parseObject(data.config)
        setConfig(nextConfig)
        setClusters(data.clusters ?? [])
        setTemplateGroups(data.templateGroups ?? [])
        setModes(data.modes ?? [])
        setCaptchaTypes(data.captchaTypes ?? [])
        setUpgradeItems(data.upgradeItems ?? [])
        const codes: string[] = []
        for (const kind of ['inbound', 'outbound']) {
          const sectionCfg = parseObject(nextConfig[kind])
          const list = Array.isArray(sectionCfg.groups) ? (sectionCfg.groups as JsonObject[]) : []
          for (const group of list) {
            if (group.isOn !== false && typeof group.code === 'string' && group.code) codes.push(group.code)
          }
        }
        setSelectedGroupCodes(codes)
      } else if (section === 'groups') {
        const data = await api.get<{ items?: WAFGroup[] }>(`/servers/waf-policies/${policyId}/groups`)
        setGroups(data.items ?? [])
      } else if (section === 'ipadmin') {
        const data = await api.get<{ inbound?: JsonObject }>(`/servers/waf-policies/${policyId}/ipadmin`)
        setIpInbound(parseObject(data.inbound))
      } else if (section === 'transfer') {
        const data = await api.get<{ config?: JsonObject }>(`/servers/waf-policies/${policyId}/export`)
        setExportText(JSON.stringify(data.config ?? {}, null, 2))
      } else if (section === 'logs') {
        const data = await api.get<{ items?: WAFGroup[] }>(`/servers/waf-policies/${policyId}/groups`)
        setGroups(data.items ?? [])
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 WAF策略失败')
    } finally {
      setLoading(false)
    }
  }, [policyId, section])

  useEffect(() => {
    void load()
  }, [load])

  const loadPublicLists = useCallback(async () => {
    if (!policyId) return
    setPublicListsLoading(true)
    try {
      const data = await api.get<{ items?: { id: number; name: string; type: string; description: string; countItems: number; isSelected: boolean }[] }>(
        `/servers/waf-policies/${policyId}/ipadmin/public-lists`,
        { type: publicListType },
      )
      setPublicLists(data.items ?? [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载公用 IP名单失败')
    } finally {
      setPublicListsLoading(false)
    }
  }, [policyId, publicListType])

  useEffect(() => {
    if (section === 'ipadmin') {
      void loadPublicLists()
    }
  }, [section, loadPublicLists])

  const loadPrivateItems = useCallback(async () => {
    if (!policyId) return
    try {
      const info = await api.get<{ listId: number }>(`/servers/waf-policies/${policyId}/ipadmin/lists/${privateType}`)
      setPrivateListId(info.listId)
      const res = await api.get<PagedResult<{ id: number; value?: string; ipFrom: string; ipTo: string; reason: string; eventLevel?: string; expiredAt?: number; createdTime: string }>>(
        `/servers/ip-lists/${info.listId}/items`,
        { page: 1, size: 200 },
      )
      setPrivateItems(res.items ?? [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载策略 IP名单失败')
    }
  }, [policyId, privateType])

  useEffect(() => {
    if (section === 'ipadmin' && ipSection === 'lists') {
      void loadPrivateItems()
    }
  }, [section, ipSection, loadPrivateItems])

  async function loadWAFLogs() {
    setLogLoading(true)
    setError('')
    try {
      const day = logDay.replaceAll('-', '')
      const res = await api.get<{ items?: Record<string, unknown>[] }>('/servers/logs', {
        day,
        hasWAF: '1',
        firewallPolicyId: policyId,
        firewallRuleGroupId: Number(logGroupId) || undefined,
        partition: logPartition || undefined,
        size: 50,
      })
      setLogItems(res.items ?? [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 WAF日志失败')
    } finally {
      setLogLoading(false)
    }
  }

  function openPrivateAdd() {
    setPrivateEditing(null)
    setPrivateValue('')
    setPrivateReason('')
    setPrivateEventLevel('')
    setPrivateExpiredAt(0)
    setPrivateDialogOpen(true)
  }
  function openPrivateEdit(item: { id: number; value?: string; ipFrom: string; reason: string; eventLevel?: string; expiredAt?: number }) {
    setPrivateEditing(item)
    setPrivateValue(item.value || item.ipFrom)
    setPrivateReason(item.reason || '')
    setPrivateEventLevel(item.eventLevel || '')
    setPrivateExpiredAt(item.expiredAt || 0)
    setPrivateDialogOpen(true)
  }
  async function savePrivateItem() {
    setSaving(true)
    setError('')
    try {
      const payload = {
        value: privateValue,
        ipFrom: privateValue,
        reason: privateReason,
        eventLevel: privateEventLevel,
        expiredAt: privateExpiredAt,
      }
      if (privateEditing) {
        await api.put(`/servers/ip-lists/${privateListId}/items/${privateEditing.id}`, payload)
      } else {
        await api.post(`/servers/ip-lists/${privateListId}/items`, payload)
      }
      setPrivateDialogOpen(false)
      setNotice(privateEditing ? 'IP 已更新' : 'IP 已添加')
      void loadPrivateItems()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存 IP 失败')
    } finally {
      setSaving(false)
    }
  }
  async function removePrivateItem() {
    if (!privateDeleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/servers/ip-lists/${privateListId}/items/${privateDeleteTarget.id}`)
      setPrivateDeleteTarget(null)
      void loadPrivateItems()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除 IP 失败')
    } finally {
      setSaving(false)
    }
  }

  async function bindPublicList(listId: number) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/servers/waf-policies/${policyId}/ipadmin/public-lists`, { listId })
      setNotice('公用 IP名单已绑定')
      void loadPublicLists()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '绑定失败')
    } finally {
      setSaving(false)
    }
  }

  async function unbindPublicList(listId: number) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.delete(`/servers/waf-policies/${policyId}/ipadmin/public-lists/${listId}`)
      setNotice('公用 IP名单已解绑')
      void loadPublicLists()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '解绑失败')
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    if (section === 'overview') {
      api
        .get<{ policy?: JsonObject }>(`/servers/waf-policies/${policyId}`)
        .then((data) => {
          if (data.policy?.name) setPolicy((prev) => ({ ...prev, ...data.policy }))
        })
        .catch(() => {})
    }
  }, [policyId, section])

  const title = String(policy.name || `WAF策略 #${policyId}`)
  const ipBase = serverContext
    ? `/servers/${serverContext}/waf/ipadmin`
    : groupContext
      ? `/servers/groups/${groupContext}/waf/ipadmin`
      : `/servers/components/waf/${policyId}/ipadmin`
  const regionCfg = parseObject(ipInbound.region)
  const updateRegion = (patch: JsonObject) => {
    setIpInbound({ ...ipInbound, region: { ...regionCfg, ...patch } })
  }

  async function savePolicy() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/waf-policies/${policyId}`, {
        ...config,
        ...policy,
        groupCodes: selectedGroupCodes,
      })
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  function updateConfigSection(key: string, patch: JsonObject) {
    const current = parseObject(config[key])
    setConfig({ ...config, [key]: { ...current, ...patch } })
  }
  function downloadExport() {
    const inbound = parseObject(config.inbound)
    const outbound = parseObject(config.outbound)
    const inboundGroups = (Array.isArray(inbound.groups) ? (inbound.groups as JsonObject[]) : []).filter(
      (g) => exportInboundIds.length === 0 || exportInboundIds.includes(Number(g.id)),
    )
    const outboundGroups = (Array.isArray(outbound.groups) ? (outbound.groups as JsonObject[]) : []).filter(
      (g) => exportOutboundIds.length === 0 || exportOutboundIds.includes(Number(g.id)),
    )
    const data = {
      ...config,
      inbound: { ...inbound, groups: inboundGroups, groupRefs: [] },
      outbound: { ...outbound, groups: outboundGroups, groupRefs: [] },
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `WAF-${policyId}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  async function createGroup() {
    setSaving(true)
    setError('')
    try {
      await api.post(`/servers/waf-policies/${policyId}/groups`, {
        type: groupType,
        name: groupName,
        code: groupCode,
        description: groupDescription,
        isOn: groupOn,
      })
      setGroupOpen(false)
      setGroupName('')
      setGroupCode('')
      setGroupDescription('')
      setNotice('分组已创建')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建分组失败')
    } finally {
      setSaving(false)
    }
  }
  async function removeGroup() {
    if (!deleteGroup) return
    setSaving(true)
    try {
      await api.delete(`/servers/waf-policies/${policyId}/groups/${deleteGroup.id}`)
      setDeleteGroup(null)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除分组失败')
    } finally {
      setSaving(false)
    }
  }
  async function toggleGroup(group: WAFGroup, isOn: boolean) {
    try {
      await api.put(`/servers/waf-policies/${policyId}/groups/${group.id}/on`, { isOn })
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新分组状态失败')
    }
  }

  async function moveGroup(groupId: number, delta: number) {
    const index = filteredGroups.findIndex((group) => group.id === groupId)
    const targetIndex = index + delta
    if (index < 0 || targetIndex < 0 || targetIndex >= filteredGroups.length) return
    const nextFiltered = [...filteredGroups]
    const [item] = nextFiltered.splice(index, 1)
    nextFiltered.splice(targetIndex, 0, item)
    const otherGroups = groups.filter((group) => group.type !== groupType)
    setGroups([...otherGroups, ...nextFiltered])
    try {
      await api.post(`/servers/waf-policies/${policyId}/groups/sort`, {
        type: groupType,
        groupIds: nextFiltered.map((group) => group.id),
      })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存分组排序失败')
      void load()
    }
  }
  async function saveIPAdmin() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/waf-policies/${policyId}/ipadmin`, { inbound: ipInbound })
      setNotice('保存成功')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  async function testIPStatus() {
    setSaving(true)
    setError('')
    setTestResult(null)
    try {
      setTestResult(
        await api.post<JsonObject>(`/servers/waf-policies/${policyId}/ipadmin/test`, { ip: testIP }),
      )
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'IP 测试失败')
    } finally {
      setSaving(false)
    }
  }
  async function importPolicy() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const config = JSON.parse(importText) as unknown
      await api.post(`/servers/waf-policies/${policyId}/import`, { config })
      setNotice('WAF策略配置已导入')
      setImportText('')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '导入失败，请检查 JSON 格式')
    } finally {
      setSaving(false)
    }
  }

  const filteredGroups = groups.filter((g) => g.type === groupType)

  return (
    <DetailPageFrame
      sidebar={
        serverContext ? (
          <WAFSidebar policyId={policyId} section={section} title={title} serverContext={serverContext} />
        ) : groupContext ? (
          <DetailSidebar
            backTo={`/servers/groups/${groupContext}/settings/waf`}
            backLabel="返回分组 WAF"
            title={`分组 #${groupContext}`}
            subtitle="WAF策略"
            groups={[
              {
                title: '分组 WAF',
                items: [
                  { label: '规则分组', to: `/servers/groups/${groupContext}/waf/groups` },
                  { label: 'IP管理', to: `/servers/groups/${groupContext}/waf/ipadmin` },
                ],
              },
              {
                title: '其他',
                items: [
                  { label: 'WAF设置', to: `/servers/groups/${groupContext}/settings/waf` },
                  { label: '分组概述', to: `/servers/groups/${groupContext}` },
                ],
              },
            ]}
          />
        ) : (
          <WAFSidebar policyId={policyId} section={section} title={title} />
        )
      }
    >
      {section === 'overview' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            WAF策略概述
          </Text>
          {error && <ErrorBanner message={error} onRetry={load} />}
          {notice && <SuccessBanner message={notice} />}
          {loading ? (
            <LoadingState />
          ) : (
            <>
              <div className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
                <div className="flex flex-col gap-1">
                  <Input label="策略名称 *" value={String(policy.name ?? '')} onChange={(e) => setPolicy({ ...policy, name: e.target.value })} />
                  <Text variant="secondary" size="xs">给策略起一个容易识别的名字。</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Select
                    label="当前模式"
                    value={String(policy.mode ?? 'defend')}
                    onValueChange={(v) => setPolicy({ ...policy, mode: String(v ?? 'defend') })}
                    items={
                      modes.length > 0
                        ? modes.map((m) => ({ value: m.code, label: m.name }))
                        : [
                            { value: 'defend', label: '防御模式' },
                            { value: 'bypass', label: '通过模式' },
                            { value: 'observe', label: '观察模式' },
                          ]
                    }
                  />
                  <Text variant="secondary" size="xs">
                    {modes.find((m) => m.code === String(policy.mode ?? 'defend'))?.description ||
                      (String(policy.mode ?? 'defend') === 'observe'
                        ? '执行正常的防御规则，但只记录日志，不执行动作。'
                        : String(policy.mode ?? 'defend') === 'bypass'
                          ? '不执行任何规则，所有的请求都将会直接通过。'
                          : '执行正常的防御规则和相应动作。')}
                  </Text>
                </div>
                <Switch label="启用策略" checked={Boolean(policy.isOn)} onCheckedChange={(v) => setPolicy({ ...policy, isOn: v })} />
                {templateGroups.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <Text size="sm">启用预置的规则</Text>
                    <Text variant="secondary" size="xs">可以启用一些我们预置的规则组。</Text>
                    <div className="grid grid-cols-2 gap-2">
                      {templateGroups.map((group) => (
                        <div key={group.code} className="flex items-center gap-2">
                          <Checkbox
                            aria-label={`启用 ${group.name}`}
                            checked={selectedGroupCodes.includes(group.code)}
                            onCheckedChange={(checked) =>
                              setSelectedGroupCodes((prev) =>
                                checked === true
                                  ? [...new Set([...prev, group.code])]
                                  : prev.filter((code) => code !== group.code),
                              )
                            }
                          />
                          <Text size="sm">{group.name}</Text>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <Text variant="heading" as="h3">
                  动作配置
                </Text>
                {(() => {
                  const blockOptions = parseObject(config.blockOptions)
                  const pageOptions = parseObject(config.pageOptions)
                  const captchaOptions = parseObject(config.captchaOptions)
                  const jsCookieOptions = parseObject(config.jsCookieOptions)
                  const logConfig = parseObject(config.log)
                  const synFlood = parseObject(config.synFlood)
                  return (
                    <>
                      <div className="grid grid-cols-2 gap-4">
                        <Input
                          label="阻止状态码"
                          type="number"
                          value={String(blockOptions.statusCode ?? 403)}
                          onChange={(e) => updateConfigSection('blockOptions', { statusCode: Number(e.target.value) || 403 })}
                        />
                        <div className="flex flex-col gap-1">
                          <Input
                            label="阻止封禁时长（秒）"
                            type="number"
                            value={String(blockOptions.timeout ?? 300)}
                            onChange={(e) => updateConfigSection('blockOptions', { timeout: Number(e.target.value) || 0 })}
                          />
                          <Text variant="secondary" size="xs">触发阻止动作时，封禁客户端IP的时间。</Text>
                        </div>
                      </div>
                      <Textarea
                        label="阻止提示内容"
                        rows={2}
                        value={String(blockOptions.body ?? 'Blocked By WAF')}
                        onChange={(e) => updateConfigSection('blockOptions', { body: e.target.value })}
                      />
                      <div className="grid grid-cols-2 gap-4">
                        <Input
                          label="显示页面状态码"
                          type="number"
                          value={String(pageOptions.status ?? 403)}
                          onChange={(e) => updateConfigSection('pageOptions', { status: Number(e.target.value) || 403 })}
                        />
                        <div className="flex flex-col gap-1">
                          <Select
                            label="人机识别类型"
                            value={String(captchaOptions.captchaType ?? 'default')}
                            onValueChange={(v) => updateConfigSection('captchaOptions', { captchaType: String(v ?? 'default') })}
                            items={
                              captchaTypes.length > 0
                                ? captchaTypes.map((t) => ({ value: t.code, label: t.name }))
                                : [
                                    { value: 'default', label: '验证码' },
                                    { value: 'oneClick', label: '点击验证' },
                                    { value: 'slide', label: '滑动解锁' },
                                    { value: 'geetest', label: '极验-行为验' },
                                  ]
                            }
                          />
                          <Text variant="secondary" size="xs">
                            {(() => {
                              const t = String(captchaOptions.captchaType ?? 'default')
                              return t === 'oneClick'
                                ? '通过点击界面元素来验证人机。'
                                : t === 'slide'
                                  ? '通过滑动方块解锁来验证人机。'
                                  : t === 'geetest'
                                    ? '使用极验-行为验提供的人机验证方式。'
                                    : '通过输入验证码来验证人机。'
                            })()}
                          </Text>
                        </div>
                      </div>
                      <Textarea
                        label="显示页面 HTML"
                        rows={3}
                        value={String(pageOptions.body ?? '')}
                        onChange={(e) => updateConfigSection('pageOptions', { body: e.target.value })}
                      />
                      <div className="grid grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1">
                          <Input
                            label="JS Cookie 有效期（秒）"
                            type="number"
                            value={String(jsCookieOptions.life ?? 600)}
                            onChange={(e) => updateConfigSection('jsCookieOptions', { life: Number(e.target.value) || 0 })}
                          />
                          <Text variant="secondary" size="xs">验证通过后在这个时间内不再验证，默认3600秒。</Text>
                        </div>
                        <div className="flex flex-col gap-1">
                          <Input
                            label="JS Cookie 最大失败次数"
                            type="number"
                            value={String(jsCookieOptions.maxFails ?? 100)}
                            onChange={(e) => updateConfigSection('jsCookieOptions', { maxFails: Number(e.target.value) || 0 })}
                          />
                          <Text variant="secondary" size="xs">允许用户失败尝试的最多次数，超过这个次数将被自动加入黑名单。如果为空或者为0，表示不限制。</Text>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        <div className="flex flex-col gap-1">
                          <Switch
                            label="记录访问日志"
                            checked={Boolean(logConfig.isOn)}
                            onCheckedChange={(v) => updateConfigSection('log', { isOn: v })}
                          />
                          <Text variant="secondary" size="xs">选中后，总是记录WAF相关访问日志，即使服务中没有开启访问日志。</Text>
                        </div>
                        <div className="flex flex-col gap-1">
                          <Switch
                            label="记录请求 Body"
                            checked={Boolean(logConfig.requestBody)}
                            onCheckedChange={(v) => updateConfigSection('log', { requestBody: v })}
                          />
                          <Text variant="secondary" size="xs">选中后，表示在访问日志中记录匹配的请求内容。注意：此选项会明显增加访问日志占用空间，请谨慎开启。</Text>
                        </div>
                        <div className="flex flex-col gap-1">
                          <Switch
                            label="记录区域封禁日志"
                            checked={Boolean(logConfig.regionDenying)}
                            onCheckedChange={(v) => updateConfigSection('log', { regionDenying: v })}
                          />
                          <Text variant="secondary" size="xs">选中后，表示在访问日志中记录区域封禁（地区和省份）事件。</Text>
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        <Textarea
                          label="区域封禁默认提示 HTML"
                          rows={3}
                          value={String(config.denyCountryHTML ?? '')}
                          onChange={(e) => setConfig({ ...config, denyCountryHTML: e.target.value })}
                        />
                        <Text variant="secondary" size="xs">当客户端所在区域被封禁时提示页面的HTML内容；不填则表示使用默认的提示内容；支持请求变量。</Text>
                      </div>
                      <div className="flex flex-col gap-1">
                        <Textarea
                          label="省份封禁默认提示 HTML"
                          rows={3}
                          value={String(config.denyProvinceHTML ?? '')}
                          onChange={(e) => setConfig({ ...config, denyProvinceHTML: e.target.value })}
                        />
                        <Text variant="secondary" size="xs">当客户端所在省份被封禁时提示页面的HTML内容；不填则表示使用默认的提示内容；支持请求变量。</Text>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1">
                          <Input
                            label="最多检查内容尺寸（字节，0 表示默认 512K）"
                            type="number"
                            value={String(policy.maxRequestBodySize ?? config.maxRequestBodySize ?? 0)}
                            onChange={(e) => setPolicy({ ...policy, maxRequestBodySize: Number(e.target.value) || 0 })}
                          />
                          <Text variant="secondary" size="xs">WAF能够分析的最大文件内容尺寸，0表示默认，默认为512K；此值越大，对应使用的系统内存越多，除非特殊情况，否则请谨慎修改。</Text>
                        </div>
                        <div className="flex flex-col gap-1">
                          <Input
                            label="SYN Flood 最小尝试次数/分钟"
                            type="number"
                            value={String(synFlood.minAttempts ?? 10)}
                            onChange={(e) => updateConfigSection('synFlood', { minAttempts: Number(e.target.value) || 0 })}
                          />
                          <Text variant="secondary" size="xs">超过此数字的"空连接"将被视为SYN Flood攻击，为了防止误判，此数值默认不小于5。</Text>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <Input
                          label="SYN Flood 拦截超时时间（秒）"
                          type="number"
                          value={String(synFlood.timeoutSeconds ?? 1800)}
                          onChange={(e) => updateConfigSection('synFlood', { timeoutSeconds: Number(e.target.value) || 0 })}
                        />
                        <div className="flex flex-col gap-1 pt-5">
                          <div className="flex flex-wrap items-center gap-4">
                            <Switch
                              label="启用 SYN Flood 防御"
                              checked={Boolean(synFlood.isOn)}
                              onCheckedChange={(v) => updateConfigSection('synFlood', { isOn: v })}
                            />
                            <Switch
                              label="忽略本地 IP"
                              checked={synFlood.ignoreLocal !== false}
                              onCheckedChange={(v) => updateConfigSection('synFlood', { ignoreLocal: v })}
                            />
                          </div>
                          <Text variant="secondary" size="xs">启用后，WAF将会尝试自动检测并阻止SYN Flood攻击。此功能需要节点已安装并启用nftables或Firewalld。</Text>
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        <Switch
                          label="使用本机防火墙"
                          checked={Boolean(policy.useLocalFirewall)}
                          onCheckedChange={(v) => setPolicy({ ...policy, useLocalFirewall: v })}
                        />
                        <Text variant="secondary" size="xs">开启后，可以在合适的时候自动使用系统自带防火墙进行防御；建议在每个边缘节点都安装nftables以提升封禁性能。</Text>
                      </div>
                    </>
                  )
                })()}
                <Input
                  label="描述"
                  value={String(policy.description ?? '')}
                  onChange={(e) => setPolicy({ ...policy, description: e.target.value })}
                />
                {upgradeItems.length > 0 && (
                  <section className="flex flex-col gap-2 border-t border-kumo-line pt-4">
                    <Text variant="heading" as="h3">
                      可升级模板规则
                    </Text>
                    <div className="flex flex-wrap gap-1.5">
                      {upgradeItems.map((item) => (
                        <Badge key={item.name} variant={item.isOn ? 'success' : 'secondary'}>
                          {item.name}
                        </Badge>
                      ))}
                    </div>
                  </section>
                )}
                <div className="flex gap-2">
                  <Button variant="primary" loading={saving} onClick={savePolicy}>
                    保存
                  </Button>
                  {upgradeItems.length > 0 && (
                    <Button
                      variant="secondary"
                      loading={saving}
                      onClick={() =>
                        void (async () => {
                          setSaving(true)
                          setError('')
                          setNotice('')
                          try {
                            await api.post(`/servers/waf-policies/${policyId}/upgrade-template`)
                            setNotice('WAF 模板升级完成')
                            void load()
                          } catch (err) {
                            setError(err instanceof ApiError ? err.message : '升级模板失败')
                          } finally {
                            setSaving(false)
                          }
                        })()
                      }
                    >
                      升级模板
                    </Button>
                  )}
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
                  <div className="flex flex-wrap gap-2">
                    {clusters.map((c) => (
                      <Button key={c.id} variant="secondary" size="sm" onClick={() => navigate(`/clusters/${c.id}/settings/waf`)}>
                        {c.name}
                      </Button>
                    ))}
                  </div>
                )}
              </section>
              <details className="border-t border-kumo-line pt-5">
                <summary className="cursor-pointer text-sm text-kumo-subtle">原始策略配置</summary>
                <div className="mt-3">
                  <ConfigForm value={config} onChange={setConfig} fields={[]} />
                </div>
              </details>
            </>
          )}
        </div>
      )}

      {section === 'groups' && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Text variant="heading" size="lg" as="h2">
              分组规则
            </Text>
            <Button variant="secondary" size="sm" icon={PlusIcon} onClick={() => setGroupOpen(true)}>
              添加分组
            </Button>
          </div>
          {error && <ErrorBanner message={error} onRetry={load} />}
          {notice && <SuccessBanner message={notice} />}
          <Tabs className="w-fit max-w-full"
            variant="segmented"
            value={groupType}
            onValueChange={setGroupType}
            tabs={[
              { value: 'inbound', label: '入站规则' },
              { value: 'outbound', label: '出站规则' },
            ]}
          />
          {loading ? (
            <LoadingState />
          ) : filteredGroups.length === 0 ? (
            <EmptyState title="暂无规则分组" />
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>分组名称</Table.Head>
                  <Table.Head>规则集数量</Table.Head>
                  <Table.Head>状态</Table.Head>
                  <Table.Head className="w-32">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {filteredGroups.map((g, index) => (
                  <Table.Row
                    key={g.id}
                    className="cursor-pointer"
                    onClick={() =>
                      navigate(
                        serverContext
                          ? `/servers/${serverContext}/waf/groups/${g.id}`
                          : groupContext
                            ? `/servers/groups/${groupContext}/waf/groups/${g.id}`
                            : `/servers/components/waf/${policyId}/groups/${g.id}`,
                      )
                    }
                  >
                    <Table.Cell>
                      <div className="flex flex-col">
                        <Text size="sm">{g.name}</Text>
                        {g.description && (
                          <Text variant="secondary" size="xs">
                            {g.description}
                          </Text>
                        )}
                      </div>
                    </Table.Cell>
                    <Table.Cell>{g.countSets}</Table.Cell>
                    <Table.Cell onClick={(e) => e.stopPropagation()}>
                      <Switch checked={g.isOn} onCheckedChange={(v) => void toggleGroup(g, v)} />
                    </Table.Cell>
                    <Table.Cell onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" disabled={index === 0} onClick={() => void moveGroup(g.id, -1)}>
                          上移
                        </Button>
                        <Button variant="ghost" size="sm" disabled={index === filteredGroups.length - 1} onClick={() => void moveGroup(g.id, 1)}>
                          下移
                        </Button>
                        <IconActionButton
                          label="删除分组"
                          icon={TrashIcon}
                          disabled={g.isTemplate}
                          onClick={() => setDeleteGroup(g)}
                        />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </div>
      )}

      {section === 'ipadmin' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            IP管理
          </Text>
          {error && <ErrorBanner message={error} onRetry={load} />}
          {notice && <SuccessBanner message={notice} />}
          {loading ? (
            <LoadingState />
          ) : (
            <>
              <Tabs className="w-fit max-w-full"
                variant="underline"
                value={ipSection}
                onValueChange={(v) => navigate(`${ipBase}/${v}`)}
                tabs={[
                  { value: 'config', label: '入站配置' },
                  { value: 'regions', label: '国家/地区封禁' },
                  { value: 'provinces', label: '省份封禁' },
                  { value: 'providers', label: '运营商封禁' },
                  { value: 'lists', label: '公用名单' },
                  { value: 'test', label: 'IP检查' },
                ]}
              />
              {ipSection === 'test' && (
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  IP 状态测试
                </Text>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="flex flex-col gap-1">
                    <Input
                      label="IP地址"
                      placeholder="1.2.3.4"
                      value={testIP}
                      onChange={(e) => setTestIP(e.target.value)}
                      className="w-52"
                    />
                    <Text variant="secondary" size="xs">要检查的IP。</Text>
                  </div>
                  <Button variant="secondary" loading={saving} onClick={testIPStatus}>
                    测试
                  </Button>
                </div>
                {testResult && (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={testResult.isAllowed ? 'success' : 'error'}>
                        {testResult.isAllowed ? '允许访问' : '禁止访问'}
                      </Badge>
                      <Text variant="secondary" size="xs">
                        命中：{testResult.isFound ? '是' : '否'}
                        {testResult.error ? ` · ${String(testResult.error)}` : ''}
                      </Text>
                    </div>
                    {testResult.ipList ? (
                      <Text size="sm">
                        匹配名单：{String(parseObject(testResult.ipList).name ?? '')}
                        （{String(parseObject(testResult.ipList).type ?? '')}）
                        {testResult.ipItem ? (
                          <>
                            ，条目：{String(parseObject(testResult.ipItem).value || parseObject(testResult.ipItem).ipFrom || '')}
                            {parseObject(testResult.ipItem).reason ? `（${String(parseObject(testResult.ipItem).reason)}）` : ''}
                          </>
                        ) : null}
                      </Text>
                    ) : null}
                    {testResult.regionProvince ? (
                      <Text size="sm">命中省份封禁：{String(testResult.regionProvince)}</Text>
                    ) : null}
                    {testResult.regionCountry ? (
                      <Text size="sm">命中区域封禁：{String(testResult.regionCountry)}</Text>
                    ) : null}
                  </div>
                )}
              </section>
              )}
              {ipSection === 'lists' && (
              <section className="flex flex-col gap-4 border-t border-kumo-line pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Text variant="heading" as="h3">
                    策略私有的 IP名单
                  </Text>
                  <div className="flex gap-2">
                    <Button variant="secondary" size="sm" icon={PlusIcon} onClick={openPrivateAdd}>
                      添加 IP
                    </Button>
                  </div>
                </div>
                <Tabs
                  className="w-fit max-w-full"
                  variant="segmented"
                  value={privateType}
                  onValueChange={setPrivateType}
                  tabs={[
                    { value: 'white', label: '白名单' },
                    { value: 'black', label: '黑名单' },
                    { value: 'grey', label: '灰名单' },
                  ]}
                />
                {privateItems.length === 0 ? (
                  <Text variant="secondary" size="sm">
                    暂无 IP条目
                  </Text>
                ) : (
                  <Table>
                    <Table.Header>
                      <Table.Row>
                        <Table.Head>IP</Table.Head>
                        <Table.Head>级别</Table.Head>
                        <Table.Head>过期时间</Table.Head>
                        <Table.Head>备注</Table.Head>
                        <Table.Head className="w-24">操作</Table.Head>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {privateItems.map((item) => (
                        <Table.Row key={item.id}>
                          <Table.Cell>{item.value || item.ipFrom}</Table.Cell>
                          <Table.Cell>{item.eventLevel || '-'}</Table.Cell>
                          <Table.Cell>
                            {item.expiredAt ? new Date(item.expiredAt * 1000).toLocaleString('zh-CN', { hour12: false }) : '不过期'}
                          </Table.Cell>
                          <Table.Cell>{item.reason || '-'}</Table.Cell>
                          <Table.Cell>
                            <div className="flex gap-1">
                              <IconActionButton label="修改 IP" icon={PencilSimpleIcon} onClick={() => openPrivateEdit(item)} />
                              <IconActionButton label="删除 IP" icon={TrashIcon} onClick={() => setPrivateDeleteTarget(item)} />
                            </div>
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table>
                )}
                <Text variant="heading" as="h3">
                  绑定公用 IP名单
                </Text>
                <Tabs className="w-fit max-w-full"
                  variant="segmented"
                  value={publicListType}
                  onValueChange={setPublicListType}
                  tabs={[
                    { value: 'black', label: '黑名单' },
                    { value: 'white', label: '白名单' },
                    { value: 'grey', label: '灰名单' },
                  ]}
                />
                {publicListsLoading ? (
                  <LoadingState />
                ) : publicLists.length === 0 ? (
                  <Text variant="secondary" size="sm">
                    暂无公用 IP名单
                  </Text>
                ) : (
                  <Table>
                    <Table.Header>
                      <Table.Row>
                        <Table.Head>名单名称</Table.Head>
                        <Table.Head>描述</Table.Head>
                        <Table.Head>IP 数量</Table.Head>
                        <Table.Head>状态</Table.Head>
                        <Table.Head className="w-24">操作</Table.Head>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {publicLists.map((list) => (
                        <Table.Row key={list.id}>
                          <Table.Cell>{list.name}</Table.Cell>
                          <Table.Cell>{list.description || '-'}</Table.Cell>
                          <Table.Cell>{list.countItems}</Table.Cell>
                          <Table.Cell>
                            <Badge variant={list.isSelected ? 'success' : 'secondary'}>
                              {list.isSelected ? '已绑定' : '未绑定'}
                            </Badge>
                          </Table.Cell>
                          <Table.Cell>
                            {list.isSelected ? (
                              <Button variant="ghost" size="sm" disabled={saving} onClick={() => void unbindPublicList(list.id)}>
                                解绑
                              </Button>
                            ) : (
                              <Button variant="secondary" size="sm" disabled={saving} onClick={() => void bindPublicList(list.id)}>
                                绑定
                              </Button>
                            )}
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table>
                )}
              </section>
              )}
              {ipSection === 'regions' && (
                <section className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
                  <Switch
                    label="启用国家/地区限制"
                    checked={regionCfg.isOn !== false}
                    onCheckedChange={(v) => updateRegion({ isOn: v })}
                  />
                  <div className="flex flex-col gap-1">
                    <Switch
                      label="允许搜索引擎"
                      checked={Boolean(regionCfg.allowSearchEngine)}
                      onCheckedChange={(v) => updateRegion({ allowSearchEngine: v })}
                    />
                    <Text variant="secondary" size="xs">选中后，表示如果请求来自常见搜索引擎的IP，则不受区域限制。</Text>
                  </div>
                  <OptionSelector
                    kind="countries"
                    label="仅允许的国家/地区"
                    value={Array.isArray(regionCfg.allowCountryIds) ? regionCfg.allowCountryIds.map(Number) : []}
                    onChange={(next) => updateRegion({ allowCountryIds: next })}
                  />
                  <div className="flex flex-col gap-1">
                    <OptionSelector
                      kind="countries"
                      label="仅封禁的国家/地区"
                      value={Array.isArray(regionCfg.denyCountryIds) ? regionCfg.denyCountryIds.map(Number) : []}
                      onChange={(next) => updateRegion({ denyCountryIds: next })}
                    />
                    {Array.isArray(regionCfg.allowCountryIds) && regionCfg.allowCountryIds.length > 0 && (
                      <Text variant="secondary" size="xs">由于你已设置"仅允许的区域"，所以不需要再设置封禁区域。</Text>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <Textarea
                      label="国家/地区封禁提示 HTML"
                      rows={4}
                      value={String(regionCfg.countryHTML ?? '')}
                      onChange={(e) => updateRegion({ countryHTML: e.target.value })}
                    />
                    <Text variant="secondary" size="xs">当客户端所在区域被封禁时提示页面的HTML内容；不填则表示使用默认的提示内容；支持请求变量。</Text>
                  </div>
                  <div>
                    <Button variant="primary" loading={saving} onClick={saveIPAdmin}>
                      保存
                    </Button>
                  </div>
                </section>
              )}
              {ipSection === 'provinces' && (
                <section className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
                  <OptionSelector
                    kind="provinces"
                    label="仅允许的省份"
                    value={Array.isArray(regionCfg.allowProvinceIds) ? regionCfg.allowProvinceIds.map(Number) : []}
                    onChange={(next) => updateRegion({ allowProvinceIds: next })}
                  />
                  <div className="flex flex-col gap-1">
                    <OptionSelector
                      kind="provinces"
                      label="仅封禁的省份"
                      value={Array.isArray(regionCfg.denyProvinceIds) ? regionCfg.denyProvinceIds.map(Number) : []}
                      onChange={(next) => updateRegion({ denyProvinceIds: next })}
                    />
                    {Array.isArray(regionCfg.allowProvinceIds) && regionCfg.allowProvinceIds.length > 0 && (
                      <Text variant="secondary" size="xs">由于你已设置"仅允许的省份"，所以不需要再设置封禁省份。</Text>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <Textarea
                      label="省份限定的 URL 规则（每行 type|pattern）"
                      rows={2}
                      value={(Array.isArray(regionCfg.provinceOnlyURLPatterns) ? (regionCfg.provinceOnlyURLPatterns as JsonObject[]) : [])
                        .map((p) => `${String(p.type || 'wildcard')}|${String(p.pattern || '')}`)
                        .join('\n')}
                      onChange={(e) =>
                        updateRegion({
                          provinceOnlyURLPatterns: e.target.value
                            .split('\n')
                            .map((line) => line.trim())
                            .filter(Boolean)
                            .map((line) => {
                              const [type, ...rest] = line.split('|')
                              return { type: type || 'wildcard', pattern: rest.join('|') }
                            }),
                        })
                      }
                    />
                    <Text variant="secondary" size="xs">只对这些URL做限制。</Text>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Textarea
                      label="省份封禁提示 HTML"
                      rows={4}
                      value={String(regionCfg.provinceHTML ?? '')}
                      onChange={(e) => updateRegion({ provinceHTML: e.target.value })}
                    />
                    <Text variant="secondary" size="xs">当客户端所在省份被封禁时提示页面的HTML内容；不填则表示使用默认的提示内容；支持请求变量。</Text>
                  </div>
                  <div>
                    <Button variant="primary" loading={saving} onClick={saveIPAdmin}>
                      保存
                    </Button>
                  </div>
                </section>
              )}
              {ipSection === 'providers' && (
                <section className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
                  <OptionSelector
                    kind="providers"
                    label="仅允许的运营商"
                    value={Array.isArray(regionCfg.allowProviderIds) ? regionCfg.allowProviderIds.map(Number) : []}
                    onChange={(next) => updateRegion({ allowProviderIds: next })}
                  />
                  <div className="flex flex-col gap-1">
                    <OptionSelector
                      kind="providers"
                      label="仅封禁的运营商"
                      value={Array.isArray(regionCfg.denyProviderIds) ? regionCfg.denyProviderIds.map(Number) : []}
                      onChange={(next) => updateRegion({ denyProviderIds: next })}
                    />
                    {Array.isArray(regionCfg.allowProviderIds) && regionCfg.allowProviderIds.length > 0 && (
                      <Text variant="secondary" size="xs">由于你已设置"仅允许的运营商"，所以不需要再设置封禁运营商。</Text>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <Textarea
                      label="运营商封禁提示 HTML"
                      rows={4}
                      value={String(regionCfg.providerHTML ?? '')}
                      onChange={(e) => updateRegion({ providerHTML: e.target.value })}
                    />
                    <Text variant="secondary" size="xs">当客户端所在运营商被封禁时提示页面的HTML内容；不填则表示使用默认的提示内容；支持请求变量。</Text>
                  </div>
                  <div>
                    <Button variant="primary" loading={saving} onClick={saveIPAdmin}>
                      保存
                    </Button>
                  </div>
                </section>
              )}
              {ipSection === 'config' && (
              <section className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  入站 IP 规则配置
                </Text>
                <Switch
                  label="启用入站规则"
                  checked={ipInbound.isOn !== false}
                  onCheckedChange={(v) => setIpInbound({ ...ipInbound, isOn: v })}
                />
                {(['whiteListRef', 'blackListRef', 'greyListRef'] as const).map((refKey) => {
                  const ref = parseObject(ipInbound[refKey])
                  const labels: Record<string, string> = {
                    whiteListRef: '启用策略私有白名单',
                    blackListRef: '启用策略私有黑名单',
                    greyListRef: '启用策略私有灰名单',
                  }
                  return (
                    <Switch
                      key={refKey}
                      label={labels[refKey]}
                      checked={ref.isOn !== false && ref.isOn !== undefined}
                      onCheckedChange={(v) => setIpInbound({ ...ipInbound, [refKey]: { ...ref, isOn: v } })}
                    />
                  )
                })}
                <div className="flex flex-col gap-2">
                  <Text size="sm">入站规则分组</Text>
                  {(() => {
                    const refs = Array.isArray(ipInbound.groupRefs) ? (ipInbound.groupRefs as JsonObject[]) : []
                    const groups = Array.isArray(ipInbound.groups) ? (ipInbound.groups as JsonObject[]) : []
                    const groupName = (id: number) => String(groups.find((g) => Number(g.id) === id)?.name || `#${id}`)
                    if (refs.length === 0) {
                      return (
                        <Text variant="secondary" size="xs">
                          暂未绑定入站规则分组
                        </Text>
                      )
                    }
                    return refs.map((ref, index) => (
                      <Switch
                        key={`${String(ref.groupId)}-${index}`}
                        label={groupName(Number(ref.groupId))}
                        checked={ref.isOn !== false}
                        onCheckedChange={(v) =>
                          setIpInbound({
                            ...ipInbound,
                            groupRefs: refs.map((item, i) => (i === index ? { ...item, isOn: v } : item)),
                          })
                        }
                      />
                    ))
                  })()}
                </div>
                <div>
                  <Button variant="primary" loading={saving} onClick={saveIPAdmin}>
                    保存
                  </Button>
                </div>
              </section>
              )}
            </>
          )}
        </div>
      )}

      {section === 'logs' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            拦截日志
          </Text>
          {error && <ErrorBanner message={error} onRetry={loadWAFLogs} />}
          <form
            className="flex flex-wrap items-end gap-2 border-t border-kumo-line pt-5"
            onSubmit={(e) => {
              e.preventDefault()
              void loadWAFLogs()
            }}
          >
            <Input label="日期" type="date" value={logDay} onChange={(e) => setLogDay(e.target.value)} className="w-40" />
            <Select
              label="规则分组"
              value={logGroupId}
              onValueChange={(v) => setLogGroupId(String(v ?? '0'))}
              items={[{ value: '0', label: '全部分组' }, ...groups.map((g) => ({ value: String(g.id), label: g.name }))]}
            />
            <Input
              label="分区"
              placeholder="分区 ID"
              value={logPartition}
              onChange={(e) => setLogPartition(e.target.value)}
              className="w-32"
            />
            <Button type="submit" variant="primary" loading={logLoading}>
              查询日志
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                navigate(serverContext ? `/servers/${serverContext}/logs?hasWAF=1` : '/servers/logs?hasWAF=1')
              }
            >
              打开完整访问日志
            </Button>
          </form>
          {logLoading ? (
            <LoadingState />
          ) : logItems.length === 0 ? (
            <EmptyState title="暂无 WAF日志，点击查询" />
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>状态</Table.Head>
                  <Table.Head>客户端 IP</Table.Head>
                  <Table.Head>请求</Table.Head>
                  <Table.Head>WAF 规则</Table.Head>
                  <Table.Head>时间</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {logItems.map((item) => (
                  <Table.Row key={String(item.requestId ?? '')}>
                    <Table.Cell>
                      <Badge variant={Number(item.status) >= 400 ? 'error' : 'beta'}>{String(item.status ?? '')}</Badge>
                    </Table.Cell>
                    <Table.Cell>{String(item.remoteAddr ?? '')}</Table.Cell>
                    <Table.Cell>
                      <Text size="xs">
                        {String(item.requestMethod ?? '')} {String(item.host ?? '')}
                        {String(item.requestURI ?? '')}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {[item.firewallPolicyId ? `策略 #${String(item.firewallPolicyId)}` : '', item.firewallRuleGroupId ? `分组 #${String(item.firewallRuleGroupId)}` : '', item.firewallRuleSetId ? `规则集 #${String(item.firewallRuleSetId)}` : '', item.firewallRuleId ? `规则 #${String(item.firewallRuleId)}` : '']
                          .filter(Boolean)
                          .join(' / ') || '-'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {String(item.timeLocal ?? '')}
                      </Text>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </div>
      )}

      {section === 'transfer' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            导入 / 导出
          </Text>
          {error && <ErrorBanner message={error} onRetry={load} />}
          {notice && <SuccessBanner message={notice} />}
          {loading ? (
            <LoadingState />
          ) : (
            <>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  导出配置
                </Text>
                {(() => {
                  const inboundGroups = Array.isArray(parseObject(config.inbound).groups)
                    ? (parseObject(config.inbound).groups as JsonObject[])
                    : []
                  const outboundGroups = Array.isArray(parseObject(config.outbound).groups)
                    ? (parseObject(config.outbound).groups as JsonObject[])
                    : []
                  return (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="flex flex-col gap-2">
                        <Text size="sm">入站规则组</Text>
                        {inboundGroups.map((g) => (
                          <label key={String(g.id)} className="flex items-center gap-2">
                            <Checkbox
                              aria-label={`导出入站 ${String(g.name ?? '')}`}
                              checked={exportInboundIds.length === 0 || exportInboundIds.includes(Number(g.id))}
                              onCheckedChange={(checked) =>
                                setExportInboundIds((prev) => {
                                  const all = inboundGroups.map((item) => Number(item.id))
                                  const base = prev.length === 0 ? all : prev
                                  const id = Number(g.id)
                                  return checked === true ? [...new Set([...base, id])] : base.filter((item) => item !== id)
                                })
                              }
                            />
                            <Text size="sm">{String(g.name ?? '')}</Text>
                          </label>
                        ))}
                      </div>
                      <div className="flex flex-col gap-2">
                        <Text size="sm">出站规则组</Text>
                        {outboundGroups.map((g) => (
                          <label key={String(g.id)} className="flex items-center gap-2">
                            <Checkbox
                              aria-label={`导出出站 ${String(g.name ?? '')}`}
                              checked={exportOutboundIds.length === 0 || exportOutboundIds.includes(Number(g.id))}
                              onCheckedChange={(checked) =>
                                setExportOutboundIds((prev) => {
                                  const all = outboundGroups.map((item) => Number(item.id))
                                  const base = prev.length === 0 ? all : prev
                                  const id = Number(g.id)
                                  return checked === true ? [...new Set([...base, id])] : base.filter((item) => item !== id)
                                })
                              }
                            />
                            <Text size="sm">{String(g.name ?? '')}</Text>
                          </label>
                        ))}
                      </div>
                    </div>
                  )
                })()}
                <div>
                  <Button variant="primary" onClick={downloadExport}>
                    下载导出文件
                  </Button>
                </div>
                <Textarea aria-label="导出配置" rows={12} value={exportText} readOnly />
              </section>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  导入配置
                </Text>
                <FileDropTextarea
                  label="选择 .json 文件或粘贴策略 JSON 配置"
                  rows={10}
                  accept=".json"
                  placeholder="粘贴策略 JSON 配置"
                  value={importText}
                  onChange={setImportText}
                />
                <div>
                  <Button variant="primary" loading={saving} onClick={importPolicy}>
                    导入配置
                  </Button>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {section !== 'overview' && section !== 'groups' && section !== 'ipadmin' && section !== 'logs' && section !== 'transfer' && (
        <div className="flex flex-col gap-3">
          <Text variant="heading" size="lg" as="h2">
            未找到页面
          </Text>
          <Button variant="secondary" onClick={() => navigate(`/servers/components/waf/${policyId}`)}>
            返回概述
          </Button>
        </div>
      )}

      <FormDialog
        open={groupOpen}
        onOpenChange={setGroupOpen}
        title={`添加${groupType === 'inbound' ? '入站' : '出站'}分组`}
        loading={saving}
        onSubmit={createGroup}
      >
        <div className="flex flex-col gap-1">
          <Input label="分组名称 *" value={groupName} onChange={(e) => setGroupName(e.target.value)} />
          <Text variant="secondary" size="xs">给分组起一个容易识别的名称。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Input label="代号" value={groupCode} onChange={(e) => setGroupCode(e.target.value)} />
          <Text variant="secondary" size="xs">可选项，在导入时可以合并相同代号的分组。</Text>
        </div>
        <Input label="描述" value={groupDescription} onChange={(e) => setGroupDescription(e.target.value)} />
        <Switch label="启用分组" checked={groupOn} onCheckedChange={setGroupOn} />
      </FormDialog>
      <ConfirmDialog
        open={deleteGroup !== null}
        onOpenChange={(open) => !open && setDeleteGroup(null)}
        title="删除分组"
        description={`确定要删除分组「${deleteGroup?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={removeGroup}
      />
      <FormDialog
        open={privateDialogOpen}
        onOpenChange={setPrivateDialogOpen}
        title={privateEditing ? '修改策略 IP' : '添加策略 IP'}
        loading={saving}
        onSubmit={savePrivateItem}
      >
        <div className="flex flex-col gap-1">
          <Input label="IP地址 / CIDR *" placeholder="1.2.3.4" value={privateValue} onChange={(e) => setPrivateValue(e.target.value)} />
          <Text variant="secondary" size="xs">支持IPv4和IPv6；支持三种格式：单个IP（比如192.168.1.100）、IP范围（比如192.168.1.1-192.168.1.255）、CIDR（比如192.168.1.1/24）。</Text>
        </div>
        <Input label="备注" value={privateReason} onChange={(e) => setPrivateReason(e.target.value)} />
        <div className="flex flex-col gap-1">
          <Select
            label="事件级别"
            value={privateEventLevel}
            onValueChange={(v) => setPrivateEventLevel(String(v ?? ''))}
            items={[
              { value: '', label: '默认级别' },
              { value: 'debug', label: '调试' },
              { value: 'notice', label: '通知' },
              { value: 'warning', label: '警告' },
              { value: 'error', label: '错误' },
              { value: 'critical', label: '严重' },
              { value: 'fatal', label: '致命' },
            ]}
          />
          <Text variant="secondary" size="xs">
            {privateEventLevel === 'debug'
              ? '仅作为调试用途'
              : privateEventLevel === 'notice'
                ? '需要通知的事件'
                : privateEventLevel === 'warning'
                  ? '需要警告的事件'
                  : privateEventLevel === 'error'
                    ? '发生系统错误的事件'
                    : privateEventLevel === 'critical'
                      ? '性质较为严重的事件'
                      : privateEventLevel === 'fatal'
                        ? '对系统有重大影响的事件'
                        : ''}
          </Text>
        </div>
        <div className="flex flex-col gap-1">
          <DateTimeInput label="过期时间" value={privateExpiredAt} onChange={setPrivateExpiredAt} />
          <Text variant="secondary" size="xs">在加入名单某一段时间后会失效，留空表示永久有效。</Text>
        </div>
      </FormDialog>
      <ConfirmDialog
        open={privateDeleteTarget !== null}
        onOpenChange={(open) => !open && setPrivateDeleteTarget(null)}
        title="删除策略 IP"
        description={`确定要删除 IP「${privateDeleteTarget?.value || privateDeleteTarget?.ipFrom || ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={removePrivateItem}
      />
    </DetailPageFrame>
  )
}
