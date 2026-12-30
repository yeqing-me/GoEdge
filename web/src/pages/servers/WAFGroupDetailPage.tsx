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

const ACTION_DESCRIPTIONS: Record<string, string> = {
  page: '显示请求被拦截的网页。',
  block: '阻止请求并中断当前连接，并自动将当前客户端IP加入到系统黑名单；使用此动作时，请先自行严格测试设置的规则是否正确，避免因错误封禁而导致用户无法正常访问的严重后果！',
  captcha: '在浏览器使用人机识别机制（比如验证码）来验证客户端。',
  js_cookie: '首次访问网站时通过Javascript设置Cookie来验证请求。',
  record_ip: '将此IP记录到某个IP名单中。',
  redirect: '跳转到新的URL。',
  allow: '允许跳过规则集正常通过防火墙。',
  log: '允许正常通过并记录到日志。',
  tag: '为匹配的请求打上标签。',
  notify: '向集群的消息接收人发送消息通知（商业版）。',
  get_302: '通过302重定向GET请求验证客户端真实性。',
  post_307: '通过307重定向POST请求验证客户端真实性。',
}

const EVENT_LEVEL_DESCRIPTIONS: Record<string, string> = {
  debug: '仅作为调试用途',
  notice: '需要通知的事件',
  warning: '需要警告的事件',
  error: '发生系统错误的事件',
  critical: '性质较为严重的事件',
  fatal: '对系统有重大影响的事件',
}

