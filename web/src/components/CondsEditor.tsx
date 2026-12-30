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


const COND_TYPE_DESCRIPTIONS: Record<string, string> = {
  'url-extension': '根据URL中的文件路径扩展名进行过滤。',
  'url-eq-index': '检查URL路径是为"/"。',
  'url-all': '全站所有URL。',
  'url-prefix': '根据URL中的文件路径前缀进行过滤。',
  'url-eq': '检查URL中的文件路径是否一致。',
  'url-regexp': '使用正则表达式检查URL中的文件路径是否一致。',
  'url-wildcard-match': '使用通配符检查URL中的文件路径是否一致。',
  'user-agent-regexp': '使用正则表达式检查User-Agent中是否含有某些浏览器和系统标识。',
  params: '根据参数值进行匹配。',
  'url-not-extension': '根据URL中的文件路径扩展名进行过滤。',
  'url-not-prefix': '根据URL中的文件路径前缀进行过滤。',
  'url-not-eq': '检查URL中的文件路径是否一致。',
  'url-not-regexp': '使用正则表达式检查URL中的文件路径是否一致，如果一致，则不匹配。',
  'user-agent-not-regexp': '使用正则表达式检查User-Agent中是否含有某些浏览器和系统标识，如果含有，则不匹配。',
  'mime-type': '根据服务器返回的内容的MimeType进行过滤。注意：当用于缓存条件时，此条件需要结合别的请求条件使用。',
}

const COND_OPERATOR_DESCRIPTIONS: Record<string, string> = {
  regexp: '判断是否正则表达式匹配。',
  'not regexp': '判断是否正则表达式不匹配。',
  'wildcard match': '判断是否和指定的通配符匹配。',
  'wildcard not match': '判断是否和指定的通配符不匹配。',
  eq: '使用字符串对比参数值是否相等于某个值。',
  prefix: '参数值包含某个前缀。',
  suffix: '参数值包含某个后缀。',
  contains: '参数值包含另外一个字符串。',
  'not contains': '参数值不包含另外一个字符串。',
  not: '使用字符串对比参数值是否不相等于某个值。',
  in: '判断参数值在某个列表中。',
  'not in': '判断参数值不在某个列表中。',
  'file ext': '判断小写的扩展名（不带点）在某个列表中。',
  'mime type': '判断MimeType在某个列表中，支持类似于image/*的语法。',
  'version range': '判断版本号在某个范围内，格式为version1,version2。',
  'eq int': '将参数转换为整数数字后进行对比。',
  'eq float': '将参数转换为可以有小数的浮点数字进行对比。',
  gt: '将参数转换为数字进行对比。',
  gte: '将参数转换为数字进行对比。',
  lt: '将参数转换为数字进行对比。',
  lte: '将参数转换为数字进行对比。',
  'mod 10': '对整数参数值取模，除数为10，对比值为余数。',
  'mod 100': '对整数参数值取模，除数为100，对比值为余数。',
  mod: '对整数参数值取模，对比值格式为：除数,余数，比如10,1。',
  'eq ip': '将参数转换为IP进行对比。',
  'gt ip': '将参数转换为IP进行对比。',
  'gte ip': '将参数转换为IP进行对比。',
  'lt ip': '将参数转换为IP进行对比。',
  'lte ip': '将参数转换为IP进行对比。',
  'ip range': 'IP在某个范围之内，范围格式可以是英文逗号分隔的开始IP,结束IP，比如192.168.1.100,192.168.2.200，或者CIDR格式的ip/bits，比如192.168.2.1/24。',
  'ip mod 10': '对IP参数值取模，除数为10，对比值为余数。',
  'ip mod 100': '对IP参数值取模，除数为100，对比值为余数。',
  'ip mod': '对IP参数值取模，对比值格式为：除数,余数，比如10,1。',
}

const COND_VALUE_TYPE_DESCRIPTIONS: Record<string, string> = {
  'url-prefix': 'URL前缀，有此前缀的URL都将会被匹配，通常以/开头，比如/static、/images，不需要带域名。',
  'url-not-prefix': '要排除的URL前缀，有此前缀的URL都将会被匹配，通常以/开头，比如/static、/images，不需要带域名。',
  'url-eq-index': '检查URL路径是为/，不需要带域名。',
  'url-all': '支持全站所有URL。',
  'url-eq': '完整的URL路径，通常以/开头，比如/static/ui.js，不需要带域名。',
  'url-not-eq': '要排除的完整的URL路径，通常以/开头，比如/static/ui.js，不需要带域名。',
  'url-regexp': '匹配URL的正则表达式，比如^/static/(.*).js$，不需要带域名。',
  'url-not-regexp': '不要匹配URL的正则表达式，意即只要匹配成功则排除此条件，比如^/static/(.*).js$，不需要带域名。',
  'url-wildcard-match': '匹配URL的通配符，用星号（*）表示任意字符，比如（/images/*.png、/static/*，不需要带域名。',
  'user-agent-regexp': '匹配User-Agent的正则表达式，比如Android|iPhone。',
  'user-agent-not-regexp': '匹配User-Agent的正则表达式，比如Android|iPhone，如果匹配，则排除此条件。',
  'url-extension': '扩展名需要包含点（.）符号，例如.jpg、.png之类；多个扩展名用逗号分割。',
  'url-not-extension': '扩展名需要包含点（.）符号，例如.jpg、.png之类。',
  'mime-type': '服务器返回的内容的MimeType，比如text/html、image/*等。',
}

