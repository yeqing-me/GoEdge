import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon, Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  PageHeader,
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

interface SetEntry {
  id: number
  isOn: boolean
  config: JsonObject
}

interface RuleForm {
  prefix: string
  checkpointParam: string
  operator: string
  value: string
  description: string
  isCaseInsensitive: boolean
  isOn: boolean
  paramFiltersText: string
  checkpointOptionsText: string
}

interface CheckpointOption {
  prefix: string
  name: string
  description: string
  isRequest: boolean
  hasParams: boolean
  params?: { name: string; code: string }[]
  isComposed: boolean
  dataType?: string
}

const EMPTY_RULE: RuleForm = {
  prefix: 'remoteAddr',
  checkpointParam: '',
  operator: 'eq',
  value: '',
  description: '',
  isCaseInsensitive: false,
  isOn: true,
  paramFiltersText: '[]',
  checkpointOptionsText: '{}',
}

const ACTION_OPTIONS = [
  { value: 'block', label: '阻止' },
  { value: 'page', label: '显示网页' },
  { value: 'captcha', label: 'Captcha 人机识别' },
  { value: 'js_cookie', label: 'JS Cookie 验证' },
  { value: 'record_ip', label: '记录 IP' },
  { value: 'redirect', label: '跳转' },
  { value: 'allow', label: '允许通过' },
  { value: 'log', label: '允许并记录日志' },
  { value: 'tag', label: '标签' },
  { value: 'notify', label: '告警' },
  { value: 'get_302', label: 'GET 302' },
  { value: 'post_307', label: 'POST 307' },
  { value: 'go_group', label: '跳到下一个规则分组' },
  { value: 'go_set', label: '跳到下一个规则集' },
]

