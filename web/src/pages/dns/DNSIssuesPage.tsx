import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { EmptyState, ErrorBanner, FormDialog, LoadingState, PageHeader, SuccessBanner } from '@/components/common'

interface DNSIssueItem {
  target: string
  targetId: number
  type: string
  description: string
  mustFix: boolean
  params?: Record<string, string>
}

interface NodeDNSConfig {
  nodeId: number
  ipAddr: string
  nodeIPAddressId: number
  dnsDomainId: number
  dnsDomainName?: string
  routes: string[]
  routesAll: { code: string; name: string }[]
}

export function DNSIssuesPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<DNSIssueItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [nodeIssue, setNodeIssue] = useState<DNSIssueItem | null>(null)
  const [nodeConfig, setNodeConfig] = useState<NodeDNSConfig | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    api
      .get<{ items: DNSIssueItem[] }>('/dns/issues')
      .then((res) => setItems(res.items))
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载 DNS 问题失败'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function fixClusterIssue(issue: DNSIssueItem) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const detail = await api.get<{ dns?: { domainId?: number } }>(`/dns/clusters/${issue.targetId}`)
      const domainId = Number(issue.params?.domainId) || Number(detail.dns?.domainId) || 0
      if (domainId > 0) {
        const res = await api.post<{ ok: boolean; shouldFix?: boolean; error?: string }>('/dns/issues/sync-domain', { domainId })
        if (!res.ok) {
          setError(res.error || (res.shouldFix ? '请先修复 DNS域名问题' : '同步解析失败'))
          return
        }
        setNotice('DNS解析同步成功')
        load()
        return
      }
      navigate(`/clusters/${issue.targetId}/settings/dns`)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '修复失败')
    } finally {
      setSaving(false)
    }
  }

  async function openNodeIssue(issue: DNSIssueItem) {
    setError('')
    setNodeIssue(issue)
    setNodeConfig(null)
    try {
      const info = await api.get<NodeDNSConfig>(`/dns/issues/node-dns/${issue.targetId}`)
      setNodeConfig(info)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载节点 DNS 配置失败')
    }
  }

  async function saveNodeDNS() {
    if (!nodeIssue || !nodeConfig) return
    setSaving(true)
    setError('')
    try {
      await api.put('/dns/issues/node-dns', {
        nodeId: nodeIssue.targetId,
        ipAddr: nodeConfig.ipAddr,
        nodeIPAddressId: nodeConfig.nodeIPAddressId,
        dnsDomainId: nodeConfig.dnsDomainId,
        routes: nodeConfig.routes,
      })
      setNodeIssue(null)
      setNodeConfig(null)
      setNotice('保存成功')
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存节点 DNS 失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="DNS 问题修复"
        description="自动检测集群与网站域名解析配置异常"
        actions={
          <Button variant="secondary" onClick={load}>
            重新检测
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="未发现 DNS 配置问题" description="当前所有集群和网站的 DNS解析均正常。" />
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>对象</Table.Head>
              <Table.Head>类型</Table.Head>
              <Table.Head>问题描述</Table.Head>
              <Table.Head className="w-28">级别</Table.Head>
              <Table.Head className="w-28">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {items.map((item, idx) => (
              <Table.Row key={`${item.targetId}-${idx}`}>
                <Table.Cell>{item.target}</Table.Cell>
                <Table.Cell>{item.type}</Table.Cell>
                <Table.Cell>
                  <Text size="sm">{item.description}</Text>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant={item.mustFix ? 'error' : 'beta'}>
                    {item.mustFix ? '必须修复' : '建议修复'}
                  </Badge>
                </Table.Cell>
                <Table.Cell>
                  {item.type === 'cluster' && (
                    <Button variant="ghost" size="sm" loading={saving} onClick={() => void fixClusterIssue(item)}>
                      同步修复
                    </Button>
                  )}
                  {item.type === 'node' && (
                    <Button variant="ghost" size="sm" onClick={() => void openNodeIssue(item)}>
                      修改解析
                    </Button>
                  )}
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      <FormDialog
        open={nodeIssue !== null && nodeConfig !== null}
        onOpenChange={(open) => {
          if (!open) {
            setNodeIssue(null)
            setNodeConfig(null)
          }
        }}
        title="修改节点 DNS设置"
        loading={saving}
        onSubmit={saveNodeDNS}
      >
        {nodeConfig && (
          <>
            <div className="flex flex-col gap-1">
              <Input
                label="DNS解析 IP"
                value={nodeConfig.ipAddr}
                onChange={(e) => setNodeConfig({ ...nodeConfig, ipAddr: e.target.value })}
              />
              <Text variant="secondary" size="xs">用于域名解析的节点IP地址。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input
                label="DNS域名 ID"
                type="number"
                value={String(nodeConfig.dnsDomainId)}
                onChange={(e) => setNodeConfig({ ...nodeConfig, dnsDomainId: Number(e.target.value) || 0 })}
              />
              <Text variant="secondary" size="xs">由当前节点所属集群设置。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input
                label="解析线路（逗号分隔）"
                value={(nodeConfig.routes ?? []).join(', ')}
                onChange={(e) =>
                  setNodeConfig({
                    ...nodeConfig,
                    routes: e.target.value
                      .split(/[\s,]+/)
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
              <Text variant="secondary" size="xs">当前节点IP对应的线路。</Text>
            </div>
            {nodeConfig.routesAll && nodeConfig.routesAll.length > 0 && (
              <Text variant="secondary" size="xs">
                可用线路：{nodeConfig.routesAll.map((r) => `${r.name}(${r.code})`).join('、')}
              </Text>
            )}
          </>
        )}
      </FormDialog>
    </div>
  )
}
