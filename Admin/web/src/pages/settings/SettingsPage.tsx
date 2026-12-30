import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ErrorBanner, LoadingState, PageHeader, SuccessBanner } from '@/components/common'

interface UIConfig {
  productName: string
  adminSystemName: string
  showVersion: boolean
  version: string
  showOpenSourceInfo: boolean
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

interface ProfileConfig {
  id: number
  username: string
  fullname: string
}

export function SettingsPage() {
  const location = useLocation()
  const queryTab = new URLSearchParams(location.search).get('tab')
  const initialTab =
    queryTab === 'security' || queryTab === 'updates' || queryTab === 'profile'
      ? queryTab
      : location.pathname.endsWith('/profile')
        ? 'profile'
        : location.pathname.endsWith('/updates')
          ? 'updates'
          : 'ui'

  const [tab, setTab] = useState(initialTab)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [ui, setUi] = useState<UIConfig>({
    productName: '',
    adminSystemName: '',
    showVersion: true,
    version: '',
    showOpenSourceInfo: true,
  })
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
  const [profile, setProfile] = useState<ProfileConfig>({ id: 0, username: '', fullname: '' })
  const [newPassword, setNewPassword] = useState('')
  const [checking, setChecking] = useState(false)
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null)
  const [upgrading, setUpgrading] = useState(false)
  const [upgradingDB, setUpgradingDB] = useState(false)
  const [upgradeProgress, setUpgradeProgress] = useState(0)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [pRes, uiRes, secRes, updRes] = await Promise.allSettled([
        api.get<ProfileConfig>('/settings/profile'),
        api.get<UIConfig>('/settings/ui'),
        api.get<SecurityConfig>('/settings/security'),
        api.get<UpdatesConfig>('/settings/updates'),
      ])
      if (pRes.status === 'fulfilled') setProfile(pRes.value)
      if (uiRes.status === 'fulfilled') setUi(uiRes.value)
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
      setNotice('界面设置已保存')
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
      setNotice('安全设置已保存')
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
      setNotice('更新检查设置已保存')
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

  async function saveProfile() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put('/settings/profile', {
        fullname: profile.fullname,
        username: profile.username,
        password: newPassword,
      })
      setNewPassword('')
      setNotice('个人资料与登录信息已更新')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader title="系统设置" description="管理界面品牌、安全策略、版本更新与个人资料" />

      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      <Tabs
        variant="underline"
        value={tab}
        onValueChange={setTab}
        tabs={[
          { value: 'ui', label: '界面设置' },
          { value: 'security', label: '安全设置' },
          { value: 'updates', label: '版本更新' },
          { value: 'profile', label: '个人资料' },
        ]}
      />

      {tab === 'ui' && (
        <LayerCard className="p-6">
          <div className="flex max-w-xl flex-col gap-4">
            <Input
              label="产品名称"
              value={ui.productName}
              onChange={(e) => setUi({ ...ui, productName: e.target.value })}
            />
            <Input
              label="管理系统标题"
              value={ui.adminSystemName}
              onChange={(e) => setUi({ ...ui, adminSystemName: e.target.value })}
            />
            <Input
              label="自定义版本号（留空显示实际版本）"
              value={ui.version}
              onChange={(e) => setUi({ ...ui, version: e.target.value })}
            />
            <Switch
              label="显示版本号"
              checked={ui.showVersion}
              onCheckedChange={(v) => setUi({ ...ui, showVersion: v })}
            />
            <div>
              <Button variant="primary" loading={saving} onClick={saveUI}>
                保存界面设置
              </Button>
            </div>
          </div>
        </LayerCard>
      )}

