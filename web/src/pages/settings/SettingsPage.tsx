import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { FileUploadField } from '@/components/FileUploadField'
import { OptionSelector } from '@/components/OptionSelector'
import { ErrorBanner, LoadingState, SuccessBanner } from '@/components/common'

interface TimeZoneLocation {
  name: string
  offset: string
  group: string
}

interface UIConfig {
  productName: string
  showVersion: boolean
  version: string
  showFinance: boolean
  faviconFileId: number
  logoFileId: number
  defaultPageSize: number
  timeZone: string
  dnsResolver: { type: string }
}

interface SecurityConfig {
  frame: string
  allowCountryIds: number[]
  allowProvinceIds: number[]
  allowLocal: boolean
  allowIPs: string[]
  allowRememberLogin: boolean
  denySearchEngines: boolean
  denySpiders: boolean
  allowDomains: string[]
  checkClientFingerprint: boolean
  checkClientRegion: boolean
  clientIPHeaderNames: string
  clientIPHeaderOnly: boolean
}

interface UpdatesConfig {
  autoCheck: boolean
  ignoredVersion: string
  currentVersion: string
  newVersion: string
  newVersionDownloadURL: string
}

interface UpdateCheckResult {
  isOk: boolean
  message: string
  hasNew?: boolean
  version?: string
  dlURL?: string
  day?: string
  description?: string
  docURL?: string
}

