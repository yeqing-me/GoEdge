import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Text } from '@cloudflare/kumo/components/text'
import { Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { IconActionButton } from '@/components/common'

export type JsonObject = Record<string, unknown>

export interface RequestCond {
  type?: string
  isRequest?: boolean
  param?: string
  operator?: string
  value?: string
  isReverse?: boolean
  isCaseInsensitive?: boolean
}

export interface RequestCondGroup {
  isOn?: boolean
  connector?: string
  conds?: RequestCond[]
  isReverse?: boolean
  description?: string
}

export interface RequestCondsConfig {
  isOn?: boolean
  connector?: string
  groups?: RequestCondGroup[]
}

const COND_TYPES = [
  { value: 'url-extension', label: '文件扩展名' },
  { value: 'url-eq-index', label: '首页' },
  { value: 'url-all', label: '全站' },
  { value: 'url-prefix', label: 'URL 目录前缀' },
  { value: 'url-eq', label: 'URL 完整路径' },
  { value: 'url-regexp', label: 'URL 正则匹配' },
  { value: 'url-wildcard-match', label: 'URL 通配符' },
  { value: 'user-agent-regexp', label: 'User-Agent 正则匹配' },
  { value: 'params', label: '参数匹配' },
  { value: 'url-not-extension', label: '排除：URL 扩展名' },
  { value: 'url-not-prefix', label: '排除：URL 前缀' },
  { value: 'url-not-eq', label: '排除：URL 完整路径' },
  { value: 'url-not-regexp', label: '排除：URL 正则匹配' },
  { value: 'user-agent-not-regexp', label: '排除：User-Agent 正则匹配' },
  { value: 'mime-type', label: '内容 MimeType' },
]

const TYPE_DEFAULTS: Record<string, { operator: string; param: string; isRequest?: boolean; value?: string }> = {
  'url-extension': { operator: 'file ext', param: '${requestPath}' },
  'url-not-extension': { operator: 'file ext', param: '${requestPath}' },
  'url-eq-index': { operator: 'eq', param: '${requestPath}', value: '/' },
  'url-all': { operator: 'regexp', param: '${requestPath}', value: '.*' },
  'url-prefix': { operator: 'prefix', param: '${requestPath}' },
  'url-not-prefix': { operator: 'prefix', param: '${requestPath}' },
  'url-eq': { operator: 'eq', param: '${requestPath}' },
  'url-not-eq': { operator: 'eq', param: '${requestPath}' },
  'url-regexp': { operator: 'regexp', param: '${requestPath}' },
  'url-not-regexp': { operator: 'regexp', param: '${requestPath}' },
  'url-wildcard-match': { operator: 'wildcard match', param: '${requestPath}' },
  'user-agent-regexp': { operator: 'regexp', param: '${userAgent}' },
  'user-agent-not-regexp': { operator: 'regexp', param: '${userAgent}' },
  params: { operator: 'eq', param: '${arg.name}' },
  'mime-type': { operator: 'mime type', param: '${contentType}', isRequest: false },
}

const ARRAY_OPERATORS = new Set(['in', 'not in', 'file ext', 'mime type'])

function parseArrayValue(value: string): string[] {
  try {
    const parsed = JSON.parse(value)
    if (Array.isArray(parsed)) return parsed.map((item) => String(item))
  } catch {
    // fall back to text parsing
  }
  return value
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

function serializeArrayValue(text: string): string {
  return JSON.stringify(
    text
      .split(/[\n,]+/)
      .map((item) => item.trim())
      .filter(Boolean),
  )
}

const COND_OPERATORS = [
  { value: 'regexp', label: '正则表达式匹配' },
  { value: 'not regexp', label: '正则表达式不匹配' },
  { value: 'wildcard match', label: '通配符匹配' },
  { value: 'wildcard not match', label: '通配符不匹配' },
  { value: 'eq', label: '字符串等于' },
  { value: 'prefix', label: '字符串前缀' },
  { value: 'suffix', label: '字符串后缀' },
  { value: 'contains', label: '字符串包含' },
  { value: 'not contains', label: '字符串不包含' },
  { value: 'not', label: '字符串不等于' },
  { value: 'in', label: '在列表中' },
  { value: 'not in', label: '不在列表中' },
  { value: 'file ext', label: '扩展名' },
  { value: 'mime type', label: 'MimeType' },
  { value: 'version range', label: '版本号范围' },
  { value: 'eq int', label: '整数等于' },
  { value: 'eq float', label: '浮点数等于' },
  { value: 'gt', label: '数字大于' },
  { value: 'gte', label: '数字大于等于' },
  { value: 'lt', label: '数字小于' },
  { value: 'lte', label: '数字小于等于' },
  { value: 'mod 10', label: '整数取模 10' },
  { value: 'mod 100', label: '整数取模 100' },
  { value: 'mod', label: '整数取模' },
  { value: 'eq ip', label: 'IP 等于' },
  { value: 'gt ip', label: 'IP 大于' },
  { value: 'gte ip', label: 'IP 大于等于' },
  { value: 'lt ip', label: 'IP 小于' },
  { value: 'lte ip', label: 'IP 小于等于' },
  { value: 'ip range', label: 'IP 范围' },
  { value: 'ip mod 10', label: 'IP 取模 10' },
  { value: 'ip mod 100', label: 'IP 取模 100' },
  { value: 'ip mod', label: 'IP 取模' },
]

function newCond(): RequestCond {
  return {
    type: 'url-prefix',
    isRequest: true,
    param: '',
    operator: 'prefix',
    value: '/',
    isReverse: false,
    isCaseInsensitive: false,
  }
}

function newGroup(): RequestCondGroup {
  return {
    isOn: true,
    connector: 'or',
    conds: [newCond()],
    isReverse: false,
    description: '',
  }
}

export function CondsEditor({
  value,
  onChange,
}: {
  value?: RequestCondsConfig | null
  onChange: (next: RequestCondsConfig) => void
}) {
  const config: RequestCondsConfig = value ?? { isOn: true, connector: 'or', groups: [] }
  const groups = config.groups ?? []

  function updateGroup(groupIndex: number, patch: Partial<RequestCondGroup>) {
    const next = groups.map((group, index) => (index === groupIndex ? { ...group, ...patch } : group))
    onChange({ ...config, groups: next })
  }

  function updateCond(groupIndex: number, condIndex: number, patch: Partial<RequestCond>) {
    const next = groups.map((group, index) => {
      if (index !== groupIndex) return group
      const conds = (group.conds ?? []).map((cond, cIndex) => (cIndex === condIndex ? { ...cond, ...patch } : cond))
      return { ...group, conds }
    })
    onChange({ ...config, groups: next })
  }

  function addCond(groupIndex: number) {
    const next = groups.map((group, index) =>
      index === groupIndex ? { ...group, conds: [...(group.conds ?? []), newCond()] } : group,
    )
    onChange({ ...config, groups: next })
  }

  function removeCond(groupIndex: number, condIndex: number) {
    const next = groups.map((group, index) =>
      index === groupIndex
        ? { ...group, conds: (group.conds ?? []).filter((_, cIndex) => cIndex !== condIndex) }
        : group,
    )
    onChange({ ...config, groups: next })
  }

  function removeGroup(groupIndex: number) {
    onChange({ ...config, groups: groups.filter((_, index) => index !== groupIndex) })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <Switch
          label="启用匹配条件"
          checked={config.isOn !== false}
          onCheckedChange={(checked) => onChange({ ...config, isOn: checked })}
        />
        <Select
          label="条件分组关系"
          value={config.connector || 'or'}
          onValueChange={(v) => onChange({ ...config, connector: String(v ?? 'or') })}
          items={[
            { value: 'or', label: '满足任一分组' },
            { value: 'and', label: '满足所有分组' },
          ]}
          className="w-44"
        />
        <Button variant="secondary" size="sm" icon={PlusIcon} onClick={() => onChange({ ...config, groups: [...groups, newGroup()] })}>
          添加条件分组
        </Button>
      </div>
      {groups.length === 0 ? (
        <Text variant="secondary" size="sm">
          暂无条件分组
        </Text>
      ) : (
        groups.map((group, groupIndex) => (
          <div key={groupIndex} className="flex flex-col gap-3 border-t border-kumo-line pt-4">
            <div className="flex flex-wrap items-end gap-3">
              <Text variant="heading" as="h4">
                分组 {groupIndex + 1}
              </Text>
              <Switch
                label="启用分组"
                checked={group.isOn !== false}
                onCheckedChange={(checked) => updateGroup(groupIndex, { isOn: checked })}
              />
              <Select
                label="子条件关系"
                value={group.connector || 'or'}
                onValueChange={(v) => updateGroup(groupIndex, { connector: String(v ?? 'or') })}
                items={[
                  { value: 'or', label: '满足任一条件' },
                  { value: 'and', label: '满足所有条件' },
                ]}
                className="w-40"
              />
              <Switch
                label="反向匹配"
                checked={Boolean(group.isReverse)}
                onCheckedChange={(checked) => updateGroup(groupIndex, { isReverse: checked })}
              />
              <IconActionButton label="删除分组" icon={TrashIcon} onClick={() => removeGroup(groupIndex)} />
            </div>
            <Input
              label="分组说明"
              value={String(group.description ?? '')}
              onChange={(e) => updateGroup(groupIndex, { description: e.target.value })}
              className="max-w-xl"
            />
            {(group.conds ?? []).map((cond, condIndex) => (
              <div key={condIndex} className="flex flex-col gap-3 rounded border border-kumo-line p-3">
                <div className="flex flex-wrap items-end gap-3">
                  <Select
                    label="条件类型"
                    value={cond.type || ''}
                    onValueChange={(v) => {
                      const nextType = String(v ?? '')
                      const defaults = TYPE_DEFAULTS[nextType]
                      if (defaults) {
                        updateCond(groupIndex, condIndex, {
                          type: nextType,
                          operator: defaults.operator,
                          param: defaults.param,
                          isRequest: defaults.isRequest !== false,
                          value: defaults.value ?? (ARRAY_OPERATORS.has(defaults.operator) ? '[]' : cond.value ?? ''),
                        })
                      } else {
                        updateCond(groupIndex, condIndex, { type: nextType })
                      }
                    }}
                    items={[{ value: '', label: '通用参数匹配' }, ...COND_TYPES]}
                    className="w-56"
                  />
                  <Select
                    label="运算符"
                    value={cond.operator || 'eq'}
                    onValueChange={(v) => updateCond(groupIndex, condIndex, { operator: String(v ?? 'eq') })}
                    items={COND_OPERATORS}
                    className="w-52"
                  />
                  <Switch
                    label="请求条件"
                    checked={cond.isRequest !== false}
                    onCheckedChange={(checked) => updateCond(groupIndex, condIndex, { isRequest: checked })}
                  />
                  <Switch
                    label="不区分大小写"
                    checked={Boolean(cond.isCaseInsensitive)}
                    onCheckedChange={(checked) => updateCond(groupIndex, condIndex, { isCaseInsensitive: checked })}
                  />
                  <Switch
                    label="反向"
                    checked={Boolean(cond.isReverse)}
                    onCheckedChange={(checked) => updateCond(groupIndex, condIndex, { isReverse: checked })}
                  />
                  <IconActionButton label="删除条件" icon={TrashIcon} onClick={() => removeCond(groupIndex, condIndex)} />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label="参数/变量"
                    placeholder="例如 ${requestPath} 或 ${arg.name}"
                    value={String(cond.param ?? '')}
                    onChange={(e) => updateCond(groupIndex, condIndex, { param: e.target.value })}
                  />
                  {ARRAY_OPERATORS.has(String(cond.operator ?? '')) ? (
                    <Textarea
                      label="对比值（每行一个，如 txt / jpg / text/*）"
                      rows={3}
                      value={parseArrayValue(String(cond.value ?? '')).join('\n')}
                      onChange={(e) =>
                        updateCond(groupIndex, condIndex, { value: serializeArrayValue(e.target.value) })
                      }
                    />
                  ) : (
                    <Input
                      label="对比值"
                      value={String(cond.value ?? '')}
                      onChange={(e) => updateCond(groupIndex, condIndex, { value: e.target.value })}
                    />
                  )}
                </div>
              </div>
            ))}
            <div>
              <Button variant="secondary" size="sm" icon={PlusIcon} onClick={() => addCond(groupIndex)}>
                添加子条件
              </Button>
            </div>
          </div>
        ))
      )}
    </div>
  )
}