      {tab === 'security' && (
        <LayerCard className="p-6">
          <div className="flex max-w-xl flex-col gap-4">
            <Input
              label="X-Frame-Options（留空表示不限制，或 SAMEORIGIN）"
              value={sec.frame}
              onChange={(e) => setSec({ ...sec, frame: e.target.value })}
            />
            <Textarea
              label="允许访问的国家/地区 ID（逗号或换行分隔）"
              rows={2}
              value={sec.allowCountryIds.join(', ')}
              onChange={(e) =>
                setSec({
                  ...sec,
                  allowCountryIds: e.target.value
                    .split(/[\s,]+/)
                    .map((s) => Number(s))
                    .filter((n) => Number.isFinite(n) && n > 0),
                })
              }
            />
            <Textarea
              label="允许访问的省份 ID（逗号或换行分隔）"
              rows={2}
              value={sec.allowProvinceIds.join(', ')}
              onChange={(e) =>
                setSec({
                  ...sec,
                  allowProvinceIds: e.target.value
                    .split(/[\s,]+/)
                    .map((s) => Number(s))
                    .filter((n) => Number.isFinite(n) && n > 0),
                })
              }
            />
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
            <Switch
              label="允许局域网访问"
              checked={sec.allowLocal}
              onCheckedChange={(v) => setSec({ ...sec, allowLocal: v })}
            />
            <Switch
              label="允许登录时勾选「记住登录」"
              checked={sec.allowRememberLogin}
              onCheckedChange={(v) => setSec({ ...sec, allowRememberLogin: v })}
            />
            <div className="flex items-end gap-2">
              <Input
                label="自定义客户端 IP 报头（空格分隔）"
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
            <Switch
              label="仅从自定义报头中获取 IP"
              checked={sec.clientIPHeaderOnly}
              onCheckedChange={(v) => setSec({ ...sec, clientIPHeaderOnly: v })}
            />
            <Switch
              label="禁止搜索引擎"
              checked={sec.denySearchEngines}
              onCheckedChange={(v) => setSec({ ...sec, denySearchEngines: v })}
            />
            <Switch
              label="禁止爬虫"
              checked={sec.denySpiders}
              onCheckedChange={(v) => setSec({ ...sec, denySpiders: v })}
            />
            <Textarea
              label="允许访问的域名（每行一个）"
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
            <Switch
              label="校验客户端浏览器指纹"
              checked={sec.checkClientFingerprint}
              onCheckedChange={(v) => setSec({ ...sec, checkClientFingerprint: v })}
            />
            <Switch
              label="校验客户端 IP 区域变更"
              checked={sec.checkClientRegion}
              onCheckedChange={(v) => setSec({ ...sec, checkClientRegion: v })}
            />
            <div>
              <Button variant="primary" loading={saving} onClick={saveSecurity}>
                保存安全设置
              </Button>
            </div>
          </div>
        </LayerCard>
      )}

      {tab === 'updates' && (
        <LayerCard className="p-6">
          <div className="flex max-w-xl flex-col gap-4">
            {(upgrading || upgradingDB) && (
              <Text variant="secondary" size="sm">
                {upgradingDB ? '正在升级数据库...' : `正在下载并升级到新版本, 请耐心等待 ${upgradeProgress.toFixed(2)}% ...`}
              </Text>
            )}
            <div className="flex items-center justify-between">
              <Text variant="secondary" size="sm">
                当前已安装版本
              </Text>
              <Badge variant="secondary">v{updates.currentVersion}</Badge>
            </div>
            {updates.ignoredVersion && (
              <div className="flex items-center justify-between">
                <Text variant="secondary" size="sm">
                  已忽略版本 v{updates.ignoredVersion}
                </Text>
                <Button variant="ghost" size="sm" loading={saving} onClick={() => void resetIgnoredVersion()}>
                  重置
                </Button>
              </div>
            )}
            {updates.newVersion && !updateResult?.hasNew && (
              <div className="flex items-center justify-between">
                <Text variant="secondary" size="sm">
                  可用新版本
                </Text>
                <Badge variant="success">v{updates.newVersion}</Badge>
              </div>
            )}
            <Switch
              label="自动检查版本更新"
              checked={updates.autoCheck}
              onCheckedChange={(v) => setUpdates({ ...updates, autoCheck: v })}
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" loading={saving} onClick={() => void saveUpdates()}>
                保存更新设置
              </Button>
              <Button variant="secondary" loading={checking} onClick={() => void checkUpdates()}>
                检查更新
              </Button>
            </div>
            {updateResult && (
              <div className="flex flex-col gap-2 border-t border-kumo-line pt-4">
                <Text variant={updateResult.isOk ? 'success' : 'secondary'} size="sm">
                  {updateResult.message}
                </Text>
                {updateResult.hasNew && updateResult.version && updateResult.dlURL && (
                  <>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="primary" size="sm" loading={upgrading} onClick={() => void installUpdate(updateResult.dlURL || '')}>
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
                    {updateResult.day && (
                      <Text variant="secondary" size="sm">
                        发布日期: {updateResult.day}
                      </Text>
                    )}
                    {updateResult.description && (
                      <pre className="whitespace-pre-wrap break-all text-sm text-kumo-subtle">{updateResult.description}</pre>
                    )}
                    {updateResult.docURL && (
                      <Text variant="secondary" size="xs">
                        完整变更说明: {updateResult.docURL}
                      </Text>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </LayerCard>
      )}

      {tab === 'profile' && (
        <LayerCard className="p-6">
          <div className="flex max-w-xl flex-col gap-4">
            <Input
              label="用户名"
              value={profile.username}
              onChange={(e) => setProfile({ ...profile, username: e.target.value })}
            />
            <Input
              label="全名 / 显示名称"
              value={profile.fullname}
              onChange={(e) => setProfile({ ...profile, fullname: e.target.value })}
            />
            <Input
              label="新密码（留空表示不修改）"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <div>
              <Button variant="primary" loading={saving} onClick={saveProfile}>
                保存个人资料
              </Button>
            </div>
          </div>
        </LayerCard>
      )}
    </div>
  )
}