export function WAFGroupDetailPage({
  policyIdOverride,
  groupIdOverride,
  backToOverride,
}: {
  policyIdOverride?: string
  groupIdOverride?: string
  backToOverride?: string
} = {}) {
  const params = useParams()
  const policyId = policyIdOverride || params.policyId || ''
  const groupId = groupIdOverride || params.groupId || ''
  const backTo = backToOverride || `/servers/components/waf/${policyId}/groups`
  const navigate = useNavigate()
  const [group, setGroup] = useState<JsonObject>({})
  const [sets, setSets] = useState<SetEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [setConfig, setSetConfig] = useState<JsonObject>({})
  const [deleteTarget, setDeleteTarget] = useState<SetEntry | null>(null)

  const [groupDialogOpen, setGroupDialogOpen] = useState(false)
  const [groupName, setGroupName] = useState('')
  const [groupCode, setGroupCode] = useState('')
  const [groupDescription, setGroupDescription] = useState('')
  const [groupOn, setGroupOn] = useState(true)

  const [operatorOptions, setOperatorOptions] = useState<{ value: string; label: string }[]>([
    { value: 'eq', label: '等于' },
    { value: 'match', label: '正则匹配' },
    { value: 'not match', label: '正则不匹配' },
    { value: 'contains', label: '包含' },
  ])
  const [checkpoints, setCheckpoints] = useState<CheckpointOption[]>([])
  const [geoOptions, setGeoOptions] = useState<Record<string, { id: number; name: string }[]>>({})
  const [ruleFormOpen, setRuleFormOpen] = useState(false)
  const [editingRuleIndex, setEditingRuleIndex] = useState<number | null>(null)
  const [ruleForm, setRuleForm] = useState<RuleForm>(EMPTY_RULE)
  const [regexpTestBody, setRegexpTestBody] = useState('')
  const [regexpTestResult, setRegexpTestResult] = useState('')
  const [actionFormOpen, setActionFormOpen] = useState(false)
  const [editingActionIndex, setEditingActionIndex] = useState<number | null>(null)
  const [actionCode, setActionCode] = useState('block')
  const [actionOptions, setActionOptions] = useState<JsonObject>({})
  const [useCode, setUseCode] = useState(false)
  const [setCodeText, setSetCodeText] = useState('{}')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<{ group?: JsonObject; sets?: SetEntry[] }>(
        `/servers/waf-policies/${policyId}/groups/${groupId}`,
      )
      setGroup(parseObject(data.group))
      setSets(data.sets ?? [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载分组失败')
    } finally {
      setLoading(false)
    }
  }, [policyId, groupId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    api
      .get<{ operators?: { code: string; name: string }[]; checkpoints?: CheckpointOption[] }>(
        '/servers/waf-policies/rule-options',
      )
      .then((data) => {
        if (Array.isArray(data.operators) && data.operators.length > 0) {
          setOperatorOptions(data.operators.map((item) => ({ value: item.code, label: item.name })))
        }
        if (Array.isArray(data.checkpoints)) {
          setCheckpoints(data.checkpoints)
        }
      })
      .catch(() => {})
    for (const kind of ['countries', 'provinces', 'cities', 'providers']) {
      api
        .get<{ items?: { id: number; name: string }[] }>(`/ui/options/${kind}`)
        .then((res) => setGeoOptions((prev) => ({ ...prev, [kind]: res.items ?? [] })))
        .catch(() => {})
    }
  }, [])

  async function toggleGroup(isOn: boolean) {
    try {
      await api.put(`/servers/waf-policies/${policyId}/groups/${groupId}/on`, { isOn })
      setGroup((prev) => ({ ...prev, isOn }))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    }
  }

  function openGroupEdit() {
    setGroupName(String(group.name ?? ''))
    setGroupCode(String(group.code ?? ''))
    setGroupDescription(String(group.description ?? ''))
    setGroupOn(group.isOn !== false)
    setGroupDialogOpen(true)
  }

  async function saveGroup() {
    setSaving(true)
    setError('')
    try {
      await api.put(`/servers/waf-policies/${policyId}/groups/${groupId}`, {
        name: groupName,
        code: groupCode,
        description: groupDescription,
        isOn: groupOn,
      })
      setGroupDialogOpen(false)
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存分组失败')
    } finally {
      setSaving(false)
    }
  }

  async function moveSet(index: number, delta: number) {
    const target = index + delta
    if (target < 0 || target >= sets.length) return
    const next = [...sets]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    setSets(next)
    try {
      await api.post(`/servers/waf-policies/${policyId}/groups/${groupId}/sets/sort`, {
        setIds: next.map((entry) => entry.id),
      })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存排序失败')
      void load()
    }
  }

  function openCreate() {
    setEditingId(null)
    setSetConfig({
      isOn: true,
      name: '',
      code: '',
      description: '',
      connector: 'and',
      rules: [],
      actions: [{ code: 'block', options: {} }],
      ignoreLocal: false,
      ignoreSearchEngine: false,
    })
    setRuleFormOpen(false)
    setActionFormOpen(false)
    setRegexpTestResult('')
    setUseCode(false)
    setSetCodeText('{}')
    setDialogOpen(true)
  }

  function openEdit(entry: SetEntry) {
    setEditingId(entry.id)
    setSetConfig({ ...entry.config, id: entry.id, isOn: entry.isOn })
    setRuleFormOpen(false)
    setActionFormOpen(false)
    setRegexpTestResult('')
    setUseCode(false)
    setSetCodeText(JSON.stringify({ ...entry.config, id: 0 }, null, 2))
    setDialogOpen(true)
  }

  function toggleUseCode() {
    if (!useCode) {
      const { id: _id, ...rest } = setConfig
      void _id
      setSetCodeText(JSON.stringify({ ...rest, id: 0 }, null, 2))
      setUseCode(true)
      return
    }
    try {
      const parsed = JSON.parse(setCodeText) as JsonObject
      setSetConfig({ ...parsed, id: editingId ?? 0, isOn: parsed.isOn !== false })
      setUseCode(false)
      setError('')
    } catch {
      setError('规则集代码 JSON 格式错误')
    }
  }

  async function saveSet() {
    setSaving(true)
    setError('')
    try {
      let payloadConfig = setConfig
      if (useCode) {
        try {
          const parsed = JSON.parse(setCodeText) as JsonObject
          payloadConfig = { ...parsed, id: editingId ?? 0, isOn: parsed.isOn !== false }
        } catch {
          setError('规则集代码 JSON 格式错误')
          setSaving(false)
          return
        }
      }
      await api.post(`/servers/waf-policies/${policyId}/groups/${groupId}/sets`, { config: payloadConfig })
      setDialogOpen(false)
      setNotice(editingId ? '规则集已更新' : '规则集已添加')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存规则集失败')
    } finally {
      setSaving(false)
    }
  }

  async function toggleSet(entry: SetEntry, isOn: boolean) {
    try {
      await api.put(`/servers/waf-policies/${policyId}/groups/${groupId}/sets/${entry.id}/on`, { isOn })
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    }
  }

  async function removeSet() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/servers/waf-policies/${policyId}/groups/${groupId}/sets/${deleteTarget.id}`)
      setDeleteTarget(null)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除规则集失败')
    } finally {
      setSaving(false)
    }
  }

  const setRules = Array.isArray(setConfig.rules) ? (setConfig.rules as JsonObject[]) : []
  const setActions = Array.isArray(setConfig.actions) ? (setConfig.actions as JsonObject[]) : []
  const selectedCheckpoint = checkpoints.find((item) => item.prefix === ruleForm.prefix)
  const geoKind =
    ruleForm.prefix === 'geoCountryName'
      ? 'countries'
      : ruleForm.prefix === 'geoProvinceName'
        ? 'provinces'
        : ruleForm.prefix === 'geoCityName'
          ? 'cities'
          : ruleForm.prefix === 'ispName'
            ? 'providers'
            : ''

  function openAddAction() {
    setEditingActionIndex(null)
    setActionCode('block')
    setActionOptions({})
    setActionFormOpen(true)
  }
  function openEditAction(index: number) {
    const action = setActions[index] ?? {}
    setEditingActionIndex(index)
    setActionCode(String(action.code ?? 'block'))
    setActionOptions(parseObject(action.options))
    setActionFormOpen(true)
  }
  function saveActionForm() {
    const nextAction: JsonObject = { code: actionCode, options: actionOptions }
    const nextActions =
      editingActionIndex !== null
        ? setActions.map((action, index) => (index === editingActionIndex ? nextAction : action))
        : [...setActions, nextAction]
    setSetConfig({ ...setConfig, actions: nextActions })
    setError('')
    setActionFormOpen(false)
  }
  function removeAction(index: number) {
    setSetConfig({ ...setConfig, actions: setActions.filter((_, i) => i !== index) })
  }
  function moveAction(index: number, delta: number) {
    const target = index + delta
    if (target < 0 || target >= setActions.length) return
    const next = [...setActions]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    setSetConfig({ ...setConfig, actions: next })
  }
  function updateActionOption(key: string, value: unknown) {
    setActionOptions({ ...actionOptions, [key]: value })
  }

  function openAddRule() {
    setEditingRuleIndex(null)
    setRuleForm(EMPTY_RULE)
    setRegexpTestBody('')
    setRegexpTestResult('')
    setRuleFormOpen(true)
  }
  function openEditRule(index: number) {
    const rule = setRules[index] ?? {}
    const param = String(rule.param ?? '')
    const inner = param.startsWith('${') && param.endsWith('}') ? param.slice(2, -1) : param
    const dot = inner.indexOf('.')
    const prefix = dot > 0 ? inner.slice(0, dot) : inner
    const checkpointParam = dot > 0 ? inner.slice(dot + 1) : ''
    setEditingRuleIndex(index)
    setRuleForm({
      prefix,
      checkpointParam,
      operator: String(rule.operator ?? 'eq'),
      value: String(rule.value ?? ''),
      description: String(rule.description ?? ''),
      isCaseInsensitive: Boolean(rule.isCaseInsensitive),
      isOn: rule.isOn !== false,
      paramFiltersText: JSON.stringify(Array.isArray(rule.paramFilters) ? rule.paramFilters : [], null, 2),
      checkpointOptionsText: JSON.stringify(parseObject(rule.checkpointOptions), null, 2),
    })
    setRegexpTestBody('')
    setRegexpTestResult('')
    setRuleFormOpen(true)
  }
  function saveRuleForm() {
    if (!ruleForm.prefix.trim()) {
      setError('请选择规则检查点')
      return
    }
    let paramFilters: unknown = []
    let checkpointOptions: unknown = {}
    try {
      paramFilters = JSON.parse(ruleForm.paramFiltersText || '[]')
      checkpointOptions = JSON.parse(ruleForm.checkpointOptionsText || '{}')
    } catch {
      setError('参数过滤器或检查点选项 JSON 格式错误')
      return
    }
    const nextRule: JsonObject = {
      ...(editingRuleIndex !== null ? setRules[editingRuleIndex] : {}),
      id: editingRuleIndex !== null ? Number(setRules[editingRuleIndex]?.id) || 0 : 0,
      isOn: ruleForm.isOn,
      param: '${' + ruleForm.prefix.trim() + (ruleForm.checkpointParam.trim() ? '.' + ruleForm.checkpointParam.trim() : '') + '}',
      operator: ruleForm.operator,
      value: ruleForm.value,
      isCaseInsensitive: ruleForm.isCaseInsensitive,
      description: ruleForm.description,
      paramFilters,
      checkpointOptions,
    }
    const nextRules =
      editingRuleIndex !== null
        ? setRules.map((rule, index) => (index === editingRuleIndex ? nextRule : rule))
        : [...setRules, nextRule]
    setSetConfig({ ...setConfig, rules: nextRules })
    setRuleFormOpen(false)
  }
  function removeRule(index: number) {
    setSetConfig({ ...setConfig, rules: setRules.filter((_, i) => i !== index) })
  }
  async function testRegexp() {
    setRegexpTestResult('')
    try {
      const res = await api.post<{ result: { isOk: boolean; message: string } }>('/servers/waf-policies/test-regexp', {
        regexp: ruleForm.value,
        isCaseInsensitive: ruleForm.isCaseInsensitive,
        body: regexpTestBody,
      })
      setRegexpTestResult(`${res.result.isOk ? '成功' : '失败'}：${res.result.message}`)
    } catch (err) {
      setRegexpTestResult(err instanceof ApiError ? err.message : '测试失败')
    }
  }

  if (loading && sets.length === 0 && !group.name) return <LoadingState />
  const groupNameLabel = String(group.name ?? `分组 #${groupId}`)

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        back={
          <Button
            variant="ghost"
            size="sm"
            icon={ArrowLeftIcon}
            onClick={() => navigate(backTo)}
          >
            返回分组列表
          </Button>
        }
        title={groupNameLabel}
        description={String(group.description ?? '')}
        actions={
          <div className="flex items-center gap-3">
            <Button variant="secondary" size="sm" icon={PencilSimpleIcon} onClick={openGroupEdit}>
              修改分组
            </Button>
            <Switch label="启用分组" checked={Boolean(group.isOn)} onCheckedChange={(v) => void toggleGroup(v)} />
            <Button variant="primary" size="sm" icon={PlusIcon} onClick={openCreate}>
              添加规则集
            </Button>
          </div>
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {sets.length === 0 ? (
        <EmptyState title="暂无规则集" />
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>规则集</Table.Head>
              <Table.Head>规则数</Table.Head>
              <Table.Head>关系</Table.Head>
              <Table.Head>动作</Table.Head>
              <Table.Head>状态</Table.Head>
              <Table.Head className="w-36">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {sets.map((entry, index) => {
              const actions = Array.isArray(entry.config.actions) ? (entry.config.actions as JsonObject[]) : []
              return (
                <Table.Row key={entry.id}>
                  <Table.Cell>
                    <div className="flex flex-col">
                      <Text size="sm">{String(entry.config.name ?? `#${entry.id}`)}</Text>
                      {entry.config.description ? (
                        <Text variant="secondary" size="xs">
                          {String(entry.config.description)}
                        </Text>
                      ) : null}
                    </div>
                  </Table.Cell>
                  <Table.Cell>{Array.isArray(entry.config.rules) ? entry.config.rules.length : 0}</Table.Cell>
                  <Table.Cell>{String(entry.config.connector ?? 'and') === 'or' ? '或' : '和'}</Table.Cell>
                  <Table.Cell>{actions.map((action) => String(action.code ?? '')).filter(Boolean).join(', ') || '-'}</Table.Cell>
                  <Table.Cell>
                    <Switch checked={entry.isOn} onCheckedChange={(v) => void toggleSet(entry, v)} />
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="sm" disabled={index === 0} onClick={() => void moveSet(index, -1)}>
                        上移
                      </Button>
                      <Button variant="ghost" size="sm" disabled={index === sets.length - 1} onClick={() => void moveSet(index, 1)}>
                        下移
                      </Button>
                      <IconActionButton label="修改规则集" icon={PencilSimpleIcon} onClick={() => openEdit(entry)} />
                      <IconActionButton label="删除规则集" icon={TrashIcon} onClick={() => setDeleteTarget(entry)} />
                    </div>
                  </Table.Cell>
                </Table.Row>
              )
            })}
          </Table.Body>
        </Table>
      )}

      <FormDialog
        open={groupDialogOpen}
        onOpenChange={setGroupDialogOpen}
        title="修改分组"
        loading={saving}
        onSubmit={saveGroup}
      >
        <Input label="分组名称 *" value={groupName} onChange={(e) => setGroupName(e.target.value)} />
        <Input label="代号" value={groupCode} onChange={(e) => setGroupCode(e.target.value)} />
        <Input label="描述" value={groupDescription} onChange={(e) => setGroupDescription(e.target.value)} />
        <Switch label="启用分组" checked={groupOn} onCheckedChange={setGroupOn} />
      </FormDialog>

      <FormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editingId ? '修改规则集' : '添加规则集'}
        size="lg"
        loading={saving}
        onSubmit={saveSet}
      >
        <Input label="规则集名称 *" value={String(setConfig.name ?? '')} onChange={(e) => setSetConfig({ ...setConfig, name: e.target.value })} />
        <Input label="描述" value={String(setConfig.description ?? '')} onChange={(e) => setSetConfig({ ...setConfig, description: e.target.value })} />
        <Switch
          label="启用规则集"
          checked={setConfig.isOn !== false}
          onCheckedChange={(v) => setSetConfig({ ...setConfig, isOn: v })}
        />
        <Select
          label="规则之间的关系"
          value={String(setConfig.connector ?? 'and')}
          onValueChange={(v) => setSetConfig({ ...setConfig, connector: String(v ?? 'and') })}
          items={[
            { value: 'and', label: '和（AND）' },
            { value: 'or', label: '或（OR）' },
          ]}
        />
        <Switch
          label="允许局域网 IP"
          checked={Boolean(setConfig.ignoreLocal)}
          onCheckedChange={(v) => setSetConfig({ ...setConfig, ignoreLocal: v })}
        />
        <Switch
          label="允许搜索引擎"
          checked={Boolean(setConfig.ignoreSearchEngine)}
          onCheckedChange={(v) => setSetConfig({ ...setConfig, ignoreSearchEngine: v })}
        />

        <div className="flex flex-col gap-3 border-t border-kumo-line pt-4">
          <div className="flex items-center justify-between">
            <Text variant="heading" as="h3">
              规则列表
            </Text>
            <Button variant="secondary" size="sm" icon={PlusIcon} onClick={openAddRule}>
              添加规则
            </Button>
          </div>
          {setRules.length === 0 ? (
            <Text variant="secondary" size="sm">
              暂无规则
            </Text>
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>参数</Table.Head>
                  <Table.Head>运算符</Table.Head>
                  <Table.Head>对比值</Table.Head>
                  <Table.Head>状态</Table.Head>
                  <Table.Head className="w-24">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {setRules.map((rule, index) => (
                  <Table.Row key={`${String(rule.id ?? 0)}-${index}`}>
                    <Table.Cell>{String(rule.param ?? '')}</Table.Cell>
                    <Table.Cell>{String(rule.operator ?? '')}</Table.Cell>
                    <Table.Cell>
                      <span className="line-clamp-2 break-all">{String(rule.value ?? '')}</span>
                    </Table.Cell>
                    <Table.Cell>{rule.isOn === false ? '停用' : '启用'}</Table.Cell>
                    <Table.Cell>
                      <div className="flex gap-1">
                        <IconActionButton label="修改规则" icon={PencilSimpleIcon} onClick={() => openEditRule(index)} />
                        <IconActionButton label="删除规则" icon={TrashIcon} onClick={() => removeRule(index)} />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
          {ruleFormOpen && (
            <div className="flex flex-col gap-3 rounded border border-kumo-line p-3">
              <Text size="sm">{editingRuleIndex !== null ? '修改规则' : '添加规则'}</Text>
              <Select
                label="检查点 *"
                value={ruleForm.prefix}
                onValueChange={(v) => {
                  const prefix = String(v ?? '')
                  const checkpoint = checkpoints.find((item) => item.prefix === prefix)
                  let operator = ruleForm.operator
                  if (checkpoint?.dataType === 'bool' || checkpoint?.dataType === 'number') operator = 'eq'
                  else if (checkpoint && ruleForm.operator === 'eq') operator = 'match'
                  setRuleForm({ ...ruleForm, prefix, operator })
                }}
                items={[
                  ...(checkpoints.length > 0
                    ? checkpoints.map((item) => ({
                        value: item.prefix,
                        label: `${item.name}（${item.prefix}）`,
                      }))
                    : [{ value: 'remoteAddr', label: '客户端地址（IP）（remoteAddr）' }]),
                  ...(ruleForm.prefix && !checkpoints.some((item) => item.prefix === ruleForm.prefix)
                    ? [{ value: ruleForm.prefix, label: ruleForm.prefix }]
                    : []),
                ]}
              />
              {selectedCheckpoint?.hasParams && (
                <>
                  <Input
                    label="子参数"
                    placeholder={
                      selectedCheckpoint.params && selectedCheckpoint.params.length > 0
                        ? selectedCheckpoint.params.map((p) => p.code).join(' / ')
                        : '例如：name / header 名称'
                    }
                    value={ruleForm.checkpointParam}
                    onChange={(e) => setRuleForm({ ...ruleForm, checkpointParam: e.target.value })}
                  />
                  {selectedCheckpoint.params && selectedCheckpoint.params.length > 0 && (
                    <Select
                      label="常用子参数"
                      value=""
                      onValueChange={(v) => {
                        if (v) setRuleForm({ ...ruleForm, checkpointParam: String(v) })
                      }}
                      items={[
                        { value: '', label: '选择子参数' },
                        ...selectedCheckpoint.params.map((p) => ({ value: p.code, label: `${p.name}（${p.code}）` })),
                      ]}
                    />
                  )}
                </>
              )}
              <Select
                label="运算符"
                value={ruleForm.operator}
                onValueChange={(v) => setRuleForm({ ...ruleForm, operator: String(v ?? 'eq') })}
                items={operatorOptions}
              />
              {selectedCheckpoint?.dataType === 'bool' ? (
                <Select
                  label="对比值"
                  value={ruleForm.value || '0'}
                  onValueChange={(v) => setRuleForm({ ...ruleForm, value: String(v ?? '0') })}
                  items={[
                    { value: '0', label: '否（0）' },
                    { value: '1', label: '是（1）' },
                  ]}
                />
              ) : geoKind ? (
                <div className="flex flex-col gap-2">
                  <Textarea
                    label="对比值（可多个，用 | 分隔）"
                    rows={2}
                    value={ruleForm.value}
                    onChange={(e) => setRuleForm({ ...ruleForm, value: e.target.value })}
                  />
                  <Select
                    label="从区域/运营商选项添加"
                    value=""
                    onValueChange={(v) => {
                      if (!v) return
                      setRuleForm({
                        ...ruleForm,
                        value: ruleForm.value ? `${ruleForm.value}|${String(v)}` : String(v),
                      })
                    }}
                    items={[
                      { value: '', label: '选择要添加的条目' },
                      ...(geoOptions[geoKind] ?? []).map((item) => ({ value: item.name, label: item.name })),
                    ]}
                  />
                </div>
              ) : (
                <Textarea
                  label="对比值"
                  rows={3}
                  value={ruleForm.value}
                  onChange={(e) => setRuleForm({ ...ruleForm, value: e.target.value })}
                />
              )}
              <details>
                <summary className="cursor-pointer text-sm text-kumo-subtle">高级选项（参数过滤器 / 检查点选项）</summary>
                <div className="mt-2 flex flex-col gap-3">
                  <Textarea
                    label="参数过滤器 paramFilters（JSON）"
                    rows={3}
                    value={ruleForm.paramFiltersText}
                    onChange={(e) => setRuleForm({ ...ruleForm, paramFiltersText: e.target.value })}
                    className="font-mono"
                  />
                  <Textarea
                    label="检查点选项 checkpointOptions（JSON）"
                    rows={3}
                    value={ruleForm.checkpointOptionsText}
                    onChange={(e) => setRuleForm({ ...ruleForm, checkpointOptionsText: e.target.value })}
                    className="font-mono"
                  />
                </div>
              </details>
              <Input label="描述" value={ruleForm.description} onChange={(e) => setRuleForm({ ...ruleForm, description: e.target.value })} />
              <Switch
                label="不区分大小写"
                checked={ruleForm.isCaseInsensitive}
                onCheckedChange={(v) => setRuleForm({ ...ruleForm, isCaseInsensitive: v })}
              />
              <Switch
                label="启用规则"
                checked={ruleForm.isOn}
                onCheckedChange={(v) => setRuleForm({ ...ruleForm, isOn: v })}
              />
              <div className="flex flex-col gap-2 border-t border-kumo-line pt-3">
                <Text size="sm">正则表达式测试</Text>
                <Textarea
                  label="测试字符串"
                  rows={2}
                  value={regexpTestBody}
                  onChange={(e) => setRegexpTestBody(e.target.value)}
                />
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => void testRegexp()}>
                    测试正则
                  </Button>
                  {regexpTestResult && (
                    <Text variant="secondary" size="sm">
                      {regexpTestResult}
                    </Text>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="primary" size="sm" onClick={saveRuleForm}>
                  保存规则
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setRuleFormOpen(false)}>
                  取消
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 border-t border-kumo-line pt-4">
          <div className="flex items-center justify-between">
            <Text variant="heading" as="h3">
              执行动作
            </Text>
            <Button variant="secondary" size="sm" icon={PlusIcon} onClick={openAddAction}>
              添加动作
            </Button>
          </div>
          {setActions.length === 0 ? (
            <Text variant="secondary" size="sm">
              暂无执行动作
            </Text>
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>动作</Table.Head>
                  <Table.Head>参数</Table.Head>
                  <Table.Head className="w-24">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {setActions.map((action, index) => (
                  <Table.Row key={`${String(action.code ?? '')}-${index}`}>
                    <Table.Cell>
                      {ACTION_OPTIONS.find((item) => item.value === String(action.code ?? ''))?.label || String(action.code ?? '')}
                    </Table.Cell>
                    <Table.Cell>
                      <span className="line-clamp-2 break-all">{JSON.stringify(action.options ?? {})}</span>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" disabled={index === 0} onClick={() => moveAction(index, -1)}>
                          上移
                        </Button>
                        <Button variant="ghost" size="sm" disabled={index === setActions.length - 1} onClick={() => moveAction(index, 1)}>
                          下移
                        </Button>
                        <IconActionButton label="修改动作" icon={PencilSimpleIcon} onClick={() => openEditAction(index)} />
                        <IconActionButton label="删除动作" icon={TrashIcon} onClick={() => removeAction(index)} />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
          {actionFormOpen && (
            <div className="flex flex-col gap-3 rounded border border-kumo-line p-3">
              <Text size="sm">{editingActionIndex !== null ? '修改动作' : '添加动作'}</Text>
              <Select
                label="动作类型"
                value={actionCode}
                onValueChange={(v) => setActionCode(String(v ?? 'block'))}
                items={ACTION_OPTIONS}
              />
              {actionCode === 'block' && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <Input
                      label="状态码"
                      type="number"
                      value={String(actionOptions.statusCode ?? 403)}
                      onChange={(e) => updateActionOption('statusCode', Number(e.target.value) || 403)}
                    />
                    <Input
                      label="封禁时长（秒）"
                      type="number"
                      value={String(actionOptions.timeout ?? 300)}
                      onChange={(e) => updateActionOption('timeout', Number(e.target.value) || 0)}
                    />
                  </div>
                  <Textarea
                    label="阻止提示内容"
                    rows={2}
                    value={String(actionOptions.body ?? 'Blocked By WAF')}
                    onChange={(e) => updateActionOption('body', e.target.value)}
                  />
                </>
              )}
              {actionCode === 'page' && (
                <>
                  <Input
                    label="状态码"
                    type="number"
                    value={String(actionOptions.status ?? 403)}
                    onChange={(e) => updateActionOption('status', Number(e.target.value) || 403)}
                  />
                  <Textarea
                    label="页面 HTML"
                    rows={4}
                    value={String(actionOptions.body ?? '')}
                    onChange={(e) => updateActionOption('body', e.target.value)}
                  />
                </>
              )}
              {(actionCode === 'captcha' || actionCode === 'js_cookie') && (
                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="有效期（秒）"
                    type="number"
                    value={String(actionOptions.life ?? 600)}
                    onChange={(e) => updateActionOption('life', Number(e.target.value) || 0)}
                  />
                  <Input
                    label="最大失败次数"
                    type="number"
                    value={String(actionOptions.maxFails ?? 100)}
                    onChange={(e) => updateActionOption('maxFails', Number(e.target.value) || 0)}
                  />
                  <Input
                    label="失败封禁时间（秒）"
                    type="number"
                    value={String(actionOptions.failBlockTimeout ?? 3600)}
                    onChange={(e) => updateActionOption('failBlockTimeout', Number(e.target.value) || 0)}
                  />
                  <Select
                    label="作用范围"
                    value={String(actionOptions.scope ?? 'service')}
                    onValueChange={(v) => updateActionOption('scope', String(v ?? 'service'))}
                    items={[
                      { value: 'service', label: '当前网站' },
                      { value: 'global', label: '全局' },
                    ]}
                  />
                </div>
              )}
              {actionCode === 'captcha' && (
                <Select
                  label="人机识别类型"
                  value={String(actionOptions.captchaType ?? 'default')}
                  onValueChange={(v) => updateActionOption('captchaType', String(v ?? 'default'))}
                  items={[
                    { value: 'default', label: '验证码' },
                    { value: 'oneClick', label: '点击验证' },
                    { value: 'slide', label: '滑动解锁' },
                    { value: 'geetest', label: '极验-行为验' },
                  ]}
                />
              )}
              {(actionCode === 'get_302' || actionCode === 'post_307') && (
                <div className="grid grid-cols-2 gap-4">
                  <Input
                    label="有效期（秒）"
                    type="number"
                    value={String(actionOptions.life ?? 600)}
                    onChange={(e) => updateActionOption('life', Number(e.target.value) || 0)}
                  />
                  <Select
                    label="作用范围"
                    value={String(actionOptions.scope ?? 'service')}
                    onValueChange={(v) => updateActionOption('scope', String(v ?? 'service'))}
                    items={[
                      { value: 'service', label: '当前网站' },
                      { value: 'global', label: '全局' },
                    ]}
                  />
                </div>
              )}
              {actionCode === 'go_group' && (
                <Input
                  label="目标规则分组 ID"
                  value={String(actionOptions.groupId ?? '')}
                  onChange={(e) => updateActionOption('groupId', e.target.value)}
                />
              )}
              {actionCode === 'go_set' && (
                <>
                  <Input
                    label="目标规则分组 ID"
                    value={String(actionOptions.groupId ?? '')}
                    onChange={(e) => updateActionOption('groupId', e.target.value)}
                  />
                  <Input
                    label="目标规则集 ID"
                    value={String(actionOptions.setId ?? '')}
                    onChange={(e) => updateActionOption('setId', e.target.value)}
                  />
                </>
              )}
              {actionCode === 'record_ip' && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <Select
                      label="名单类型"
                      value={String(actionOptions.type ?? 'black')}
                      onValueChange={(v) => updateActionOption('type', String(v ?? 'black'))}
                      items={[
                        { value: 'black', label: '黑名单' },
                        { value: 'white', label: '白名单' },
                        { value: 'grey', label: '灰名单' },
                      ]}
                    />
                    <Input
                      label="IP名单 ID"
                      type="number"
                      value={String(actionOptions.ipListId ?? 0)}
                      onChange={(e) => updateActionOption('ipListId', Number(e.target.value) || 0)}
                    />
                    <Input
                      label="封禁时长（秒）"
                      type="number"
                      value={String(actionOptions.timeout ?? 3600)}
                      onChange={(e) => updateActionOption('timeout', Number(e.target.value) || 0)}
                    />
                    <Select
                      label="事件级别"
                      value={String(actionOptions.level ?? 'warning')}
                      onValueChange={(v) => updateActionOption('level', String(v ?? 'warning'))}
                      items={[
                        { value: 'debug', label: '调试' },
                        { value: 'notice', label: '通知' },
                        { value: 'warning', label: '警告' },
                        { value: 'error', label: '错误' },
                        { value: 'critical', label: '严重' },
                        { value: 'fatal', label: '致命' },
                      ]}
                    />
                  </div>
                </>
              )}
              {actionCode === 'tag' && (
                <Input
                  label="标签（逗号分隔）"
                  value={Array.isArray(actionOptions.tags) ? (actionOptions.tags as string[]).join(',') : ''}
                  onChange={(e) =>
                    updateActionOption(
                      'tags',
                      e.target.value
                        .split(',')
                        .map((item) => item.trim())
                        .filter(Boolean),
                    )
                  }
                />
              )}
              {actionCode === 'redirect' && (
                <Input
                  label="跳转 URL"
                  value={String(actionOptions.url ?? '')}
                  onChange={(e) => updateActionOption('url', e.target.value)}
                />
              )}
              <div className="flex flex-wrap items-center gap-4">
                <Switch label="优先执行" checked={Boolean(actionOptions.isPrior)} onCheckedChange={(v) => updateActionOption('isPrior', v)} />
                {actionCode !== 'allow' && actionCode !== 'go_group' && actionCode !== 'go_set' && actionCode !== 'tag' && (
                  <Switch
                    label="全局封禁"
                    checked={Boolean(actionOptions.failBlockScopeAll)}
                    onCheckedChange={(v) => updateActionOption('failBlockScopeAll', v)}
                  />
                )}
              </div>
              <details>
                <summary className="cursor-pointer text-sm text-kumo-subtle">原始动作参数 JSON</summary>
                <div className="mt-2">
                  <ConfigForm value={actionOptions} onChange={setActionOptions} fields={[]} jsonRows={5} />
                </div>
              </details>
              <div className="flex gap-2">
                <Button variant="primary" size="sm" onClick={saveActionForm}>
                  保存动作
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setActionFormOpen(false)}>
                  取消
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-kumo-line pt-4">
          <Button variant="secondary" size="sm" onClick={toggleUseCode}>
            {useCode ? '切换到常规表单' : '使用代码'}
          </Button>
        </div>
        {useCode ? (
          <Textarea
            label="规则集代码（JSON）"
            rows={16}
            value={setCodeText}
            onChange={(e) => setSetCodeText(e.target.value)}
            className="font-mono"
          />
        ) : (
          <div className="border-t border-kumo-line pt-4">
            <ConfigForm value={setConfig} onChange={setSetConfig} fields={[]} jsonRows={10} />
          </div>
        )}
      </FormDialog>
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除规则集"
        description={`确定要删除规则集「${String(deleteTarget?.config.name ?? '')}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={removeSet}
      />
    </div>
  )
}
