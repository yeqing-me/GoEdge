import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '@/api/client'
import { ErrorBanner, LoadingState, PageHeader, SuccessBanner } from '@/components/common'

interface ProfileConfig {
  id: number
  username: string
  fullname: string
}

export function ProfilePage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [profile, setProfile] = useState<ProfileConfig>({ id: 0, username: '', fullname: '' })
  const [newPassword, setNewPassword] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<ProfileConfig>('/settings/profile')
      setProfile(res)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载个人资料失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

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
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title="个人资料" />

      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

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
    </div>
  )
}
