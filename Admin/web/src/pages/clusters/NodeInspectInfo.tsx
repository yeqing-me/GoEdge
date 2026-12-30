import { Badge } from '@cloudflare/kumo/components/badge'
import { Banner } from '@cloudflare/kumo/components/banner'
import { Button } from '@cloudflare/kumo/components/button'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Loader } from '@cloudflare/kumo/components/loader'
import { Table } from '@cloudflare/kumo/components/table'
import { Text } from '@cloudflare/kumo/components/text'
import { RotateCw as ArrowClockwiseIcon, CircleAlert as WarningCircleIcon } from 'lucide-react'

export interface InspectNodeInfo {
  cpu: string
  memory: string
  disks: string
  os: string
  isDebian: boolean
  network: string
  tcpCongestion: string
  time: string
  timeStatus: string
  timeStatusRed: boolean
}

export function NodeInspectInfo({
  info,
  loading,
  error,
  onRefresh,
}: {
  info: InspectNodeInfo | null
  loading: boolean
  error?: string
  onRefresh?: () => void
}) {
  return (
    <LayerCard className="p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Text variant="heading" as="h3">
          节点硬件与系统检查
        </Text>
        {onRefresh && (
          <Button variant="secondary" size="sm" icon={ArrowClockwiseIcon} disabled={loading} onClick={onRefresh}>
            重新检查
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-kumo-subtle">
          <Loader size="sm" aria-label="检查中" />
          <Text variant="secondary" size="sm">
            检查中...
          </Text>
        </div>
      ) : error ? (
        <Banner variant="error" icon={<WarningCircleIcon />} description={error} />
      ) : info ? (
        <div className="flex flex-col gap-3">
          <div className="overflow-x-auto">
            <Table>
              <Table.Body>
                <Table.Row>
                  <Table.Cell className="w-36 font-medium text-kumo-subtle">CPU</Table.Cell>
                  <Table.Cell>{info.cpu}</Table.Cell>
                </Table.Row>
                <Table.Row>
                  <Table.Cell className="font-medium text-kumo-subtle">内存与 Swap</Table.Cell>
                  <Table.Cell>{info.memory}</Table.Cell>
                </Table.Row>
                <Table.Row>
                  <Table.Cell className="font-medium text-kumo-subtle">硬盘</Table.Cell>
                  <Table.Cell>{info.disks}</Table.Cell>
                </Table.Row>
                <Table.Row>
                  <Table.Cell className="font-medium text-kumo-subtle">操作系统</Table.Cell>
                  <Table.Cell>
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{info.os}</span>
                      {!info.isDebian && <Badge variant="beta">推荐使用 Debian</Badge>}
                    </div>
                  </Table.Cell>
                </Table.Row>
                <Table.Row>
                  <Table.Cell className="font-medium text-kumo-subtle">网络延迟与协议</Table.Cell>
                  <Table.Cell>{info.network}</Table.Cell>
                </Table.Row>
                <Table.Row>
                  <Table.Cell className="font-medium text-kumo-subtle">TCP 拥塞算法</Table.Cell>
                  <Table.Cell>
                    <Badge variant={info.tcpCongestion === 'bbr' ? 'success' : 'secondary'}>
                      {info.tcpCongestion}
                    </Badge>
                  </Table.Cell>
                </Table.Row>
                <Table.Row>
                  <Table.Cell className="font-medium text-kumo-subtle">节点时间</Table.Cell>
                  <Table.Cell>
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{info.time}</span>
                      {info.timeStatus && (
                        <Badge variant={info.timeStatusRed ? 'error' : 'beta'}>{info.timeStatus}</Badge>
                      )}
                    </div>
                  </Table.Cell>
                </Table.Row>
              </Table.Body>
            </Table>
          </div>
        </div>
      ) : (
        <Text variant="secondary" size="sm">
          暂无检查结果
        </Text>
      )}
    </LayerCard>
  )
}