export function SettingsPage() {
  const location = useLocation()
  const queryTab = new URLSearchParams(location.search).get('tab')
  const tab =
    location.pathname.endsWith('/updates') || queryTab === 'updates'
      ? 'updates'
      : location.pathname.endsWith('/security') || queryTab === 'security'
        ? 'security'
        : 'ui'
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [ui, setUi] = useState<UIConfig>({
    productName: '',
    showVersion: true,
    version: '',
    showFinance: false,
    faviconFileId: 0,
    logoFileId: 0,
    defaultPageSize: 10,
    timeZone: 'Asia/Shanghai',
    dnsResolver: { type: 'default' },
  })
  const [timeZoneLocations, setTimeZoneLocations] = useState<TimeZoneLocation[]>([])
  const [sec, setSec] = useState<SecurityConfig>({
    frame: 'SAMEORIGIN',
    allowCountryIds: [],
    allowProvinceIds: [],
    allowLocal: false,
    allowIPs: [],
    allowRememberLogin: true,
    denySearchEngines: false,
    denySpiders: false,
    allowDomains: [],
    checkClientFingerprint: true,
    checkClientRegion: false,
    clientIPHeaderNames: '',
    clientIPHeaderOnly: false,
  })
  const [updates, setUpdates] = useState<UpdatesConfig>({
    autoCheck: true,
    ignoredVersion: '',
    currentVersion: '',
    newVersion: '',
    newVersionDownloadURL: '',
  })
  const [checking, setChecking] = useState(false)
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null)
  const [upgrading, setUpgrading] = useState(false)
  const [upgradingDB, setUpgradingDB] = useState(false)
  const [upgradeProgress, setUpgradeProgress] = useState(0)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [uiRes, secRes, updRes] = await Promise.allSettled([
        api.get<UIConfig>('/settings/ui'),
        api.get<SecurityConfig>('/settings/security'),
        api.get<UpdatesConfig>('/settings/updates'),
      ])
      if (uiRes.status === 'fulfilled') {
        const value = uiRes.value as UIConfig & { timeZoneLocations?: TimeZoneLocation[] }
        setUi({
          productName: value.productName || '',
          showVersion: Boolean(value.showVersion),
          version: value.version || '',
          showFinance: Boolean(value.showFinance),
          faviconFileId: Number(value.faviconFileId) || 0,
          logoFileId: Number(value.logoFileId) || 0,
          defaultPageSize: Number(value.defaultPageSize) || 10,
          timeZone: value.timeZone || 'Asia/Shanghai',
          dnsResolver: { type: value.dnsResolver?.type || 'default' },
        })
        setTimeZoneLocations(Array.isArray(value.timeZoneLocations) ? value.timeZoneLocations : [])
      }
      if (secRes.status === 'fulfilled') {
        setSec({
          frame: secRes.value.frame || '',
          allowCountryIds: secRes.value.allowCountryIds || [],
          allowProvinceIds: secRes.value.allowProvinceIds || [],
          allowLocal: Boolean(secRes.value.allowLocal),
          allowIPs: secRes.value.allowIPs || [],
          allowRememberLogin: Boolean(secRes.value.allowRememberLogin),
          denySearchEngines: Boolean(secRes.value.denySearchEngines),
          denySpiders: Boolean(secRes.value.denySpiders),
          allowDomains: secRes.value.allowDomains || [],
          checkClientFingerprint: Boolean(secRes.value.checkClientFingerprint),
          checkClientRegion: Boolean(secRes.value.checkClientRegion),
          clientIPHeaderNames: secRes.value.clientIPHeaderNames || '',
          clientIPHeaderOnly: Boolean(secRes.value.clientIPHeaderOnly),
        })
      }
      if (updRes.status === 'fulfilled') setUpdates(updRes.value)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载系统设置失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function saveUI() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put('/settings/ui', ui)
      setNotice('保存成功')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function saveSecurity() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put('/settings/security', sec)
      setNotice('保存成功')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function saveUpdates() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put('/settings/updates', {
        autoCheck: updates.autoCheck,
        ignoredVersion: updates.ignoredVersion,
      })
      setNotice('保存成功')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function checkUpdates() {
    setChecking(true)
    setError('')
    setUpdateResult(null)
    try {
      const res = await api.post<{ result: UpdateCheckResult }>('/settings/updates/check')
      setUpdateResult(res.result)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '检查更新失败')
    } finally {
      setChecking(false)
    }
  }

  async function ignoreVersion(version: string) {
    setSaving(true)
    setError('')
    try {
      await api.post('/settings/updates/ignore', { version })
      setUpdateResult(null)
      setNotice('已忽略版本 v' + version)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '忽略版本失败')
    } finally {
      setSaving(false)
    }
  }

  async function resetIgnoredVersion() {
    setSaving(true)
    setError('')
    try {
      await api.post('/settings/updates/reset-ignored')
      setNotice('已重置忽略版本')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '重置失败')
    } finally {
      setSaving(false)
    }
  }

  async function installUpdate(url: string) {
    setSaving(true)
    setError('')
    setNotice('')
    setUpgrading(true)
    setUpgradingDB(false)
    setUpgradeProgress(0)
    const timer = window.setInterval(() => {
      api
        .get<{ isUpgrading: boolean; isUpgradingDB: boolean; upgradeProgress: string }>('/settings/updates/upgrade')
        .then((res) => {
          setUpgrading(Boolean(res.isUpgrading))
          setUpgradingDB(Boolean(res.isUpgradingDB))
          setUpgradeProgress(Number(res.upgradeProgress) || 0)
        })
        .catch(() => {})
    }, 2000)
    try {
      await api.post('/settings/updates/upgrade', { url })
      setNotice('下载覆盖成功, 当前管理系统将会尝试自动重启, 请刷新页面查看重启状态')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '下载安装新版本失败')
    } finally {
      window.clearInterval(timer)
      setUpgrading(false)
      setSaving(false)
      void load()
    }
  }

  if (loading) return <LoadingState />

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      {tab === 'ui' && (
        <LayerCard className="p-6">
          <div className="flex max-w-xl flex-col gap-4">
            <div className="flex flex-col gap-1">
              <Input
                label="产品名称 *"
                value={ui.productName}
                onChange={(e) => setUi({ ...ui, productName: e.target.value })}
              />
              <Text variant="secondary" size="xs">{'可以使用变量 ${product.name} 在网页里展示此名称，建议仅包含英文和数字字符。'}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input
                label="定制版本号"
                value={ui.version}
                onChange={(e) => setUi({ ...ui, version: e.target.value })}
              />
              <Text variant="secondary" size="xs">定制自己的版本号，留空表示使用系统自带的版本号。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Switch
                label="显示版本号"
                checked={ui.showVersion}
                onCheckedChange={(v) => setUi({ ...ui, showVersion: v })}
              />
              <Text variant="secondary" size="xs">选中后，在界面中显示系统版本号。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Switch
                label="显示财务相关功能"
                checked={ui.showFinance}
                onCheckedChange={(v) => setUi({ ...ui, showFinance: v })}
              />
              <Text variant="secondary" size="xs">选中后，表示在菜单中显示财务管理功能。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <FileUploadField
                label="浏览器图标"
                accept=".png,image/png"
                fileId={ui.faviconFileId}
                previewUrl={ui.faviconFileId ? `/api/v1/ui/image/${ui.faviconFileId}` : undefined}
                onUploaded={(file) => setUi({ ...ui, faviconFileId: file.fileId })}
                onClear={() => setUi({ ...ui, faviconFileId: 0 })}
              />
              <Text variant="secondary" size="xs">在浏览器标签栏显示的图标，请使用PNG格式。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <FileUploadField
                label="Logo"
                accept=".png,image/png"
                fileId={ui.logoFileId}
                previewUrl={ui.logoFileId ? `/api/v1/ui/image/${ui.logoFileId}` : undefined}
                onUploaded={(file) => setUi({ ...ui, logoFileId: file.fileId })}
                onClear={() => setUi({ ...ui, logoFileId: 0 })}
              />
              <Text variant="secondary" size="xs">显示在系统界面上的图标，请使用PNG格式。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input
                label="每页显示数"
                type="number"
                value={String(ui.defaultPageSize)}
                onChange={(e) => setUi({ ...ui, defaultPageSize: Number(e.target.value) || 10 })}
              />
              <Text variant="secondary" size="xs">在有分页的地方每页显示数量；不能超过100。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Select
                label="时区"
                value={ui.timeZone}
                onValueChange={(v) => setUi({ ...ui, timeZone: String(v ?? 'Asia/Shanghai') })}
                items={
                  timeZoneLocations.length > 0
                    ? timeZoneLocations.map((item) => ({
                        value: item.name,
                        label: `${item.name} (${item.offset})`,
                      }))
                    : [{ value: 'Asia/Shanghai', label: 'Asia/Shanghai (+08:00)' }]
                }
              />
              <Text variant="secondary" size="xs">当前管理系统显示时间使用的时区。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Select
                label="使用的DNS解析库"
                value={ui.dnsResolver.type}
                onValueChange={(v) => setUi({ ...ui, dnsResolver: { type: String(v ?? 'default') } })}
                items={[
                  { value: 'default', label: '默认' },
                  { value: 'cgo', label: 'CGO' },
                  { value: 'goNative', label: 'Go原生' },
                ]}
              />
              <Text variant="secondary" size="xs">当前管理系统使用的DNS解析库；修改此项配置后，需要重启管理系统进程才会生效；通常不需要修改；如要修改，请在专家指导下进行。</Text>
            </div>
            <div>
              <Button variant="primary" loading={saving} onClick={saveUI}>
                保存
              </Button>
            </div>
          </div>
        </LayerCard>
      )}

      {tab === 'security' && (
        <LayerCard className="p-6">
          <div className="flex max-w-xl flex-col gap-4">
            <Text variant="secondary" size="xs">当前安全设置只适用于管理系统，对用户网站没有任何影响。</Text>
            <div className="flex flex-col gap-1">
              <Select
                label="Frame嵌套条件"
                value={sec.frame}
                onValueChange={(v) => setSec({ ...sec, frame: String(v ?? '') })}
                items={[
                  { value: '', label: '不限制' },
                  { value: 'SAMEORIGIN', label: '仅限同域名' },
                ]}
              />
              <Text variant="secondary" size="xs">当前服务被别的网页框架嵌套的条件限制。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <OptionSelector
                kind="countries"
                label="允许访问的国家和地区"
                value={sec.allowCountryIds}
                onChange={(next) => setSec({ ...sec, allowCountryIds: next })}
              />
              <Text variant="secondary" size="xs">设置后，只有这些国家和地区才能访问管理界面，如果不设置表示没有限制。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <OptionSelector
                kind="provinces"
                label="允许访问的省份（中国）"
                value={sec.allowProvinceIds}
                onChange={(next) => setSec({ ...sec, allowProvinceIds: next })}
              />
              <Text variant="secondary" size="xs">设置后，只有这些省份才能访问管理界面，如果不设置表示没有限制。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Textarea
                label="允许访问的 IP（每行一个，支持 CIDR）"
                rows={3}
                value={sec.allowIPs.join('\n')}
                onChange={(e) =>
                  setSec({
                    ...sec,
                    allowIPs: e.target.value
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
              <Text variant="secondary" size="xs">如果不为空，则仅仅允许这些IP访问，其他的IP访问时会被拒绝。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Switch
                label="允许局域网访问"
                checked={sec.allowLocal}
                onCheckedChange={(v) => setSec({ ...sec, allowLocal: v })}
              />
              <Text variant="secondary" size="xs">选中表示总是允许在本机和局域网访问，不需要其他限制条件。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Switch
                label="允许记住登录"
                checked={sec.allowRememberLogin}
                onCheckedChange={(v) => setSec({ ...sec, allowRememberLogin: v })}
              />
              <Text variant="secondary" size="xs">选中表示允许在登录界面可以选择记住登录。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-end gap-2">
                <Input
                  label="自定义客户端IP报头"
                  className="flex-1"
                  value={sec.clientIPHeaderNames}
                  onChange={(e) => setSec({ ...sec, clientIPHeaderNames: e.target.value })}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setSec({ ...sec, clientIPHeaderNames: 'X-Forwarded-For X-Real-IP True-Client-IP Client-IP' })}
                >
                  填入默认
                </Button>
              </div>
              <Text variant="secondary" size="xs">可以通过此报头获取客户端IP，类似于 X-Forwarded-For X-Real-IP True-Client-IP Client-IP，用于使用反向代理访问管理系统的情形；如果有多个报头可以使用空格隔开。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Switch
                label="仅从自定义报头中获取IP"
                checked={sec.clientIPHeaderOnly}
                onCheckedChange={(v) => setSec({ ...sec, clientIPHeaderOnly: v })}
              />
              <Text variant="secondary" size="xs">选中后，表示仅从自定义报头中获取IP，意味着客户端必须使用反向代理访问当前系统，不允许直接访问。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Switch
                label="禁止搜索引擎"
                checked={sec.denySearchEngines}
                onCheckedChange={(v) => setSec({ ...sec, denySearchEngines: v })}
              />
              <Text variant="secondary" size="xs">禁止常见的搜索引擎访问。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Switch
                label="禁止爬虫"
                checked={sec.denySpiders}
                onCheckedChange={(v) => setSec({ ...sec, denySpiders: v })}
              />
              <Text variant="secondary" size="xs">禁止常见的爬虫访问。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Textarea
                label="允许访问的域名"
                rows={2}
                value={sec.allowDomains.join('\n')}
                onChange={(e) =>
                  setSec({
                    ...sec,
                    allowDomains: e.target.value
                      .split(/[\n,]+/)
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
              <Text variant="secondary" size="xs">只允许通过这些域名（或者IP作为主机地址）访问当前管理系统，不填表示没有限制。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Switch
                label="校验客户端浏览器指纹"
                checked={sec.checkClientFingerprint}
                onCheckedChange={(v) => setSec({ ...sec, checkClientFingerprint: v })}
              />
              <Text variant="secondary" size="xs">选中后，表示每次管理员访问时都检查客户端相关信息是否跟登录时一致；如果客户端IP或User-Agent信息变化比较频繁，请不要启用此选项；如果当前系统下游有反向代理设置，请设置当前表单中的“自定义客户端IP报头”选项。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Switch
                label="校验客户端 IP 区域变更"
                checked={sec.checkClientRegion}
                onCheckedChange={(v) => setSec({ ...sec, checkClientRegion: v })}
              />
              <Text variant="secondary" size="xs">选中后，表示每次管理员访问时都检查客户端所在地理区域是否和登录时一致；如果客户端所处地理区域变化比较频繁，请不要启用此选项；如果当前系统下游有反向代理设置，请设置当前表单中的“自定义客户端IP报头”选项。</Text>
            </div>
            <div>
              <Button variant="primary" loading={saving} onClick={saveSecurity}>
                保存
              </Button>
            </div>
          </div>
        </LayerCard>
      )}

      {tab === 'updates' && (
        <div className="flex max-w-2xl flex-col gap-4">
          <div className="divide-y divide-kumo-line rounded-xl border border-kumo-line bg-kumo-base">
            <div className="flex items-center justify-between gap-4 px-4 py-4">
              <div className="flex flex-col gap-1">
                <div className="text-sm font-medium text-kumo-default">当前版本</div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">v{updates.currentVersion}</Badge>
                  {updates.newVersion && !updateResult?.hasNew && (
                    <Badge variant="success">可用新版本 v{updates.newVersion}</Badge>
                  )}
                </div>
              </div>
              <Button variant="secondary" size="sm" loading={checking} onClick={() => void checkUpdates()}>
                检查更新
              </Button>
            </div>

            {updates.ignoredVersion && (
              <div className="flex items-center justify-between gap-4 px-4 py-4">
                <div className="flex flex-col gap-1">
                  <div className="text-sm font-medium text-kumo-default">已忽略版本</div>
                  <Text variant="secondary" size="xs">
                    v{updates.ignoredVersion}
                  </Text>
                </div>
                <Button variant="secondary" size="sm" loading={saving} onClick={() => void resetIgnoredVersion()}>
                  重置
                </Button>
              </div>
            )}

            <div className="flex items-center justify-between gap-4 px-4 py-4">
              <div className="flex flex-col gap-0.5">
                <div className="text-sm font-medium text-kumo-default">自动检查版本更新</div>
                <Text variant="secondary" size="xs">
                  选中后系统将定时检查是否有新版本更新。
                </Text>
              </div>
              <Switch
                checked={updates.autoCheck}
                onCheckedChange={(v) => setUpdates({ ...updates, autoCheck: v })}
              />
            </div>

            {(upgrading || upgradingDB || updateResult) && (
              <div className="flex flex-col gap-3 px-4 py-4">
                {(upgrading || upgradingDB) && (
                  <Text variant="secondary" size="sm">
                    {upgradingDB
                      ? '正在升级数据库...'
                      : `正在下载并升级到新版本，请耐心等待 ${upgradeProgress.toFixed(2)}% ...`}
                  </Text>
                )}
                {updateResult && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Text variant={updateResult.isOk ? 'success' : 'secondary'} size="sm">
                        {updateResult.message}
                      </Text>
                      {updateResult.hasNew && updateResult.version && updateResult.dlURL && (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            loading={upgrading}
                            onClick={() => void installUpdate(updateResult.dlURL || '')}
                          >
                            安装此版本
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={saving}
                            onClick={() => void ignoreVersion(updateResult.version || '')}
                          >
                            忽略此版本
                          </Button>
                        </div>
                      )}
                    </div>
                    {updateResult.hasNew && updateResult.day && (
                      <Text variant="secondary" size="xs">
                        发布日期：{updateResult.day}
                      </Text>
                    )}
                    {updateResult.hasNew && updateResult.description && (
                      <pre className="whitespace-pre-wrap break-all rounded-lg bg-kumo-recessed p-3 text-xs text-kumo-subtle">
                        {updateResult.description}
                      </pre>
                    )}
                    {updateResult.hasNew && updateResult.docURL && (
                      <Text variant="secondary" size="xs">
                        完整变更说明：{updateResult.docURL}
                      </Text>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div>
            <Button variant="primary" loading={saving} onClick={() => void saveUpdates()}>
              保存
            </Button>
          </div>
        </div>
      )}

    </div>
  )
}
