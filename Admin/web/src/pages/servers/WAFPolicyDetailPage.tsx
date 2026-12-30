import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import { DetailPageFrame, DetailSidebar, type SideNavGroup } from '@/components/DetailSidebar'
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
        { label: '概述', to: base, end: true },
        { label: '分组规则', to: `${base}/groups` },
        { label: 'IP 管理', to: `${base}/ipadmin` },
        { label: '日志', to: `${base}/logs` },
        { label: '导入 / 导出', to: `${base}/transfer` },
      ],
    },
    ...(serverContext
      ? [
          {
            title: '网站 IP 名单',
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
          ? { label: '返回 WAF 设置', to: `/servers/${serverContext}/settings/waf`, end: true }
          : { label: '返回 WAF 策略', to: '/servers/components/waf', end: true },
      ],
    },
  ]
  return (
    <DetailSidebar
      backTo={serverContext ? `/servers/${serverContext}/settings/waf` : '/servers/components/waf'}
      backLabel={serverContext ? '返回 WAF 设置' : '返回 WAF 策略'}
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
        const data = await api.get<{ policy?: JsonObject; config?: JsonObject; clusters?: { id: number; name: string }[] }>(
          `/servers/waf-policies/${policyId}`,
        )
        setPolicy(parseObject(data.policy))
        setConfig(parseObject(data.config))
        setClusters(data.clusters ?? [])
      } else if (section === 'groups') {
        const data = await api.get<{ items?: WAFGroup[] }>(`/servers/waf-policies/${policyId}/groups`)
        setGroups(data.items ?? [])
      } else if (section === 'ipadmin') {
        const data = await api.get<{ inbound?: JsonObject }>(`/servers/waf-policies/${policyId}/ipadmin`)
        setIpInbound(parseObject(data.inbound))
      } else if (section === 'transfer') {
        const data = await api.get<{ config?: JsonObject }>(`/servers/waf-policies/${policyId}/export`)
        setExportText(JSON.stringify(data.config ?? {}, null, 2))
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 WAF 策略失败')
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
      setError(err instanceof ApiError ? err.message : '加载公用 IP 名单失败')
    } finally {
      setPublicListsLoading(false)
    }
  }, [policyId, publicListType])

  useEffect(() => {
    if (section === 'ipadmin') {
      void loadPublicLists()
    }
  }, [section, loadPublicLists])

  async function bindPublicList(listId: number) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/servers/waf-policies/${policyId}/ipadmin/public-lists`, { listId })
      setNotice('公用 IP 名单已绑定')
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
      setNotice('公用 IP 名单已解绑')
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

  const title = String(policy.name || `WAF 策略 #${policyId}`)
  const ipBase = serverContext
    ? `/servers/${serverContext}/waf/ipadmin`
    : groupContext
      ? `/servers/groups/${groupContext}/waf/ipadmin`
      : `/servers/components/waf/${policyId}/ipadmin`
  const regionCfg = parseObject(ipInbound.region)
  const idsToText = (v: unknown) => (Array.isArray(v) ? v.map((item) => String(item)).join(', ') : '')
  const textToIds = (v: string) =>
    v
      .split(/[\s,]+/)
      .map((item) => Number(item))
      .filter((n) => Number.isFinite(n) && n > 0)
  const updateRegion = (patch: JsonObject) => {
    setIpInbound({ ...ipInbound, region: { ...regionCfg, ...patch } })
  }

  async function savePolicy() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/waf-policies/${policyId}`, policy)
      setNotice('WAF 策略已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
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
      setNotice('IP 管理配置已保存')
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
      setNotice('WAF 策略配置已导入')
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
            subtitle="WAF 策略"
            groups={[
              {
                title: '分组 WAF',
                items: [
                  { label: '规则分组', to: `/servers/groups/${groupContext}/waf/groups` },
                  { label: 'IP 管理', to: `/servers/groups/${groupContext}/waf/ipadmin` },
                ],
              },
              {
                title: '其他',
                items: [
                  { label: 'WAF 设置', to: `/servers/groups/${groupContext}/settings/waf` },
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
            WAF 策略概述
          </Text>
          {error && <ErrorBanner message={error} onRetry={load} />}
          {notice && <SuccessBanner message={notice} />}
          {loading ? (
            <LoadingState />
          ) : (
            <>
              <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
                <Input label="策略名称" value={String(policy.name ?? '')} onChange={(e) => setPolicy({ ...policy, name: e.target.value })} />
                <Input
                  label="描述"
                  value={String(policy.description ?? '')}
                  onChange={(e) => setPolicy({ ...policy, description: e.target.value })}
                />
                <Switch label="启用策略" checked={Boolean(policy.isOn)} onCheckedChange={(v) => setPolicy({ ...policy, isOn: v })} />
                <Switch
                  label="使用本机防火墙"
                  checked={Boolean(policy.useLocalFirewall)}
                  onCheckedChange={(v) => setPolicy({ ...policy, useLocalFirewall: v })}
                />
                <div className="flex gap-2">
                  <Button variant="primary" loading={saving} onClick={savePolicy}>
                    保存策略
                  </Button>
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
            IP 管理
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
                  { value: 'regions', label: '国家/地区' },
                  { value: 'provinces', label: '省份' },
                  { value: 'providers', label: '运营商' },
                  { value: 'lists', label: '公用名单' },
                  { value: 'test', label: 'IP 检查' },
                ]}
              />
              {ipSection === 'test' && (
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  IP 状态测试
                </Text>
                <div className="flex flex-wrap items-end gap-2">
                  <Input
                    label="IP 地址"
                    placeholder="1.2.3.4"
                    value={testIP}
                    onChange={(e) => setTestIP(e.target.value)}
                    className="w-52"
                  />
                  <Button variant="secondary" loading={saving} onClick={testIPStatus}>
                    测试
                  </Button>
                </div>
                {testResult && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={testResult.isAllowed ? 'success' : 'error'}>
                      {testResult.isAllowed ? '允许访问' : '禁止访问'}
                    </Badge>
                    <Text variant="secondary" size="xs">
                      命中：{testResult.isFound ? '是' : '否'}
                      {testResult.error ? ` · ${String(testResult.error)}` : ''}
                      {testResult.regionCountry ? ` · ${String(testResult.regionCountry)}` : ''}
                    </Text>
                  </div>
                )}
              </section>
              )}
              {ipSection === 'lists' && (
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  绑定公用 IP 名单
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
                    暂无公用 IP 名单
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
                  <Switch
                    label="允许搜索引擎"
                    checked={Boolean(regionCfg.allowSearchEngine)}
                    onCheckedChange={(v) => updateRegion({ allowSearchEngine: v })}
                  />
                  <Textarea
                    label="仅允许的国家/地区 ID（逗号或换行分隔）"
                    rows={2}
                    value={idsToText(regionCfg.allowCountryIds)}
                    onChange={(e) => updateRegion({ allowCountryIds: textToIds(e.target.value) })}
                  />
                  <Textarea
                    label="仅封禁的国家/地区 ID（逗号或换行分隔）"
                    rows={2}
                    value={idsToText(regionCfg.denyCountryIds)}
                    onChange={(e) => updateRegion({ denyCountryIds: textToIds(e.target.value) })}
                  />
                  <Textarea
                    label="国家/地区封禁提示 HTML"
                    rows={4}
                    value={String(regionCfg.countryHTML ?? '')}
                    onChange={(e) => updateRegion({ countryHTML: e.target.value })}
                  />
                  <div>
                    <Button variant="primary" loading={saving} onClick={saveIPAdmin}>
                      保存设置
                    </Button>
                  </div>
                </section>
              )}
              {ipSection === 'provinces' && (
                <section className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
                  <Textarea
                    label="仅允许的省份 ID（逗号或换行分隔）"
                    rows={2}
                    value={idsToText(regionCfg.allowProvinceIds)}
                    onChange={(e) => updateRegion({ allowProvinceIds: textToIds(e.target.value) })}
                  />
                  <Textarea
                    label="仅封禁的省份 ID（逗号或换行分隔）"
                    rows={2}
                    value={idsToText(regionCfg.denyProvinceIds)}
                    onChange={(e) => updateRegion({ denyProvinceIds: textToIds(e.target.value) })}
                  />
                  <Textarea
                    label="省份封禁提示 HTML"
                    rows={4}
                    value={String(regionCfg.provinceHTML ?? '')}
                    onChange={(e) => updateRegion({ provinceHTML: e.target.value })}
                  />
                  <div>
                    <Button variant="primary" loading={saving} onClick={saveIPAdmin}>
                      保存设置
                    </Button>
                  </div>
                </section>
              )}
              {ipSection === 'providers' && (
                <section className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
                  <Textarea
                    label="仅允许的运营商 ID（逗号或换行分隔）"
                    rows={2}
                    value={idsToText(regionCfg.allowProviderIds)}
                    onChange={(e) => updateRegion({ allowProviderIds: textToIds(e.target.value) })}
                  />
                  <Textarea
                    label="仅封禁的运营商 ID（逗号或换行分隔）"
                    rows={2}
                    value={idsToText(regionCfg.denyProviderIds)}
                    onChange={(e) => updateRegion({ denyProviderIds: textToIds(e.target.value) })}
                  />
                  <Textarea
                    label="运营商封禁提示 HTML"
                    rows={4}
                    value={String(regionCfg.providerHTML ?? '')}
                    onChange={(e) => updateRegion({ providerHTML: e.target.value })}
                  />
                  <div>
                    <Button variant="primary" loading={saving} onClick={saveIPAdmin}>
                      保存设置
                    </Button>
                  </div>
                </section>
              )}
              {ipSection === 'config' && (
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  入站 IP 规则配置
                </Text>
                <ConfigForm value={ipInbound} onChange={setIpInbound} fields={[]} jsonRows={14} />
                <div>
                  <Button variant="primary" loading={saving} onClick={saveIPAdmin}>
                    保存配置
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
            WAF 日志
          </Text>
          <Text variant="secondary" size="sm">
            通过访问日志筛选被 WAF 拦截的请求
          </Text>
          <div className="border-t border-kumo-line pt-5">
            <Button variant="primary" onClick={() => navigate(serverContext ? `/servers/${serverContext}/logs?hasWAF=1` : '/servers/logs?hasWAF=1')}>
              打开访问日志
            </Button>
          </div>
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
                <Textarea aria-label="导出配置" rows={12} value={exportText} readOnly />
              </section>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  导入配置
                </Text>
                <Textarea
                  aria-label="导入配置"
                  rows={10}
                  placeholder="粘贴策略 JSON 配置"
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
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
        <Input label="分组名称 *" value={groupName} onChange={(e) => setGroupName(e.target.value)} />
        <Input label="代号" value={groupCode} onChange={(e) => setGroupCode(e.target.value)} />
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
    </DetailPageFrame>
  )
}