function getWAFValueHelp(dataType?: string): string {
  switch (dataType) {
    case 'binary':
      return '将二进制进行Base64Encode后放在这里，比如Hello对应SGVsbG8=。'
    case 'wildcard':
      return '输入包含通配符的字符串，比如Chrome/*、192.168.*.*。'
    case 'number':
      return '输入和参数对比的数字，比如123、123.456。'
    case 'string|number':
      return '输入和参数对比的字符串或数字，比如123、abc。'
    case 'version':
      return '输入和参数对比的版本号，比如1.2.7。'
    case 'versionRange':
      return '输入和参数对比的版本号范围，比如1.2.7,1.3.7。'
    case 'ip':
      return '输入和参数对比的IP，比如192.168.2.100。'
    case 'strings':
      return '每行一个数据。'
    case 'regexp':
      return '正则表达式中对于要匹配的内容中的特殊字符需要转义处理（即在字符前面加入反斜杠\\），比如.?*+()[]{}^$\\等符号要变成\\.\\?\\*\\+\\(\\)\\[\\]\\{\\}\\^\\$\\\\。'
    default:
      return ''
  }
}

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

  const [operatorOptions, setOperatorOptions] = useState<{ value: string; label: string; description?: string }[]>([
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
      .get<{ operators?: { code: string; name: string; description?: string }[]; checkpoints?: CheckpointOption[] }>(
        '/servers/waf-policies/rule-options',
      )
      .then((data) => {
        if (Array.isArray(data.operators) && data.operators.length > 0) {
          setOperatorOptions(data.operators.map((item) => ({ value: item.code, label: item.name, description: item.description })))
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

      <FormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editingId ? '修改规则集' : '添加规则集'}
        size="lg"
        loading={saving}
        onSubmit={saveSet}
      >
        <div className="flex flex-col gap-1">
          <Input label="规则集名称 *" value={String(setConfig.name ?? '')} onChange={(e) => setSetConfig({ ...setConfig, name: e.target.value })} />
          <Text variant="secondary" size="xs">可以用来描述当前规则集用途。</Text>
        </div>
        <Input label="描述" value={String(setConfig.description ?? '')} onChange={(e) => setSetConfig({ ...setConfig, description: e.target.value })} />
        <Switch
          label="启用规则集"
          checked={setConfig.isOn !== false}
          onCheckedChange={(v) => setSetConfig({ ...setConfig, isOn: v })}
        />
        <div className="flex flex-col gap-1">
          <Select
            label="规则之间的关系"
            value={String(setConfig.connector ?? 'and')}
            onValueChange={(v) => setSetConfig({ ...setConfig, connector: String(v ?? 'and') })}
            items={[
              { value: 'and', label: '和（AND）' },
              { value: 'or', label: '或（OR）' },
            ]}
          />
          <Text variant="secondary" size="xs">
            {String(setConfig.connector ?? 'and') === 'or' ? '规则关系指的是单个规则集中的各个规则之间的关系，如果是“或(OR)”表示任一规则满足条件即可。多个规则集之间没有任何关系，满足任一个规则集即停止向下匹配。' : '规则关系指的是单个规则集中的各个规则之间的关系，如果是“和(AND)”表示所有规则都必须满足条件。多个规则集之间没有任何关系，满足任一个规则集即停止向下匹配。'}
          </Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch
            label="允许局域网 IP"
            checked={Boolean(setConfig.ignoreLocal)}
            onCheckedChange={(v) => setSetConfig({ ...setConfig, ignoreLocal: v })}
          />
          <Text variant="secondary" size="xs">选中后，表示如果请求来自局域网IP，则直接跳过当前规则集。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch
            label="允许搜索引擎"
            checked={Boolean(setConfig.ignoreSearchEngine)}
            onCheckedChange={(v) => setSetConfig({ ...setConfig, ignoreSearchEngine: v })}
          />
          <Text variant="secondary" size="xs">选中后，表示如果请求来自常见搜索引擎的IP，则直接跳过当前规则集。</Text>
        </div>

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
              <div className="flex flex-col gap-1">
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
                {selectedCheckpoint?.description && (
                  <Text variant="secondary" size="xs">{selectedCheckpoint.description}</Text>
                )}
              </div>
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
              <div className="flex flex-col gap-1">
                <Select
                  label="运算符"
                  value={ruleForm.operator}
                  onValueChange={(v) => setRuleForm({ ...ruleForm, operator: String(v ?? 'eq') })}
                  items={operatorOptions}
                />
                {operatorOptions.find((item) => item.value === ruleForm.operator)?.description && (
                  <Text variant="secondary" size="xs">
                    {operatorOptions.find((item) => item.value === ruleForm.operator)?.description}
                  </Text>
                )}
              </div>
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
                <div className="flex flex-col gap-1">
                  <Textarea
                    label="对比值"
                    rows={3}
                    value={ruleForm.value}
                    onChange={(e) => setRuleForm({ ...ruleForm, value: e.target.value })}
                  />
                  {getWAFValueHelp(selectedCheckpoint?.dataType) && (
                    <Text variant="secondary" size="xs">{getWAFValueHelp(selectedCheckpoint?.dataType)}</Text>
                  )}
                </div>
              )}
              <details>
                <summary className="cursor-pointer text-sm text-kumo-subtle">高级选项（参数过滤器 / 检查点选项）</summary>
                <div className="mt-2 flex flex-col gap-3">
                  <div className="flex flex-col gap-1">
                    <Textarea
                      label="参数过滤器 paramFilters（JSON）"
                      rows={3}
                      value={ruleForm.paramFiltersText}
                      onChange={(e) => setRuleForm({ ...ruleForm, paramFiltersText: e.target.value })}
                      className="font-mono"
                    />
                    <Text variant="secondary" size="xs">可以对参数值进行特定的编解码处理。</Text>
                  </div>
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
              <div className="flex flex-col gap-1">
                <Switch
                  label="不区分大小写"
                  checked={ruleForm.isCaseInsensitive}
                  onCheckedChange={(v) => setRuleForm({ ...ruleForm, isCaseInsensitive: v })}
                />
                <Text variant="secondary" size="xs">开启后忽略英文字母大小写。</Text>
              </div>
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
          <Text variant="secondary" size="xs">系统总是会先执行记录日志、标签等不会修改请求的动作，再执行阻止、验证码等可能改变请求的动作。</Text>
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
              <div className="flex flex-col gap-1">
                <Select
                  label="动作类型"
                  value={actionCode}
                  onValueChange={(v) => setActionCode(String(v ?? 'block'))}
                  items={ACTION_OPTIONS}
                />
                {ACTION_DESCRIPTIONS[actionCode] && (
                  <Text variant="secondary" size="xs">{ACTION_DESCRIPTIONS[actionCode]}</Text>
                )}
              </div>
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
                  <div className="flex flex-col gap-1">
                    <Input
                      label="有效期（秒）"
                      type="number"
                      value={String(actionOptions.life ?? 600)}
                      onChange={(e) => updateActionOption('life', Number(e.target.value) || 0)}
                    />
                    <Text variant="secondary" size="xs">验证通过后在这个时间内不再验证；如果为空或者为0表示默认。</Text>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Input
                      label="最大失败次数"
                      type="number"
                      value={String(actionOptions.maxFails ?? 100)}
                      onChange={(e) => updateActionOption('maxFails', Number(e.target.value) || 0)}
                    />
                    <Text variant="secondary" size="xs">允许用户失败尝试的最多次数，超过这个次数将被自动加入黑名单；如果为空或者为0表示默认。</Text>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Input
                      label="失败封禁时间（秒）"
                      type="number"
                      value={String(actionOptions.failBlockTimeout ?? 3600)}
                      onChange={(e) => updateActionOption('failBlockTimeout', Number(e.target.value) || 0)}
                    />
                    <Text variant="secondary" size="xs">在达到最多失败次数（大于0）时，自动拦截的时间；如果为空或者为0表示默认。</Text>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Select
                      label="作用范围"
                      value={String(actionOptions.scope ?? 'service')}
                      onValueChange={(v) => updateActionOption('scope', String(v ?? 'service'))}
                      items={[
                        { value: 'service', label: '当前网站' },
                        { value: 'global', label: '全局' },
                      ]}
                    />
                    <Text variant="secondary" size="xs">
                      {String(actionOptions.scope ?? 'service') === 'global'
                        ? '封禁用户对所有网站的访问。'
                        : '只封禁用户对当前网站的访问，其他网站不受影响。'}
                    </Text>
                  </div>
                </div>
              )}
              {actionCode === 'captcha' && (
                <div className="flex flex-col gap-1">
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
                  <Text variant="secondary" size="xs">
                    {String(actionOptions.captchaType ?? 'default') === 'oneClick'
                      ? '通过点击界面元素来验证人机。'
                      : String(actionOptions.captchaType ?? 'default') === 'slide'
                        ? '通过滑动方块解锁来验证人机。'
                        : String(actionOptions.captchaType ?? 'default') === 'geetest'
                          ? '使用极验-行为验提供的人机验证方式。'
                          : '通过输入验证码来验证人机。'}
                  </Text>
                </div>
              )}
              {(actionCode === 'get_302' || actionCode === 'post_307') && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1">
                    <Input
                      label="有效期（秒）"
                      type="number"
                      value={String(actionOptions.life ?? 600)}
                      onChange={(e) => updateActionOption('life', Number(e.target.value) || 0)}
                    />
                    <Text variant="secondary" size="xs">验证通过后在这个时间内不再验证。</Text>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Select
                      label="作用范围"
                      value={String(actionOptions.scope ?? 'service')}
                      onValueChange={(v) => updateActionOption('scope', String(v ?? 'service'))}
                      items={[
                        { value: 'service', label: '当前网站' },
                        { value: 'global', label: '全局' },
                      ]}
                    />
                    <Text variant="secondary" size="xs">
                      {String(actionOptions.scope ?? 'service') === 'global'
                        ? '封禁用户对所有网站的访问。'
                        : '只封禁用户对当前网站的访问，其他网站不受影响。'}
                    </Text>
                  </div>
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
                    <div className="flex flex-col gap-1">
                      <Input
                        label="IP名单 ID"
                        type="number"
                        value={String(actionOptions.ipListId ?? 0)}
                        onChange={(e) => updateActionOption('ipListId', Number(e.target.value) || 0)}
                      />
                      <Text variant="secondary" size="xs">如不选择，则自动添加到当前策略的IP名单中。</Text>
                    </div>
                    <div className="flex flex-col gap-1">
                      <Input
                        label="封禁时长（秒）"
                        type="number"
                        value={String(actionOptions.timeout ?? 3600)}
                        onChange={(e) => updateActionOption('timeout', Number(e.target.value) || 0)}
                      />
                      <Text variant="secondary" size="xs">0表示不超时。</Text>
                    </div>
                    <div className="flex flex-col gap-1">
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
                      {EVENT_LEVEL_DESCRIPTIONS[String(actionOptions.level ?? 'warning')] && (
                        <Text variant="secondary" size="xs">{EVENT_LEVEL_DESCRIPTIONS[String(actionOptions.level ?? 'warning')]}</Text>
                      )}
                    </div>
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
              <div className="flex flex-col gap-1">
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
                <Text variant="secondary" size="xs">选中后，表示允许系统尝试全局封禁某个IP，以提升封禁性能。</Text>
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
