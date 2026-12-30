import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { Input } from '@cloudflare/kumo/components/input'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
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

const ALL_MODULES = [
  { code: 'dashboard', label: '仪表盘' },
  { code: 'server', label: '网站列表' },
  { code: 'node', label: '边缘节点' },
  { code: 'dns', label: '域名解析' },
  { code: 'user', label: '平台用户' },
  { code: 'admin', label: '系统用户' },
  { code: 'finance', label: '财务管理' },
  { code: 'log', label: '日志审计' },
  { code: 'setting', label: '系统设置' },
]

interface AdminDetail {
  id: number
  username: string
  fullname: string
  isSuper: boolean
  isOn: boolean
  canLogin: boolean
  modules: string[]
  otpIsOn: boolean
  otpSecret?: string
  hasWeakPassword?: boolean
  accessKeys: { id: number; uniqueId: string; secret: string; description: string; isOn: boolean; accessedTime?: string }[]
}

export function AdminDetailPage() {
  const { adminId = '', section = 'overview' } = useParams()
  const base = `/admins/${adminId}`
  const [admin, setAdmin] = useState<AdminDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [fullname, setFullname] = useState('')
  const [isSuper, setIsSuper] = useState(false)
  const [isOn, setIsOn] = useState(true)
  const [canLogin, setCanLogin] = useState(true)
  const [otpOn, setOtpOn] = useState(false)
  const [modules, setModules] = useState<string[]>([])

  const [keyOpen, setKeyOpen] = useState(false)
  const [keyDesc, setKeyDesc] = useState('')
  const [deleteKeyId, setDeleteKeyId] = useState<number | null>(null)

  const load = useCallback(async () => {
    if (!adminId) return
    setLoading(true)
    setError('')
    try {
      const data = await api.get<AdminDetail>(`/admins/${adminId}`)
      setAdmin(data)
      setUsername(data.username)
      setFullname(data.fullname)
      setIsSuper(data.isSuper)
      setIsOn(data.isOn)
      setCanLogin(data.canLogin)
      setOtpOn(Boolean(data.otpIsOn))
      setModules(data.modules ?? [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载管理员信息失败')
    } finally {
      setLoading(false)
    }
  }, [adminId])
  useEffect(() => {
    void load()
  }, [load])

  async function saveAdmin() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/admins/${adminId}`, { username, password, fullname, isSuper, isOn, canLogin, otpOn, modules })
      setPassword('')
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  async function createKey() {
    setSaving(true)
    try {
      await api.post(`/admins/${adminId}/access-keys`, { description: keyDesc })
      setKeyOpen(false)
      setKeyDesc('')
      setNotice('AccessKey 已创建')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建失败')
    } finally {
      setSaving(false)
    }
  }
  async function toggleKey(keyId: number, next: boolean) {
    try {
      await api.put(`/admins/${adminId}/access-keys/${keyId}`, { isOn: next })
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新失败')
    }
  }
  async function removeKey() {
    if (deleteKeyId === null) return
    setSaving(true)
    try {
      await api.delete(`/admins/${adminId}/access-keys/${deleteKeyId}`)
      setDeleteKeyId(null)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    } finally {
      setSaving(false)
    }
  }

  const groups: SideNavGroup[] = [
    {
      title: '系统用户',
      items: [
        { label: '概述', to: base, end: true },
        { label: '修改资料', to: `${base}/update` },
        { label: 'AccessKey', to: `${base}/accesskeys` },
      ],
    },
    { title: '其他', items: [{ label: '返回系统用户', to: '/admins', end: true }] },
  ]

  return (
    <DetailPageFrame
      sidebar={
        <DetailSidebar
          backTo="/admins"
          backLabel="返回系统用户"
          title={admin ? admin.fullname || admin.username : `管理员 #${adminId}`}
          subtitle={admin?.username}
          groups={groups}
        />
      }
    >
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {loading && !admin ? <LoadingState /> : null}

      {section === 'overview' && admin && (
        <div className="flex flex-col gap-6">
          <Text variant="heading" size="lg" as="h2">
            管理员概述
          </Text>
          <div className="grid grid-cols-2 gap-4 border-t border-kumo-line pt-5 sm:grid-cols-3">
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                用户名
              </Text>
              <Text size="sm">{admin.username}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                全名
              </Text>
              <Text size="sm">{admin.fullname || '-'}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                状态
              </Text>
              <div className="flex flex-wrap gap-1">
                <Badge variant={admin.isOn ? 'success' : 'secondary'}>{admin.isOn ? '启用' : '停用'}</Badge>
                {admin.isSuper && <Badge variant="primary">超级管理员</Badge>}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                登录权限
              </Text>
              <Badge variant={admin.canLogin ? 'success' : 'secondary'}>{admin.canLogin ? '允许登录' : '禁止登录'}</Badge>
              <Text variant="secondary" size="xs">{admin.canLogin ? '允许登录当前管理平台。' : '不允许登录当前管理平台。'}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                两步验证
              </Text>
              <Badge variant={admin.otpIsOn ? 'success' : 'secondary'}>{admin.otpIsOn ? '已开启' : '未开启'}</Badge>
            </div>
          </div>
          {admin.otpIsOn && (
            <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
              <Text variant="heading" as="h3">
                OTP 认证
              </Text>
              <div className="flex flex-wrap items-start gap-4">
                <img
                  src={`/api/v1/admins/${adminId}/otp-qrcode`}
                  alt="OTP 二维码"
                  className="size-48 rounded border border-kumo-line bg-white p-2"
                />
                <div className="flex flex-col gap-2">
                  <Text variant="secondary" size="sm">
                    可以通过二维码快速添加OTP认证信息到认证App中。
                  </Text>
                  {admin.otpSecret && <Text size="sm">密钥：{admin.otpSecret}</Text>}
                  <a className="text-sm font-medium text-kumo-brand hover:underline" href={`/api/v1/admins/${adminId}/otp-qrcode?download=1`}>
                    下载二维码
                  </a>
                </div>
              </div>
            </section>
          )}
          <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
            <Text variant="heading" as="h3">
              模块权限
            </Text>
            <div className="flex flex-wrap gap-1.5">
              {admin.isSuper ? (
                <Badge variant="primary">全部权限</Badge>
              ) : admin.modules.length === 0 ? (
                <Text variant="secondary" size="sm">
                  无模块权限
                </Text>
              ) : (
                admin.modules.map((code) => (
                  <Badge key={code} variant="secondary">
                    {ALL_MODULES.find((m) => m.code === code)?.label || code}
                  </Badge>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {section === 'update' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            修改系统用户
          </Text>
          <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
            <div className="flex flex-col gap-1">
              <Input label="全名 *" value={fullname} onChange={(e) => setFullname(e.target.value)} />
              <Text variant="secondary" size="xs">可以输入姓名、公司名等容易识别的名称。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input label="登录用户名 *" value={username} onChange={(e) => setUsername(e.target.value)} />
              <Text variant="secondary" size="xs">用户名只能英文、数字、下划线的组合。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input label="登录密码" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <Text variant="secondary" size="xs">留空表示不修改。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Switch label="允许登录" checked={canLogin} onCheckedChange={setCanLogin} />
              <Text variant="secondary" size="xs">选中后，当前管理员才可以登录当前的管理平台。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Switch label="超级管理员" checked={isSuper} onCheckedChange={setIsSuper} />
              <Text variant="secondary" size="xs">选中后，表示当前管理员为超级管理员；超级管理员自动拥有所有的管理权限。</Text>
            </div>
            {!isSuper && (
              <div className="flex flex-col gap-2">
                <Text size="sm">权限</Text>
                <div className="grid grid-cols-2 gap-2">
                  {ALL_MODULES.map((m) => (
                    <Checkbox
                      key={m.code}
                      label={m.label}
                      checked={modules.includes(m.code)}
                      onCheckedChange={(checked) =>
                        setModules((prev) =>
                          checked === true ? [...new Set([...prev, m.code])] : prev.filter((c) => c !== m.code),
                        )
                      }
                    />
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-col gap-1">
              <Switch label="启用OTP" checked={otpOn} onCheckedChange={setOtpOn} />
              <Text variant="secondary" size="xs">启用OTP认证后，在用户登录的时候需要同时填写OTP动态密码。</Text>
            </div>
            <Switch label="启用当前管理员" checked={isOn} onCheckedChange={setIsOn} />
            <div>
              <Button variant="primary" loading={saving} onClick={saveAdmin}>
                保存
              </Button>
            </div>
          </div>
        </div>
      )}

      {section === 'accesskeys' && (
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <Text variant="heading" size="lg" as="h2">
              AccessKey
            </Text>
            <Button variant="primary" size="sm" icon={PlusIcon} onClick={() => setKeyOpen(true)}>
              创建 AccessKey
            </Button>
          </div>
          {loading && !admin ? (
            <LoadingState />
          ) : !admin || admin.accessKeys.length === 0 ? (
            <EmptyState title="暂无 AccessKey" />
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>AccessKey ID</Table.Head>
                  <Table.Head>Secret</Table.Head>
                  <Table.Head>描述</Table.Head>
                  <Table.Head>状态</Table.Head>
                  <Table.Head>最后访问时间</Table.Head>
                  <Table.Head className="w-24">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {admin.accessKeys.map((key) => (
                  <Table.Row key={key.id}>
                    <Table.Cell>
                      <Text size="xs">{key.uniqueId}</Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {key.secret}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>{key.description || '-'}</Table.Cell>
                    <Table.Cell>
                      <Switch checked={key.isOn} onCheckedChange={(v) => void toggleKey(key.id, v)} />
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {key.accessedTime && key.accessedTime !== '1970-01-01 08:00:00' ? key.accessedTime : '-'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <IconActionButton label="删除 AccessKey" icon={TrashIcon} onClick={() => setDeleteKeyId(key.id)} />
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </div>
      )}

      <FormDialog open={keyOpen} onOpenChange={setKeyOpen} title="创建 AccessKey" loading={saving} onSubmit={createKey}>
        <div className="flex flex-col gap-1">
          <Input label="描述" value={keyDesc} onChange={(e) => setKeyDesc(e.target.value)} />
          <Text variant="secondary" size="xs">描述AccessKey的用途等。</Text>
        </div>
      </FormDialog>
      <ConfirmDialog
        open={deleteKeyId !== null}
        onOpenChange={(open) => !open && setDeleteKeyId(null)}
        title="删除 AccessKey"
        description="确定要删除该 AccessKey 吗？"
        confirmText="删除"
        loading={saving}
        onConfirm={removeKey}
      />
    </DetailPageFrame>
  )
}
