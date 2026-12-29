import { Badge } from '@cloudflare/kumo/components/badge'
import { Banner } from '@cloudflare/kumo/components/banner'
import { Button, type ButtonProps } from '@cloudflare/kumo/components/button'
import { Empty } from '@cloudflare/kumo/components/empty'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { LayerDialog } from '@cloudflare/kumo/components/layer-dialog'
import { Loader } from '@cloudflare/kumo/components/loader'
import { Pagination } from '@cloudflare/kumo/components/pagination'
import { Text } from '@cloudflare/kumo/components/text'
import { Tooltip } from '@cloudflare/kumo/components/tooltip'
import { CheckCircleIcon, InfoIcon, WarningCircleIcon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  back?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        {back && <div className="mb-1">{back}</div>}
        <Text variant="heading" size="lg" as="h1">
          {title}
        </Text>
        {description && (
          <Text variant="secondary" size="sm">
            {description}
          </Text>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function LoadingState({ label = '加载中...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-kumo-subtle">
      <Loader size="lg" aria-label={label} />
    </div>
  )
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Banner
      variant="error"
      icon={<WarningCircleIcon weight="fill" />}
      description={message}
      action={
        onRetry ? (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            重试
          </Button>
        ) : undefined
      }
    />
  )
}

export function SuccessBanner({ message }: { message: string }) {
  return <Banner variant="default" icon={<CheckCircleIcon weight="fill" />} description={message} />
}

export function InfoBanner({ message }: { message: string }) {
  return <Banner variant="default" icon={<InfoIcon weight="fill" />} description={message} />
}

export function EmptyState({
  title = '暂无数据',
  description,
  action,
}: {
  title?: string
  description?: string
  action?: ReactNode
}) {
  return (
    <LayerCard className="p-8">
      <Empty title={title} description={description} contents={action} />
    </LayerCard>
  )
}

export function StatusBadge({
  active,
  activeText = '已启用',
  inactiveText = '已停用',
}: {
  active: boolean
  activeText?: string
  inactiveText?: string
}) {
  return active ? (
    <Badge variant="success" appearance="dot">
      {activeText}
    </Badge>
  ) : (
    <Badge variant="secondary" appearance="dot">
      {inactiveText}
    </Badge>
  )
}

export function LevelBadge({ level }: { level: string }) {
  switch (level) {
    case 'error':
      return <Badge variant="error">错误</Badge>
    case 'warning':
    case 'warn':
      return <Badge variant="beta">警告</Badge>
    case 'success':
      return <Badge variant="success">成功</Badge>
    default:
      return <Badge variant="secondary">{level || '信息'}</Badge>
  }
}

export function PaginationBar({
  page,
  perPage,
  total,
  onPageChange,
}: {
  page: number
  perPage: number
  total: number
  onPageChange: (nextPage: number) => void
}) {
  if (total <= perPage && page <= 1) {
    return null
  }
  return (
    <div className="flex justify-end pt-2">
      <Pagination
        page={page}
        perPage={perPage}
        totalCount={total}
        setPage={onPageChange}
        labels={{
          firstPage: '首页',
          previousPage: '上一页',
          nextPage: '下一页',
          lastPage: '末页',
          pageNumber: '页码',
          pageSize: '每页数量',
        }}
      >
        <Pagination.Info>
          {({ pageShowingRange, totalCount }) => (
            <Text variant="secondary" size="sm">
              第 {pageShowingRange} 条，共 {totalCount ?? 0} 条
            </Text>
          )}
        </Pagination.Info>
        <Pagination.Controls />
      </Pagination>
    </div>
  )
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmText = '确认',
  destructive = true,
  loading = false,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmText?: string
  destructive?: boolean
  loading?: boolean
  onConfirm: () => void | Promise<void>
}) {
  return (
    <LayerDialog.Root open={open} onOpenChange={onOpenChange}>
      <LayerDialog.Content size="sm">
        <LayerDialog.Title>{title}</LayerDialog.Title>
        <LayerDialog.Body>
          <Text variant="secondary" size="sm">
            {description}
          </Text>
        </LayerDialog.Body>
        <LayerDialog.Actions>
          <LayerDialog.Actions.Primary
            variant={destructive ? 'destructive' : 'primary'}
            loading={loading}
            onClick={() => void onConfirm()}
          >
            {confirmText}
          </LayerDialog.Actions.Primary>
        </LayerDialog.Actions>
      </LayerDialog.Content>
    </LayerDialog.Root>
  )
}

export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  submitText = '保存',
  loading = false,
  size = 'base',
  onSubmit,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  submitText?: string
  loading?: boolean
  size?: 'sm' | 'base' | 'lg'
  onSubmit: () => void | Promise<void>
  children: ReactNode
}) {
  return (
    <LayerDialog.Root open={open} onOpenChange={onOpenChange}>
      <LayerDialog.Content size={size}>
        <LayerDialog.Title>{title}</LayerDialog.Title>
        {description && <LayerDialog.Description>{description}</LayerDialog.Description>}
        <LayerDialog.Body>
          <div className="flex flex-col gap-4">{children}</div>
        </LayerDialog.Body>
        <LayerDialog.Actions>
          <LayerDialog.Actions.Primary variant="primary" loading={loading} onClick={() => void onSubmit()}>
            {submitText}
          </LayerDialog.Actions.Primary>
        </LayerDialog.Actions>
      </LayerDialog.Content>
    </LayerDialog.Root>
  )
}

export function IconActionButton({
  label,
  icon,
  onClick,
  disabled,
  loading,
}: {
  label: string
  icon: ButtonProps['icon']
  onClick?: () => void
  disabled?: boolean
  loading?: boolean
}) {
  return (
    <Tooltip
      content={label}
      render={
        <Button
          variant="ghost"
          size="sm"
          icon={icon}
          aria-label={label}
          disabled={disabled}
          loading={loading}
          onClick={onClick}
        />
      }
    />
  )
}
