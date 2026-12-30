import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { ClipboardText } from '@cloudflare/kumo/components/clipboard-text'
import { Table } from '@cloudflare/kumo/components/table'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowRightIcon } from '@phosphor-icons/react'
import { useNavigate } from 'react-router-dom'
import { StatusBadge } from '@/components/common'
import { useServerSite } from './ServerSiteLayout'

export function ServerOverviewPage() {
  const { serverId, server } = useServerSite()
  const navigate = useNavigate()
  const base = `/servers/${serverId}`
  const httpOn = Boolean(server.http?.isOn)
  const httpsOn = Boolean(server.https?.isOn)

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Text variant="heading" size="lg" as="h2">
            概述
          </Text>
          <Text variant="secondary" size="sm">
            {server.description || '网站服务运行状态与核心配置摘要'}
          </Text>
        </div>
        <StatusBadge active={server.isOn} />
      </div>

      <div className="grid grid-cols-2 gap-6 border-t border-kumo-line pt-6 sm:grid-cols-4">
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            部署集群
          </Text>
          <Text size="sm">{server.clusterName || '-'}</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            HTTP
          </Text>
          <div>
            <StatusBadge active={httpOn} activeText="监听中" inactiveText="未开启" />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            HTTPS
          </Text>
          <div>
            <StatusBadge active={httpsOn} activeText="监听中" inactiveText="未开启" />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            源站数量
          </Text>
          <Text size="sm">{server.origins.length}</Text>
        </div>
      </div>

      {server.cname && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-kumo-line pt-6">
          <div className="flex flex-col gap-1">
            <Text size="sm">CNAME 地址</Text>
            <Text variant="secondary" size="xs">
              将域名 CNAME 解析到该地址即可接入
            </Text>
          </div>
          <ClipboardText text={server.cname} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 border-t border-kumo-line pt-6 lg:grid-cols-2">
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <Text variant="heading" as="h3">
              绑定域名
            </Text>
            <Button
              variant="ghost"
              size="sm"
              icon={ArrowRightIcon}
              onClick={() => navigate(`${base}/settings/domains`)}
            >
              管理域名
            </Button>
          </div>
          {server.domains.length === 0 ? (
            <Text variant="secondary" size="sm">
              尚未绑定域名
            </Text>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {server.domains.map((domain) => (
                <Badge key={domain} variant="secondary">
                  {domain}
                </Badge>
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <Text variant="heading" as="h3">
              源站
            </Text>
            <Button
              variant="ghost"
              size="sm"
              icon={ArrowRightIcon}
              onClick={() => navigate(`${base}/settings/reverseProxy`)}
            >
              管理源站
            </Button>
          </div>
          {server.origins.length === 0 ? (
            <Text variant="secondary" size="sm">
              尚未配置源站
            </Text>
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>地址</Table.Head>
                  <Table.Head>权重</Table.Head>
                  <Table.Head>状态</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {server.origins.slice(0, 5).map((origin) => (
                  <Table.Row key={origin.id}>
                    <Table.Cell>
                      <Text size="sm">{origin.addr}</Text>
                    </Table.Cell>
                    <Table.Cell>{origin.weight || 10}</Table.Cell>
                    <Table.Cell>
                      <StatusBadge active={origin.isOn} />
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </section>
      </div>

      <section className="flex flex-col gap-3 border-t border-kumo-line pt-6">
        <Text variant="heading" as="h3">
          快捷入口
        </Text>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => navigate(`${base}/settings/http`)}>
            HTTP 设置
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate(`${base}/settings/https`)}>
            HTTPS 设置
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate(`${base}/settings/waf`)}>
            WAF 防护
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate(`${base}/settings/cache`)}>
            缓存配置
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate(`${base}/stats`)}>
            统计监控
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate(`${base}/logs`)}>
            访问日志
          </Button>
        </div>
      </section>
    </div>
  )
}