const COND_VALUE_OPERATOR_DESCRIPTIONS: Record<string, string> = {
  regexp: '要匹配的正则表达式，比如^/static/(.+).js。',
  'not regexp': '要匹配的正则表达式，比如^/static/(.+).js。',
  'eq int': '要对比的数字。',
  'eq float': '要对比的数字。',
  gt: '要对比的数字。',
  gte: '要对比的数字。',
  lt: '要对比的数字。',
  lte: '要对比的数字。',
  'mod 10': '参数值除以10的余数，在0-9之间。',
  'mod 100': '参数值除以100的余数，在0-99之间。',
  eq: '和参数值一致的字符串。',
  not: '和参数值不一致的字符串。',
  prefix: '参数值的前缀。',
  suffix: '参数值的后缀为此字符串。',
  contains: '参数值包含此字符串。',
  'not contains': '参数值不包含此字符串。',
  in: '添加参数值列表。',
  'not in': '添加参数值列表。',
  'file ext': '添加扩展名列表，比如png、html，不包括点。',
  'mime type': '添加MimeType列表，类似于text/html、image/*。',
  'eq ip': '要对比的IP。',
  'gt ip': '要对比的IP。',
  'gte ip': '要对比的IP。',
  'lt ip': '要对比的IP。',
  'lte ip': '要对比的IP。',
  'ip range': '要对比的IP。',
  'ip mod 10': '参数中IP转换成整数后除以10的余数，在0-9之间。',
  'ip mod 100': '参数中IP转换成整数后除以100的余数，在0-99之间。',
}

function getCondValueDescription(cond: RequestCond): string {
  const type = String(cond.type ?? '')
  if (COND_VALUE_TYPE_DESCRIPTIONS[type]) return COND_VALUE_TYPE_DESCRIPTIONS[type]
  const op = String(cond.operator ?? '')
  return COND_VALUE_OPERATOR_DESCRIPTIONS[op] ?? ''
}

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
        <div className="flex flex-col gap-1">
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
          <Text variant="secondary" size="xs">
            {config.connector === 'and' ? '需要满足所有条件分组。' : '只要满足其中一个条件分组即可。'}
          </Text>
        </div>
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
              <div className="flex flex-col gap-1">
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
                <Text variant="secondary" size="xs">
                  {group.connector === 'and' ? '必须满足所有条件才能成立。' : '只要满足其中一个条件即可成立。'}
                </Text>
              </div>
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
                  <div className="flex flex-col gap-1">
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
                    <Text variant="secondary" size="xs">
                      {cond.type
                        ? COND_TYPE_DESCRIPTIONS[String(cond.type)] || '根据参数值进行匹配。'
                        : '根据参数值进行匹配。'}
                    </Text>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Select
                      label="运算符"
                      value={cond.operator || 'eq'}
                      onValueChange={(v) => updateCond(groupIndex, condIndex, { operator: String(v ?? 'eq') })}
                      items={COND_OPERATORS}
                      className="w-52"
                    />
                    <Text variant="secondary" size="xs">
                      {COND_OPERATOR_DESCRIPTIONS[String(cond.operator || 'eq')] || ''}
                    </Text>
                  </div>
                  <Switch
                    label="请求条件"
                    checked={cond.isRequest !== false}
                    onCheckedChange={(checked) => updateCond(groupIndex, condIndex, { isRequest: checked })}
                  />
                  <div className="flex flex-col gap-1">
                    <Switch
                      label="不区分大小写"
                      checked={Boolean(cond.isCaseInsensitive)}
                      onCheckedChange={(checked) => updateCond(groupIndex, condIndex, { isCaseInsensitive: checked })}
                    />
                    <Text variant="secondary" size="xs">选中后表示对比时忽略参数值的大小写。</Text>
                  </div>
                  <Switch
                    label="反向"
                    checked={Boolean(cond.isReverse)}
                    onCheckedChange={(checked) => updateCond(groupIndex, condIndex, { isReverse: checked })}
                  />
                  <IconActionButton label="删除条件" icon={TrashIcon} onClick={() => removeCond(groupIndex, condIndex)} />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <Input
                      label="参数/变量"
                      placeholder="例如 ${requestPath} 或 ${arg.name}"
                      value={String(cond.param ?? '')}
                      onChange={(e) => updateCond(groupIndex, condIndex, { param: e.target.value })}
                    />
                    <Text variant="secondary" size="xs">{'其中可以使用变量，类似于${requestPath}，也可以是多个变量的组合。'}</Text>
                  </div>
                  {ARRAY_OPERATORS.has(String(cond.operator ?? '')) ? (
                    <div className="flex flex-col gap-1">
                      <Textarea
                        label="对比值（每行一个，如 txt / jpg / text/*）"
                        rows={3}
                        value={parseArrayValue(String(cond.value ?? '')).join('\n')}
                        onChange={(e) =>
                          updateCond(groupIndex, condIndex, { value: serializeArrayValue(e.target.value) })
                        }
                      />
                      {getCondValueDescription(cond) && (
                        <Text variant="secondary" size="xs">{getCondValueDescription(cond)}</Text>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      <Input
                        label="对比值"
                        value={String(cond.value ?? '')}
                        onChange={(e) => updateCond(groupIndex, condIndex, { value: e.target.value })}
                      />
                      {getCondValueDescription(cond) && (
                        <Text variant="secondary" size="xs">{getCondValueDescription(cond)}</Text>
                      )}
                    </div>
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
