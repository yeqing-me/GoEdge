import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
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
  allowRememberLogin: boolean
  checkClientFingerprint: boolean
  checkClientRegion: boolean
}

interface UpdatesConfig {
  autoCheck: boolean
  ignoredVersion: string
  currentVersion: string
  newVersion: string
  newVersionDownloadURL: string
}

interface ProfileConfig {
  id: number
  username: string
  fullname: string
}

export function SettingsPage() {
  const location = useLocation()
  const initialTab = location.pathname.endsWith('/profile')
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
    allowRememberLogin: true,
    checkClientFingerprint: true,
    checkClientRegion: false,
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
      if (secRes.status === 'fulfilled') setSec(secRes.value)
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
              label="X-Frame-Options"
              value={sec.frame}
              onChange={(e) => setSec({ ...sec, frame: e.target.value })}
            />
            <Switch
              label="允许登录时勾选「记住登录」"
              checked={sec.allowRememberLogin}
              onCheckedChange={(v) => setSec({ ...sec, allowRememberLogin: v })}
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
            <div className="flex items-center justify-between">
              <Text variant="secondary" size="sm">
                当前版本
              </Text>
              <Badge variant="secondary">v{updates.currentVersion}</Badge>
            </div>
            {updates.newVersion && (
              <div className="flex items-center justify-between">
                <Text variant="secondary" size="sm">
                  最新可用版本
                </Text>
                <Badge variant="success">v{updates.newVersion}</Badge>
              </div>
            )}
            <Switch
              label="自动检查版本更新"
              checked={updates.autoCheck}
              onCheckedChange={(v) => setUpdates({ ...updates, autoCheck: v })}
            />
            <div>
              <Button variant="primary" loading={saving} onClick={saveUpdates}>
                保存更新设置
              </Button>
            </div>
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
