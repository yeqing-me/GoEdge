import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import {
  ConfirmDialog,
  ErrorBanner,
  LoadingState,
  PageHeader,
  StatusBadge,
  SuccessBanner,
} from '@/components/common'

interface CertDetail {
  id: number
  isOn: boolean
  name: string
  description: string
  certData: string
  keyData: string
  dnsNames: string[]
  commonNames: string[]
  topIssuer?: string
  userId?: number
  userName?: string
  isCA: boolean
  isACME: boolean
  beginTime: string
  endTime: string
  servers: { id: number; name: string }[]
  countAPINodes: number
}

export function CertDetailPage() {
  const { certId } = useParams()
  const navigate = useNavigate()
  const [cert, setCert] = useState<CertDetail | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isOn, setIsOn] = useState(true)
  const [isCA, setIsCA] = useState(false)
  const [certData, setCertData] = useState('')
  const [keyData, setKeyData] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!certId) return
    setLoading(true)
    setError('')
    try {
      const data = await api.get<CertDetail>(`/servers/certs/${certId}`)
      setCert(data)
      setName(data.name)
      setDescription(data.description || '')
      setIsOn(data.isOn)
      setIsCA(data.isCA)
      setCertData(data.certData || '')
      setKeyData(data.keyData || '')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载证书失败')
    } finally {
      setLoading(false)
    }
  }, [certId])

  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    if (!certId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/certs/${certId}`, { name, description, isOn, isCA, certData, keyData })
      setNotice('证书已更新')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新证书失败')
    } finally {
      setSaving(false)
    }
  }

  function downloadText(fileName: string, content: string) {
    const blob = new Blob([content], { type: 'application/x-pem-file' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.click()
    URL.revokeObjectURL(url)
  }

  async function remove() {
    if (!certId) return
    setSaving(true)
    try {
      await api.delete(`/servers/certs/${certId}`)
      navigate('/servers/certs', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除证书失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !cert) return <LoadingState />
  if (!cert) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <ErrorBanner message={error || '找不到证书'} onRetry={load} />
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/servers/certs')}>
            返回证书列表
          </Button>
        }
        title={cert.name}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge active={cert.isOn} />
            <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
              删除
            </Button>
          </div>
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      <div className="grid grid-cols-2 gap-4 border-t border-kumo-line pt-5 sm:grid-cols-4">
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            有效期
          </Text>
          <Text size="sm">
            {cert.beginTime} ~ {cert.endTime}
          </Text>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            来源
          </Text>
          <Text size="sm">{cert.isACME ? 'ACME 自动申请' : cert.isCA ? 'CA 证书' : '手动上传'}</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            所属用户 / 顶级发行组织
          </Text>
          <Text size="sm">
            {cert.userId ? cert.userName || `用户 #${cert.userId}` : '管理员'}
            {cert.topIssuer ? ` · ${cert.topIssuer}` : ''}
          </Text>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            关联网站
          </Text>
          <Text size="sm">{cert.servers.length}</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            关联主控
          </Text>
          <Text size="sm">{cert.countAPINodes}</Text>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <Text variant="heading" as="h3">
          包含域名
        </Text>
        <div className="flex flex-wrap gap-1.5">
          {(cert.dnsNames ?? []).map((d) => (
            <Badge key={d} variant="secondary">
              {d}
            </Badge>
          ))}
          {(cert.commonNames ?? []).map((d) => (
            <Badge key={`cn-${d}`} variant="secondary">
              {d}
            </Badge>
          ))}
        </div>
      </div>

      {cert.servers.length > 0 && (
        <div className="flex flex-col gap-3">
          <Text variant="heading" as="h3">
            使用此证书的网站
          </Text>
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>网站名称</Table.Head>
                <Table.Head className="w-24">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {cert.servers.map((s) => (
                <Table.Row
                  key={s.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/servers/${s.id}`)}
                >
                  <Table.Cell>{s.name}</Table.Cell>
                  <Table.Cell onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="sm" onClick={() => navigate(`/servers/${s.id}`)}>
                      查看
                    </Button>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </div>
      )}

      <div className="flex flex-col gap-4 border-t border-kumo-line pt-5">
        <Text variant="heading" as="h3">
          修改证书
        </Text>
        <div className="flex max-w-2xl flex-col gap-4">
          <div className="flex flex-col gap-1">
            <Input label="证书名称" value={name} onChange={(e) => setName(e.target.value)} />
            <Text variant="secondary" size="xs">可以简单说明证书的用途。</Text>
          </div>
          <Input label="备注描述" value={description} onChange={(e) => setDescription(e.target.value)} />
          <Switch label="启用证书" checked={isOn} onCheckedChange={setIsOn} />
          <Switch label="CA 证书（无需私钥）" checked={isCA} onCheckedChange={setIsCA} />
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={!certData}
                onClick={() => window.open(`/api/v1/servers/certs/${cert.id}/download/cert?inline=1`, '_blank')}
              >
                查看证书
              </Button>
              {!isCA && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!keyData}
                  onClick={() => window.open(`/api/v1/servers/certs/${cert.id}/download/key?inline=1`, '_blank')}
                >
                  查看私钥
                </Button>
              )}
              <Button variant="secondary" size="sm" disabled={!certData} onClick={() => downloadText(`${cert.name}.crt`, certData)}>
                下载证书
              </Button>
              {!isCA && (
                <Button variant="secondary" size="sm" disabled={!keyData} onClick={() => downloadText(`${cert.name}.key`, keyData)}>
                  下载私钥
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => window.open(`/api/v1/servers/certs/${cert.id}/download/zip`, '_blank')}
              >
                下载证书包
              </Button>
            </div>
            <Textarea label="证书内容 (PEM)" rows={7} value={certData} onChange={(e) => setCertData(e.target.value)} />
            <Text variant="secondary" size="xs">文件内容中通常含有"-----BEGIN CERTIFICATE-----"类似的信息，可以直接拖动证书文件到输入框，留空表示不修改。</Text>
          </div>
          {!isCA && (
            <div className="flex flex-col gap-1">
              <Textarea label="私钥内容 (PEM)" rows={7} value={keyData} onChange={(e) => setKeyData(e.target.value)} />
              <Text variant="secondary" size="xs">文件内容中通常含有"-----BEGIN RSA PRIVATE KEY-----"类似的信息，可以直接拖动私钥文件到输入框，留空表示不修改。</Text>
            </div>
          )}
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存证书
            </Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="删除证书"
        description={`确定要删除证书「${cert.name}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={remove}
      />
    </div>
  )
}
