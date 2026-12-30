import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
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

interface UserDetail {
  id: number
  username: string
  fullname: string
  mobile: string
  tel?: string
  email: string
  verifiedEmail?: string
  verifiedMobile?: string
  remark: string
  isOn: boolean
  isVerified: boolean
  isRejected?: boolean
  rejectReason?: string
  registeredIP?: string
  bandwidthAlgo?: string
  otpIsOn?: boolean
  otpSecret?: string
  clusterId: number
  createdTime: string
  accessKeys: { id: number; uniqueId: string; secret: string; description: string; isOn: boolean; accessedTime?: string }[]
}

interface FeatureItem {
  code: string
  name: string
  description: string
  isOn: boolean
}

export function UserDetailPage() {
  const { userId = '', section = 'overview' } = useParams()
  const navigate = useNavigate()
  const base = `/users/${userId}`
  const [user, setUser] = useState<UserDetail | null>(null)
  const [clusters, setClusters] = useState<{ id: number; name: string }[]>([])
  const [features, setFeatures] = useState<FeatureItem[]>([])
  const [servers, setServers] = useState<PagedResult<{ id: number; name: string; isOn: boolean; clusterName: string; domains: string[] }> | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [fullname, setFullname] = useState('')
  const [mobile, setMobile] = useState('')
  const [tel, setTel] = useState('')
  const [email, setEmail] = useState('')
  const [remark, setRemark] = useState('')
  const [bandwidthAlgo, setBandwidthAlgo] = useState('')
  const [otpOn, setOtpOn] = useState(false)
  const [clusterId, setClusterId] = useState('0')
  const [isOn, setIsOn] = useState(true)

  const [keyOpen, setKeyOpen] = useState(false)
  const [keyDesc, setKeyDesc] = useState('')
  const [deleteKeyId, setDeleteKeyId] = useState<number | null>(null)
  const [verifyOpen, setVerifyOpen] = useState(false)
  const [verifyResult, setVerifyResult] = useState<'pass' | 'reject' | 'delete'>('pass')
  const [rejectReason, setRejectReason] = useState('')

  const load = useCallback(async () => {
    if (!userId) return
    setLoading(true)
    setError('')
    try {
      if (section === 'overview' || section === 'update' || section === 'accesskeys') {
        const detail = await api.get<UserDetail>(`/users/${userId}`)
        setUser(detail)
        setUsername(detail.username)
        setFullname(detail.fullname)
        setMobile(detail.mobile || '')
        setTel(detail.tel || '')
        setEmail(detail.email || '')
        setRemark(detail.remark || '')
        setBandwidthAlgo(detail.bandwidthAlgo || '')
        setOtpOn(Boolean(detail.otpIsOn))
        setClusterId(String(detail.clusterId || 0))
        setIsOn(detail.isOn)
      }
      if (section === 'update') {
        const cRes = await api.get<PagedResult<{ id: number; name: string }>>('/clusters', { page: 1, size: 200 })
        setClusters(cRes.items)
      }
      if (section === 'features') {
        const fRes = await api.get<{ items: FeatureItem[] }>(`/users/${userId}/features`)
        setFeatures(fRes.items)
      }
      if (section === 'servers') {
        setServers(await api.get<PagedResult<{ id: number; name: string; isOn: boolean; clusterName: string; domains: string[] }>>('/servers', { userId, page: 1, size: 100 }))
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载用户信息失败')
    } finally {
      setLoading(false)
    }
  }, [userId, section])

  useEffect(() => {
    void load()
  }, [load])

  async function saveUser() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/users/${userId}`, {
        username,
        password,
        fullname,
        mobile,
        tel,
        email,
        remark,
        bandwidthAlgo,
        otpOn,
        clusterId: Number(clusterId) || 0,
        isOn,
      })
      setPassword('')
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存用户信息失败')
    } finally {
      setSaving(false)
    }
  }
  async function saveFeatures() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/users/${userId}/features`, { codes: features.filter((f) => f.isOn).map((f) => f.code) })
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
      await api.post(`/users/${userId}/access-keys`, { description: keyDesc })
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
      await api.put(`/users/${userId}/access-keys/${keyId}`, { isOn: next })
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新失败')
    }
  }
  async function removeKey() {
    if (deleteKeyId === null) return
    setSaving(true)
    try {
      await api.delete(`/users/${userId}/access-keys/${deleteKeyId}`)
      setDeleteKeyId(null)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    } finally {
      setSaving(false)
    }
  }
  async function verifyUser() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/users/${userId}/verify`, { result: verifyResult, rejectReason })
      setVerifyOpen(false)
      setRejectReason('')
      if (verifyResult === 'delete') {
        navigate('/users', { replace: true })
      } else {
        setNotice('用户认证状态已更新')
        void load()
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/users')}>
            返回用户列表
          </Button>
        }
        title={user ? user.fullname || user.username : `用户 #${userId}`}
        description={user?.username}
      />
      <Tabs
        className="w-fit max-w-full"
        variant="underline"
        value={section}
        onValueChange={(value) => navigate(value === 'overview' ? base : `${base}/${value}`)}
        tabs={[
          { value: 'overview', label: '概述' },
          { value: 'update', label: '修改资料' },
          { value: 'features', label: '功能权限' },
          { value: 'accesskeys', label: 'AccessKey' },
          { value: 'servers', label: '网站列表' },
        ]}
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {loading && !user && section !== 'features' && section !== 'servers' ? (
        <LoadingState />
      ) : null}

      {section === 'overview' && user && (
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <Text variant="heading" size="lg" as="h2">
              用户概述
            </Text>
            <div className="flex gap-2">
              {(!user.isVerified || user.isRejected) && (
                <Button variant="secondary" size="sm" onClick={() => setVerifyOpen(true)}>
                  审核用户
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => navigate(`${base}/update`)}>
                修改资料
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 border-t border-kumo-line pt-5 sm:grid-cols-3">
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                用户名
              </Text>
              <Text size="sm">{user.username}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                全名
              </Text>
              <Text size="sm">{user.fullname || '-'}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                状态
              </Text>
              <div className="flex flex-wrap gap-1">
                <Badge variant={user.isOn ? 'success' : 'secondary'}>{user.isOn ? '启用' : '停用'}</Badge>
                <Badge variant={user.isVerified ? 'success' : 'beta'}>{user.isVerified ? '已认证' : '待认证'}</Badge>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                邮箱
              </Text>
              <Text size="sm">{user.email || '-'}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                手机 / 绑定手机
              </Text>
              <Text size="sm">{[user.mobile, user.verifiedMobile].filter(Boolean).join(' / ') || '-'}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                绑定邮箱
              </Text>
              <Text size="sm">{user.verifiedEmail || '-'}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                联系电话
              </Text>
              <Text size="sm">{user.tel || '-'}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                带宽算法
              </Text>
              <Text size="sm">{user.bandwidthAlgo || '-'}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                注册 IP
              </Text>
              <Text size="sm">{user.registeredIP || '-'}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                注册时间
              </Text>
              <Text size="sm">{user.createdTime}</Text>
            </div>
            {user.isRejected && (
              <div className="flex flex-col gap-1">
                <Text variant="secondary" size="xs">
                  拒绝原因
                </Text>
                <Text size="sm">{user.rejectReason || '-'}</Text>
              </div>
            )}
          </div>
          {user.otpIsOn && (
            <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
              <Text variant="heading" as="h3">
                OTP 认证
              </Text>
              <div className="flex flex-wrap items-start gap-4">
                <img
                  src={`/api/v1/users/${userId}/otp-qrcode`}
                  alt="OTP 二维码"
                  className="size-48 rounded border border-kumo-line bg-white p-2"
                />
                <div className="flex flex-col gap-2">
                  <Text variant="secondary" size="sm">
                    可以通过二维码快速添加OTP认证信息到认证App中。
                  </Text>
                  {user.otpSecret && (
                    <Text size="sm">
                      密钥：{user.otpSecret}
                    </Text>
                  )}
                  <a className="text-sm font-medium text-kumo-brand hover:underline" href={`/api/v1/users/${userId}/otp-qrcode?download=1`}>
                    下载二维码
                  </a>
                </div>
              </div>
            </section>
          )}
          {user.remark && (
            <div className="flex flex-col gap-1 border-t border-kumo-line pt-5">
              <Text variant="secondary" size="xs">
                备注
              </Text>
              <Text size="sm">{user.remark}</Text>
            </div>
          )}
          <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
            <Text variant="heading" as="h3">
              AccessKey
            </Text>
            <Text variant="secondary" size="sm">
              已创建 {user.accessKeys.length} 个 AccessKey
            </Text>
            <div>
              <Button variant="secondary" size="sm" onClick={() => navigate(`${base}/accesskeys`)}>
                管理 AccessKey
              </Button>
            </div>
          </section>
        </div>
      )}

      {section === 'update' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            修改用户
          </Text>
          <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
            <div className="flex flex-col gap-1">
              <Input label="用户名 *" value={username} onChange={(e) => setUsername(e.target.value)} />
              <Text variant="secondary" size="xs">用户名只能是英文、数字、下划线的组合。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input label="密码" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <Text variant="secondary" size="xs">留空表示不修改。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input label="全名 *" value={fullname} onChange={(e) => setFullname(e.target.value)} />
              <Text variant="secondary" size="xs">用户姓名或者公司名称等等。</Text>
            </div>
            <Select
              label="关联集群"
              value={clusterId}
              onValueChange={(v) => setClusterId(String(v ?? '0'))}
              items={[{ value: '0', label: '不指定' }, ...clusters.map((c) => ({ value: String(c.id), label: c.name }))]}
            />
            <Text variant="secondary" size="xs">用户发布的网站会自动部署到此集群，修改此选项会同步修改当前用户下的所有网站，但不影响和套餐绑定的服务。</Text>
            <Input label="手机号" value={mobile} onChange={(e) => setMobile(e.target.value)} />
            <Input label="联系电话" value={tel} onChange={(e) => setTel(e.target.value)} />
            <Input label="电子邮箱" value={email} onChange={(e) => setEmail(e.target.value)} />
            <div className="flex flex-col gap-1">
              <Switch label="启用OTP" checked={otpOn} onCheckedChange={setOtpOn} />
              <Text variant="secondary" size="xs">启用OTP认证后，在用户登录的时候需要同时填写OTP动态密码。</Text>
            </div>
            <Input label="备注" value={remark} onChange={(e) => setRemark(e.target.value)} />
            <div className="flex flex-col gap-1">
              <Select
                label="带宽算法"
                value={bandwidthAlgo}
                onValueChange={(v) => setBandwidthAlgo(String(v ?? ''))}
                items={[
                  { value: '', label: '[使用默认]' },
                  { value: 'secondly', label: '峰值带宽' },
                  { value: 'avg', label: '平均带宽' },
                ]}
              />
              {bandwidthAlgo === 'secondly' && (
                <Text variant="secondary" size="xs">按在计时时间段内（5分钟）最高带宽峰值计算，比如5分钟内最高的某个时间点带宽为100Mbps，那么就认为此时间段内的峰值带宽为100Mbps。</Text>
              )}
              {bandwidthAlgo === 'avg' && (
                <Text variant="secondary" size="xs">按在计时时间段内（5分钟）平均带宽计算，即此时间段内的总流量除以时间段的秒数，比如5分钟（300秒）内总流量600MiB，那么带宽即为 600MiB * 8bit/300s = 16Mbps；通常平均带宽算法要比峰值带宽要少很多。</Text>
              )}
            </div>
            <Switch label="启用当前用户" checked={isOn} onCheckedChange={setIsOn} />
            <div>
              <Button variant="primary" loading={saving} onClick={saveUser}>
                保存
              </Button>
            </div>
          </div>
        </div>
      )}

      {section === 'features' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            功能权限
          </Text>
          {error && <ErrorBanner message={error} onRetry={load} />}
          {notice && <SuccessBanner message={notice} />}
          {loading ? (
            <LoadingState />
          ) : (
            <>
              <div className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                {features.length === 0 ? (
                  <Text variant="secondary" size="sm">
                    暂无可用功能
                  </Text>
                ) : (
                  features.map((feature) => (
                    <div key={feature.code} className="flex flex-col gap-1">
                      <Checkbox
                        label={feature.name}
                        checked={feature.isOn}
                        onCheckedChange={(checked) =>
                          setFeatures((prev) => prev.map((f) => (f.code === feature.code ? { ...f, isOn: checked === true } : f)))
                        }
                      />
                      {feature.description && (
                        <Text variant="secondary" size="xs">
                          {feature.description}
                        </Text>
                      )}
                    </div>
                  ))
                )}
              </div>
              <div>
                <Button variant="primary" loading={saving} onClick={saveFeatures}>
                  保存功能权限
                </Button>
              </div>
            </>
          )}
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
          {loading && !user ? (
            <LoadingState />
          ) : !user || user.accessKeys.length === 0 ? (
            <EmptyState title="暂无 AccessKey" />
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>AccessKey ID</Table.Head>
                  <Table.Head>Secret</Table.Head>
                  <Table.Head>描述</Table.Head>
                  <Table.Head>状态</Table.Head>
                  <Table.Head className="w-24">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {user.accessKeys.map((key) => (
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
                      <IconActionButton label="删除 AccessKey" icon={TrashIcon} onClick={() => setDeleteKeyId(key.id)} />
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </div>
      )}

      {section === 'servers' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            网站列表
          </Text>
          {loading ? (
            <LoadingState />
          ) : !servers || servers.items.length === 0 ? (
            <EmptyState title="该用户暂无网站" />
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>网站名称</Table.Head>
                  <Table.Head>集群</Table.Head>
                  <Table.Head>域名</Table.Head>
                  <Table.Head>状态</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {servers.items.map((server) => (
                  <Table.Row
                    key={server.id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/servers/${server.id}`)}
                  >
                    <Table.Cell>
                      <span className="font-medium text-kumo-default">{server.name}</span>
                    </Table.Cell>
                    <Table.Cell>{server.clusterName || '-'}</Table.Cell>
                    <Table.Cell>{(server.domains ?? []).slice(0, 3).join(', ') || '-'}</Table.Cell>
                    <Table.Cell>
                      <Badge variant={server.isOn ? 'success' : 'secondary'}>{server.isOn ? '启用' : '停用'}</Badge>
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
      <FormDialog
        open={verifyOpen}
        onOpenChange={setVerifyOpen}
        title="审核用户"
        submitText="提交"
        loading={saving}
        onSubmit={verifyUser}
      >
        <div className="flex flex-col gap-1">
          <Select
            label="审核结果"
            value={verifyResult}
            onValueChange={(v) => setVerifyResult((v as 'pass' | 'reject' | 'delete') ?? 'pass')}
            items={[
              { value: 'pass', label: '通过认证' },
              { value: 'reject', label: '拒绝认证' },
              { value: 'delete', label: '拒绝并删除用户' },
            ]}
          />
          <Text variant="secondary" size="xs">
            {verifyResult === 'pass' ? '通过后，用户可正常创建服务。' : verifyResult === 'reject' ? '拒绝后，用户不可创建服务。' : '将删除当前用户信息。'}
          </Text>
        </div>
        {verifyResult !== 'pass' && (
          <Input label="拒绝原因" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
        )}
      </FormDialog>
    </div>
  )
}
