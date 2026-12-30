import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { ClipboardText } from '@cloudflare/kumo/components/clipboard-text'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '@/api/client'
import { DateTimeInput } from '@/components/DateTimeInput'
import { ErrorBanner, FormDialog, LoadingState } from '@/components/common'

interface IPBoxList {
  id: number
  name: string
  type: string
  itemId: number
  itemExpiredTime: string
}

interface IPBoxPublicList {
  id: number
  name: string
  type: string
}

interface IPBoxLog {
  requestId: string
  remoteAddr: string
  timeLocal: string
  requestMethod: string
  requestURI: string
  status: number
  host: string
}

interface IPBoxData {
  ip: string
  region: string
  isp: string
  ipLists: IPBoxList[]
  publicBlackLists: IPBoxPublicList[]
  accessLogs: IPBoxLog[]
}

export function IPBoxDialog({
  ip,
  open,
  onOpenChange,
}: {
  ip: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [data, setData] = useState<IPBoxData | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [expiredAt, setExpiredAt] = useState(() => Math.floor(Date.now() / 1000) + 86400)

  useEffect(() => {
    if (open) setExpiredAt(Math.floor(Date.now() / 1000) + 86400)
  }, [open, ip])

  const load = useCallback(async () => {
    if (!open || !ip) return
    setLoading(true)
    setError('')
    try {
      setData(await api.get<IPBoxData>('/servers/ipbox', { ip }))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 IP 信息失败')
    } finally {
      setLoading(false)
    }
  }, [open, ip])

  useEffect(() => {
    void load()
  }, [load])

  async function addToBlackList(listId: number) {
    setSaving(true)
    setError('')
    try {
      await api.post('/servers/ipbox/add', {
        listId,
        ip,
        expiredAt,
      })
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加入黑名单失败')
    } finally {
      setSaving(false)
    }
  }

  async function deleteFromList(listId: number, itemId: number) {
    setSaving(true)
    setError('')
    try {
      await api.post('/servers/ipbox/delete', { listId, itemId })
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '从名单删除失败')
    } finally {
      setSaving(false)
    }
  }

  const availableBlackLists = (data?.publicBlackLists ?? []).filter(
    (list) => !(data?.ipLists ?? []).some((item) => item.id === list.id),
  )

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        <span className="inline-flex items-center gap-2">
          IP 信息 · <ClipboardText text={ip} size="sm" />
        </span>
      }
      submitText="关闭"
      size="lg"
      onSubmit={() => onOpenChange(false)}
    >
      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingState />
      ) : data ? (
        <>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div>
              <Text variant="secondary" size="xs">
                区域
              </Text>
              <Text size="sm">{data.region || '-'}</Text>
            </div>
            <div>
              <Text variant="secondary" size="xs">
                ISP
              </Text>
              <Text size="sm">{data.isp || '-'}</Text>
            </div>
            <div>
              <Text variant="secondary" size="xs">
                所在名单
              </Text>
              <div className="flex flex-wrap gap-1">
                {data.ipLists.length === 0 ? (
                  <Text variant="secondary" size="sm">
                    未在任何名单
                  </Text>
                ) : (
                  data.ipLists.map((list) => (
                    <Badge key={list.id} variant="secondary">
                      {list.name}
                      {list.itemExpiredTime ? `（至 ${list.itemExpiredTime}）` : '（不过期）'}
                    </Badge>
                  ))
                )}
              </div>
            </div>
          </div>

          {data.ipLists.length > 0 && (
            <div className="flex flex-col gap-2">
              <Text variant="heading" as="h3">
                移除名单
              </Text>
              <div className="flex flex-wrap gap-2">
                {data.ipLists.map((list) => (
                  <Button
                    key={list.id}
                    variant="secondary"
                    size="sm"
                    loading={saving}
                    onClick={() => void deleteFromList(list.id, list.itemId)}
                  >
                    从「{list.name}」移除
                  </Button>
                ))}
              </div>
            </div>
          )}

          {availableBlackLists.length > 0 && (
            <div className="flex flex-col gap-2">
              <Text variant="heading" as="h3">
                加入公共黑名单
              </Text>
              <DateTimeInput label="过期时间" value={expiredAt} onChange={setExpiredAt} />
              <div className="flex flex-wrap gap-2">
                {availableBlackLists.map((list) => (
                  <Button
                    key={list.id}
                    variant="secondary"
                    size="sm"
                    loading={saving}
                    onClick={() => void addToBlackList(list.id)}
                  >
                    {list.name}
                  </Button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <Text variant="heading" as="h3">
              最近访问日志
            </Text>
            {data.accessLogs.length === 0 ? (
              <Text variant="secondary" size="sm">
                暂时还没有访问日志
              </Text>
            ) : (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>时间</Table.Head>
                    <Table.Head>方法</Table.Head>
                    <Table.Head>请求</Table.Head>
                    <Table.Head>状态</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {data.accessLogs.map((item) => (
                    <Table.Row key={item.requestId}>
                      <Table.Cell>
                        <Text variant="secondary" size="xs">
                          {item.timeLocal}
                        </Text>
                      </Table.Cell>
                      <Table.Cell>{item.requestMethod}</Table.Cell>
                      <Table.Cell>
                        <Text size="xs">
                          {item.host}
                          {item.requestURI}
                        </Text>
                      </Table.Cell>
                      <Table.Cell>
                        <Badge variant={item.status >= 400 ? 'error' : 'success'}>{item.status}</Badge>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            )}
          </div>
        </>
      ) : null}
    </FormDialog>
  )
}
