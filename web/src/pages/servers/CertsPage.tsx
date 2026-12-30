import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { Plus as PlusIcon, Trash2 as TrashIcon, Upload as UploadIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { FileDropTextarea } from '@/components/FileDropTextarea'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  PageHeader,
  PaginationBar,
} from '@/components/common'

interface CertItem {
  id: number
  name: string
  description: string
  dnsNames: string[]
  commonNames: string[]
  topIssuer?: string
  isOn: boolean
  isCA: boolean
  isACME: boolean
  isExpired?: boolean
  countServers?: number
  userId?: number
  userName?: string
  beginTime: string
  endTime: string
}

interface UserOption {
  id: number
  username: string
  fullname: string
  name: string
}

export function CertsPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<CertItem> | null>(null)
  const [type, setType] = useState('')
  const [userType, setUserType] = useState('')
  const [userId, setUserId] = useState('0')
  const [users, setUsers] = useState<UserOption[]>([])
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [uploadOpen, setUploadOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [certData, setCertData] = useState('')
  const [keyData, setKeyData] = useState('')
  const [uploadIsCA, setUploadIsCA] = useState(false)
  const [uploadIsOn, setUploadIsOn] = useState(true)
  const [uploadUserId, setUploadUserId] = useState('0')
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<CertItem | null>(null)

  const [batchOpen, setBatchOpen] = useState(false)
  const [batchFiles, setBatchFiles] = useState<File[]>([])
  const batchInputRef = useRef<HTMLInputElement | null>(null)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<CertItem>>('/servers/certs', {
          page: p,
          size: pageSize,
          type,
          keyword,
          userType: userType || undefined,
          userId: Number(userId) || undefined,
        })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载证书失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, type, keyword, userType, userId],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  useEffect(() => {
    api
      .get<{ items: UserOption[] }>('/servers/users/options')
      .then((res) => setUsers(res.items ?? []))
      .catch(() => {})
  }, [])

  async function handleUpload() {
    setSaving(true)
    setError('')
    try {
      await api.post('/servers/certs', {
        name,
        description,
        certData,
        keyData: uploadIsCA ? '' : keyData,
        isCA: uploadIsCA,
        isOn: uploadIsOn,
        userId: Number(uploadUserId) || 0,
      })
      setUploadOpen(false)
      setName('')
      setDescription('')
      setCertData('')
      setKeyData('')
      setUploadIsCA(false)
      setUploadIsOn(true)
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '上传证书失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleBatchUpload() {
    if (batchFiles.length === 0) {
      setError('请选择要上传的证书和私钥文件')
      return
    }
    setSaving(true)
    setError('')
    try {
      const form = new FormData()
      for (const file of batchFiles) {
        form.append('files', file)
      }
      if (Number(uploadUserId) > 0) {
        form.append('userId', uploadUserId)
      }
      await api.post('/servers/certs/batch', form)
      setBatchOpen(false)
      setBatchFiles([])
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '批量上传证书失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/servers/certs/${deleteTarget.id}`)
      setDeleteTarget(null)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除证书失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="证书管理"
        description="统一管理 HTTPS 证书、过期提醒与上传部署"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => navigate('/servers/certs/acme')}>
              ACME 证书
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate('/servers/certs/acme/users')}>
              ACME 用户
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate('/servers/certs/acme/accounts')}>
              ACME 账号
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate('/servers/certs/ocsp')}>
              OCSP 监控
            </Button>
            <Button variant="secondary" size="sm" icon={UploadIcon} onClick={() => setBatchOpen(true)}>
              批量上传
            </Button>
            <Button variant="primary" icon={PlusIcon} onClick={() => setUploadOpen(true)}>
              上传证书
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          className="w-fit max-w-full"
          variant="segmented"
          value={type}
          onValueChange={(v) => {
            setType(v)
            setPage(1)
          }}
          tabs={[
            { value: '', label: '全部证书' },
            { value: 'ca', label: 'CA 证书' },
            { value: 'available', label: '有效' },
            { value: 'expired', label: '已过期' },
            { value: 'expiring7', label: '7 天内过期' },
            { value: 'expiring30', label: '30 天内过期' },
          ]}
        />
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            setPage(1)
            setKeyword(searchInput.trim())
          }}
        >
          <Tabs
            className="w-fit max-w-full"
            variant="segmented"
            value={userType}
            onValueChange={(v) => {
              setUserType(v)
              setUserId('0')
              setPage(1)
            }}
            tabs={[
              { value: '', label: '管理员证书' },
              { value: 'user', label: '用户证书' },
            ]}
          />
          <Select
            aria-label="所属用户"
            value={userId}
            onValueChange={(v) => {
              const next = String(v ?? '0')
              setUserId(next)
              if (next !== '0') setUserType('user')
              setPage(1)
            }}
            items={[{ value: '0', label: '全部用户' }, ...users.map((u) => ({ value: String(u.id), label: u.name }))]}
          />
          <Input
            placeholder="搜索证书名称或域名..."
            aria-label="搜索证书"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-56"
          />
          <Button type="submit" variant="secondary">
            搜索
          </Button>
        </form>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无 SSL证书" />
      ) : (
        <Table
          footer={
            <PaginationBar
              page={data.page}
              perPage={data.size}
              total={data.total}
              onPageChange={setPage}
              onPerPageChange={(size) => {
                setPageSize(size)
                setPage(1)
              }}
            />
          }
        >
          <Table.Header>
            <Table.Row>
              <Table.Head>证书名称</Table.Head>
              <Table.Head>顶级发行组织</Table.Head>
              <Table.Head>包含域名</Table.Head>
              <Table.Head>有效期</Table.Head>
              <Table.Head>引用网站</Table.Head>
              <Table.Head>所属用户</Table.Head>
              <Table.Head>来源 / 状态</Table.Head>
              <Table.Head className="w-24">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((cert) => (
              <Table.Row
                key={cert.id}
                className="cursor-pointer"
                onClick={() => navigate(`/servers/certs/${cert.id}`)}
              >
                <Table.Cell>
                  <div className="flex flex-col">
                    <Text size="sm">{cert.name}</Text>
                    {cert.description && (
                      <Text variant="secondary" size="xs">
                        {cert.description}
                      </Text>
                    )}
                  </div>
                </Table.Cell>
                <Table.Cell>
                  <Text variant="secondary" size="xs">
                    {cert.topIssuer || '-'}
                  </Text>
                </Table.Cell>
                <Table.Cell>
                  <div className="flex flex-wrap gap-1">
                    {(cert.dnsNames ?? []).slice(0, 3).map((d) => (
                      <Badge key={d} variant="secondary">
                        {d}
                      </Badge>
                    ))}
                    {(cert.dnsNames?.length ?? 0) > 3 && (
                      <Badge variant="secondary">+{(cert.dnsNames?.length ?? 0) - 3}</Badge>
                    )}
                  </div>
                </Table.Cell>
                <Table.Cell>
                  <Text variant="secondary" size="xs">
                    {cert.beginTime} ~ {cert.endTime}
                  </Text>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant="secondary">{cert.countServers ?? 0}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <Text variant="secondary" size="xs">
                    {cert.userId ? cert.userName || `用户 #${cert.userId}` : '管理员'}
                  </Text>
                </Table.Cell>
                <Table.Cell>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant="secondary">{cert.isACME ? 'ACME' : '手动上传'}</Badge>
                    {cert.isCA && <Badge variant="secondary">CA</Badge>}
                    {!cert.isOn ? (
                      <Badge variant="secondary">未启用</Badge>
                    ) : cert.isExpired ? (
                      <Badge variant="error">已过期</Badge>
                    ) : (
                      <Badge variant="success">有效中</Badge>
                    )}
                  </div>
                </Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <IconActionButton label="删除证书" icon={TrashIcon} onClick={() => setDeleteTarget(cert)} />
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      <FormDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        title="上传 SSL证书"
        submitText="上传"
        size="lg"
        loading={saving}
        onSubmit={handleUpload}
      >
        <div className="flex flex-col gap-1">
          <Input label="证书名称 *" value={name} onChange={(e) => setName(e.target.value)} />
          <Text variant="secondary" size="xs">可以简单说明证书的用途。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Select
            label="所属用户"
            value={uploadUserId}
            onValueChange={(v) => setUploadUserId(String(v ?? '0'))}
            items={[{ value: '0', label: '管理员' }, ...users.map((u) => ({ value: String(u.id), label: u.name }))]}
          />
          <Text variant="secondary" size="xs">可选项，当前证书所属用户。</Text>
        </div>
        <Switch label="CA 证书（无需私钥）" checked={uploadIsCA} onCheckedChange={setUploadIsCA} />
        <div className="flex flex-col gap-1">
          <FileDropTextarea
            label="证书内容 (PEM) *"
            rows={5}
            placeholder="-----BEGIN CERTIFICATE-----"
            accept=".pem,.crt,.cer,.cert"
            value={certData}
            onChange={setCertData}
          />
          <Text variant="secondary" size="xs">文件内容中通常含有"-----BEGIN CERTIFICATE-----"类似的信息，可以直接拖动证书文件到输入框。</Text>
        </div>
        {!uploadIsCA && (
          <div className="flex flex-col gap-1">
            <FileDropTextarea
              label="私钥内容 (PEM) *"
              rows={5}
              placeholder="-----BEGIN PRIVATE KEY-----"
              accept=".pem,.key"
              value={keyData}
              onChange={setKeyData}
            />
            <Text variant="secondary" size="xs">文件内容中通常含有"-----BEGIN RSA PRIVATE KEY-----"类似的信息，可以直接拖动私钥文件到输入框。</Text>
          </div>
        )}
        <Input label="备注描述" value={description} onChange={(e) => setDescription(e.target.value)} />
        <Switch label="启用当前证书" checked={uploadIsOn} onCheckedChange={setUploadIsOn} />
      </FormDialog>

      <FormDialog
        open={batchOpen}
        onOpenChange={setBatchOpen}
        title="批量上传 SSL证书"
        submitText="上传"
        size="lg"
        loading={saving}
        onSubmit={handleBatchUpload}
      >
        <div className="flex flex-col gap-1">
          <Select
            label="所属用户"
            value={uploadUserId}
            onValueChange={(v) => setUploadUserId(String(v ?? '0'))}
            items={[{ value: '0', label: '管理员' }, ...users.map((u) => ({ value: String(u.id), label: u.name }))]}
          />
          <Text variant="secondary" size="xs">可选项，指定证书所属的用户；指定用户后，上传的证书管理员无法在管理系统查看，只能在用户系统查看。</Text>
        </div>
        <div className="flex flex-col gap-2">
          <Text size="sm">选择证书和私钥文件（支持 .pem / .crt / .key）</Text>
          <Text variant="secondary" size="xs">点击后在弹出的文件选择框中支持多选；不用担心文件名和顺序问题，系统会自动匹配；免费版本限制每次最多上传20个文件。</Text>
          <input
            ref={batchInputRef}
            type="file"
            multiple
            accept=".pem,.crt,.cer,.cert,.key"
            className="hidden"
            onChange={(e) => {
              setBatchFiles(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" icon={UploadIcon} onClick={() => batchInputRef.current?.click()}>
              选择文件
            </Button>
            <Text variant="secondary" size="xs">
              已选择 {batchFiles.length} 个文件
            </Text>
          </div>
          {batchFiles.length > 0 && (
            <div className="flex flex-col gap-1">
              {batchFiles.map((file) => (
                <Text key={file.name} variant="secondary" size="xs">
                  {file.name}
                </Text>
              ))}
            </div>
          )}
        </div>
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除证书"
        description={`确定要删除证书「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
