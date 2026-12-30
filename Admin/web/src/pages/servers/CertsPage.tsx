import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Table } from '@cloudflare/kumo/components/table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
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
  isOn: boolean
  isCA: boolean
  isACME: boolean
  beginTime: string
  endTime: string
}

export function CertsPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<CertItem> | null>(null)
  const [type, setType] = useState('')
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [uploadOpen, setUploadOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [certData, setCertData] = useState('')
  const [keyData, setKeyData] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<CertItem | null>(null)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<CertItem>>('/servers/certs', { page: p, size: 20, type, keyword })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载证书失败'))
        .finally(() => setLoading(false))
    },
    [page, type, keyword],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  async function handleUpload() {
    setSaving(true)
    setError('')
    try {
      await api.post('/servers/certs', { name, description, certData, keyData })
      setUploadOpen(false)
      setName('')
      setDescription('')
      setCertData('')
      setKeyData('')
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '上传证书失败')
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
        title="SSL 证书"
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
            <Button variant="primary" icon={PlusIcon} onClick={() => setUploadOpen(true)}>
              上传证书
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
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
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            setPage(1)
            setKeyword(searchInput.trim())
          }}
        >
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
        <EmptyState title="暂无 SSL 证书" />
      ) : (
        <LayerCard className="p-4">
          <div className="overflow-x-auto">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>证书名称</Table.Head>
                  <Table.Head>包含域名</Table.Head>
                  <Table.Head>有效期</Table.Head>
                  <Table.Head>来源</Table.Head>
                  <Table.Head className="w-24">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {data.items.map((cert) => (
                  <Table.Row key={cert.id}>
                    <Table.Cell>
                      <button
                        type="button"
                        className="flex flex-col text-left hover:underline"
                        onClick={() => navigate(`/servers/certs/${cert.id}`)}
                      >
                        <Text size="sm">{cert.name}</Text>
                        {cert.description && (
                          <Text variant="secondary" size="xs">
                            {cert.description}
                          </Text>
                        )}
                      </button>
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
                      <Badge variant="secondary">{cert.isACME ? 'ACME' : '手动上传'}</Badge>
                    </Table.Cell>
                    <Table.Cell>
                      <IconActionButton label="删除证书" icon={TrashIcon} onClick={() => setDeleteTarget(cert)} />
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </div>
          <PaginationBar page={data.page} perPage={data.size} total={data.total} onPageChange={setPage} />
        </LayerCard>
      )}

      <FormDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        title="上传 SSL 证书"
        submitText="上传"
        size="lg"
        loading={saving}
        onSubmit={handleUpload}
      >
        <Input label="证书名称 *" value={name} onChange={(e) => setName(e.target.value)} />
        <Input label="备注描述" value={description} onChange={(e) => setDescription(e.target.value)} />
        <Textarea
          label="证书内容 (PEM) *"
          rows={5}
          placeholder="-----BEGIN CERTIFICATE-----"
          value={certData}
          onChange={(e) => setCertData(e.target.value)}
        />
        <Textarea
          label="私钥内容 (PEM) *"
          rows={5}
          placeholder="-----BEGIN PRIVATE KEY-----"
          value={keyData}
          onChange={(e) => setKeyData(e.target.value)}
        />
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
