import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeftIcon } from '@phosphor-icons/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ErrorBanner, PageHeader, SuccessBanner } from '@/components/common'

type Step = 'prepare' | 'database' | 'api' | 'address' | 'admin' | 'upgrade' | 'finish'

const STEPS: { value: Step; label: string }[] = [
  { value: 'prepare', label: '开始' },
  { value: 'database', label: '迁移数据库' },
  { value: 'api', label: '迁移 API 节点' },
  { value: 'address', label: '变更地址' },
  { value: 'admin', label: '迁移管理平台' },
  { value: 'upgrade', label: '升级节点配置' },
  { value: 'finish', label: '完成' },
]

export function SettingsTransferPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>('prepare')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)

  const [databaseChanged, setDatabaseChanged] = useState('1')
  const [databaseTransferred, setDatabaseTransferred] = useState('0')

  const [apiNodeChanged, setApiNodeChanged] = useState('1')
  const [apiNodeInstalled, setApiNodeInstalled] = useState('1')
  const [apiNodeHost, setApiNodeHost] = useState('')
  const [apiNodePort, setApiNodePort] = useState('')
  const [apiNodeProtocol, setApiNodeProtocol] = useState('http')

  const [apiAddressHosts, setApiAddressHosts] = useState<string[]>([])
  const [newHosts, setNewHosts] = useState<Record<string, string>>({})

  const [adminNodeChanged, setAdminNodeChanged] = useState('1')
  const [adminNodeInstalled, setAdminNodeInstalled] = useState('1')

  const [isUpgrading, setIsUpgrading] = useState(false)
  const [countNodes, setCountNodes] = useState(0)
  const [countFinishedNodes, setCountFinishedNodes] = useState(0)
  const [percentNodes, setPercentNodes] = useState(0)
  const cancelledRef = useRef(false)

  useEffect(() => {
    return () => {
      cancelledRef.current = true
    }
  }, [])

  const clearMessages = () => {
    setError('')
    setNotice('')
  }

  function goDatabase() {
    clearMessages()
    if (databaseChanged === '1' && databaseTransferred === '0') {
      setError('请先将当前的数据导入到新的数据库中')
      return
    }
    setStep('api')
  }

  async function goAPI(nextStep: Step) {
    clearMessages()
    if (apiNodeChanged === '0') {
      setStep('admin')
      return
    }
    if (apiNodeInstalled === '0') {
      setError('请先安装新的 API 节点')
      return
    }
    setSaving(true)
    try {
      const res = await api.post<{ hosts: string[] }>('/settings/transfer/validate-api', {
        host: apiNodeHost,
        port: apiNodePort,
        protocol: apiNodeProtocol,
      })
      setApiAddressHosts(res.hosts ?? [])
      setNewHosts({})
      setStep(nextStep)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '测试新 API 节点失败')
    } finally {
      setSaving(false)
    }
  }

  async function updateHosts() {
    clearMessages()
    setSaving(true)
    try {
      const oldHosts = apiAddressHosts
      const mappedNewHosts = apiAddressHosts.map((host) => newHosts[host] || '')
      await api.post('/settings/transfer/update-hosts', {
        protocol: apiNodeProtocol,
        host: apiNodeHost,
        port: apiNodePort,
        oldHosts,
        newHosts: mappedNewHosts,
      })
      setStep('admin')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新 API 节点地址失败')
    } finally {
      setSaving(false)
    }
  }

  function goAdmin() {
    clearMessages()
    if (adminNodeChanged === '1' && adminNodeInstalled === '0') {
      setError('请先安装新的管理平台')
      return
    }
    if (apiNodeChanged === '0') {
      setStep('finish')
    } else {
      setStep('upgrade')
    }
  }

  const runUpgradeLoop = useCallback(
    async (totalNodes: number) => {
      while (!cancelledRef.current) {
        try {
          const res = await api.post<{ hasNext: boolean; count: number }>('/settings/transfer/upgrade-nodes', {
            apiNodeProtocol,
            apiNodeHost,
            apiNodePort: Number(apiNodePort) || apiNodePort,
          })
          setCountFinishedNodes((current) => {
            const next = current + res.count
            setPercentNodes(totalNodes > 0 ? Math.min(100, Math.round((next * 100) / totalNodes)) : 100)
            return next
          })
          if (!res.hasNext) {
            setIsUpgrading(false)
            setPercentNodes(100)
            setNotice('边缘节点 API 地址升级已完成')
            break
          }
          await new Promise((resolve) => window.setTimeout(resolve, 5000))
        } catch (err) {
          setIsUpgrading(false)
          setError(err instanceof ApiError ? err.message : '升级节点失败')
          break
        }
      }
    },
    [apiNodeHost, apiNodePort, apiNodeProtocol],
  )

  async function startUpgrade() {
    clearMessages()
    setPercentNodes(0)
    setCountNodes(0)
    setCountFinishedNodes(0)
    setSaving(true)
    try {
      const res = await api.post<{ countNodes: number }>('/settings/transfer/stat-nodes')
      setCountNodes(res.countNodes)
      if (res.countNodes === 0) {
        setIsUpgrading(true)
        setPercentNodes(100)
        return
      }
      setIsUpgrading(true)
      setSaving(false)
      void runUpgradeLoop(res.countNodes)
      return
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '统计节点失败')
    } finally {
      setSaving(false)
    }
  }

  const currentStepIndex = STEPS.findIndex((item) => item.value === step)

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/settings')}>
            返回系统设置
          </Button>
        }
        title="迁移向导"
        description="将当前平台配置迁移到新的平台"
      />
      {error && <ErrorBanner message={error} />}
      {notice && <SuccessBanner message={notice} />}

      <div className="flex flex-wrap gap-2 border-t border-kumo-line pt-5">
        {STEPS.map((item, index) => (
          <Badge key={item.value} variant={index === currentStepIndex ? 'primary' : index < currentStepIndex ? 'success' : 'secondary'}>
            {index + 1}. {item.label}
          </Badge>
        ))}
      </div>

      {step === 'prepare' && (
        <section className="flex flex-col gap-4 border-t border-kumo-line pt-5">
          <Text size="sm">通过此引导程序可以帮助你将当前平台配置迁移到新的平台中。</Text>
          <Text variant="secondary" size="sm">
            每个步骤请小心操作, 一旦配置错误可能需要手工还原。
          </Text>
          <div>
            <Button variant="primary" onClick={() => setStep('database')}>
              下一步
            </Button>
          </div>
        </section>
      )}

      {step === 'database' && (
        <section className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
          <Select
            label="数据库地址是否改变?"
            value={databaseChanged}
            onValueChange={(v) => setDatabaseChanged(String(v ?? '0'))}
            items={[
              { value: '0', label: '没有变' },
              { value: '1', label: '变了' },
            ]}
          />
          {databaseChanged === '1' && (
            <Select
              label="数据是否已经导入到新的数据库?"
              value={databaseTransferred}
              onValueChange={(v) => setDatabaseTransferred(String(v ?? '0'))}
              items={[
                { value: '0', label: '没有导入' },
                { value: '1', label: '已经导入' },
              ]}
            />
          )}
          {databaseChanged === '1' && databaseTransferred === '0' && (
            <Text variant="error" size="sm">
              请自行将当前数据库中数据导入到新的数据库中。
            </Text>
          )}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setStep('prepare')}>
              上一步
            </Button>
            <Button variant="primary" onClick={goDatabase}>
              下一步
            </Button>
          </div>
        </section>
      )}

      {step === 'api' && (
        <section className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
          <Select
            label="API 节点地址是否变更?"
            value={apiNodeChanged}
            onValueChange={(v) => setApiNodeChanged(String(v ?? '0'))}
            items={[
              { value: '1', label: '已经变更' },
              { value: '0', label: '没有变更' },
            ]}
          />
          {apiNodeChanged === '1' && (
            <>
              <Select
                label="是否已安装新的 API 节点"
                value={apiNodeInstalled}
                onValueChange={(v) => setApiNodeInstalled(String(v ?? '0'))}
                items={[
                  { value: '1', label: '已经安装' },
                  { value: '0', label: '没有安装' },
                ]}
              />
              {apiNodeInstalled === '0' && (
                <Text variant="error" size="sm">
                  请先安装新的 API 节点, 拷贝当前的 configs/api.yaml 和 configs/db.yaml 到新 API 节点对应位置, 并修改 db.yaml 中的数据库配置。
                </Text>
              )}
              <Input label="新的 API 节点 IP 或域名 *" value={apiNodeHost} onChange={(e) => setApiNodeHost(e.target.value)} />
              <Input label="新的 API 节点端口 *" value={apiNodePort} onChange={(e) => setApiNodePort(e.target.value)} />
              <Select
                label="新的 API 节点协议"
                value={apiNodeProtocol}
                onValueChange={(v) => setApiNodeProtocol(String(v ?? 'http'))}
                items={[
                  { value: 'http', label: 'HTTP' },
                  { value: 'https', label: 'HTTPS' },
                ]}
              />
            </>
          )}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setStep('database')}>
              上一步
            </Button>
            <Button variant="primary" loading={saving} onClick={() => void goAPI('address')}>
              下一步
            </Button>
          </div>
        </section>
      )}

      {step === 'address' && (
        <section className="flex max-w-3xl flex-col gap-4 border-t border-kumo-line pt-5">
          <Text variant="secondary" size="sm">
            修改 API 节点原地址为新地址, 留空表示不修改。
          </Text>
          {apiAddressHosts.length === 0 ? (
            <Text variant="secondary" size="sm">
              没有需要修改的 API 节点地址
            </Text>
          ) : (
            <div className="flex flex-col gap-3">
              {apiAddressHosts.map((host) => (
                <div key={host} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
                  <Text size="sm">{host}</Text>
                  <Input
                    label="新地址"
                    placeholder="留空表示不修改"
                    value={newHosts[host] || ''}
                    onChange={(e) => setNewHosts({ ...newHosts, [host]: e.target.value })}
                  />
                </div>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setStep('api')}>
              上一步
            </Button>
            <Button variant="primary" loading={saving} onClick={() => void updateHosts()}>
              下一步
            </Button>
          </div>
        </section>
      )}

      {step === 'admin' && (
        <section className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
          <Select
            label="管理平台地址是否变更?"
            value={adminNodeChanged}
            onValueChange={(v) => setAdminNodeChanged(String(v ?? '0'))}
            items={[
              { value: '1', label: '已经变更' },
              { value: '0', label: '没有变更' },
            ]}
          />
          {adminNodeChanged === '1' && (
            <>
              <Select
                label="是否已安装新的管理平台"
                value={adminNodeInstalled}
                onValueChange={(v) => setAdminNodeInstalled(String(v ?? '0'))}
                items={[
                  { value: '1', label: '已经安装' },
                  { value: '0', label: '没有安装' },
                ]}
              />
              {adminNodeInstalled === '0' && (
                <Text variant="error" size="sm">
                  请先安装新的管理平台, 拷贝当前管理平台 configs/ 目录下的配置到新管理平台对应位置。
                </Text>
              )}
            </>
          )}
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() => setStep(apiNodeChanged === '1' ? 'address' : 'api')}
            >
              上一步
            </Button>
            <Button variant="primary" onClick={goAdmin}>
              下一步
            </Button>
          </div>
        </section>
      )}

      {step === 'upgrade' && (
        <section className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
          <Text size="sm">
            升级节点 API 地址配置为 {apiNodeProtocol}://{apiNodeHost.indexOf(':') >= 0 ? `[${apiNodeHost}]` : apiNodeHost}:{apiNodePort}
          </Text>
          <div className="grid grid-cols-3 gap-4">
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                当前平台节点数
              </Text>
              <Text size="sm">{isUpgrading ? countNodes : '-'}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                新平台节点数
              </Text>
              <Text size="sm">{isUpgrading ? countFinishedNodes : '-'}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                完成比例
              </Text>
              <Text size="sm">{isUpgrading ? `${percentNodes}%` : '-'}</Text>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={isUpgrading && percentNodes < 100} onClick={() => setStep('admin')}>
              上一步
            </Button>
            {!isUpgrading && (
              <Button variant="primary" loading={saving} onClick={() => void startUpgrade()}>
                开始升级
              </Button>
            )}
            {isUpgrading && percentNodes < 100 && <Button disabled>等待完成</Button>}
            {isUpgrading && percentNodes >= 100 && (
              <Button variant="primary" onClick={() => setStep('finish')}>
                下一步
              </Button>
            )}
          </div>
        </section>
      )}

      {step === 'finish' && (
        <section className="flex flex-col gap-4 border-t border-kumo-line pt-5">
          {adminNodeChanged === '1' ? (
            <Text size="sm">所有迁移任务已完成, 请登录新的管理平台进行管理。</Text>
          ) : (
            <Text size="sm">所有迁移任务已完成。</Text>
          )}
          <div className="flex gap-2">
            {apiNodeChanged === '1' && (
              <Button variant="secondary" onClick={() => setStep('upgrade')}>
                上一步
              </Button>
            )}
            <Button variant="primary" onClick={() => navigate('/')}>
              完成
            </Button>
          </div>
        </section>
      )}
    </div>
  )
}

export function SettingsPlaceholderPage({ title }: { title: string }) {
  const navigate = useNavigate()
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/settings')}>
            返回系统设置
          </Button>
        }
        title={title}
      />
      <Text variant="secondary" size="sm">
        此功能暂未开放, 敬请期待。
      </Text>
    </div>
  )
}
