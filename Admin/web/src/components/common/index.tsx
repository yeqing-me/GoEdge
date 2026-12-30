import { Badge } from '@cloudflare/kumo/components/badge'
import { Button, type ButtonProps } from '@cloudflare/kumo/components/button'
import { Empty } from '@cloudflare/kumo/components/empty'
import { LayerDialog } from '@cloudflare/kumo/components/layer-dialog'
import { Loader } from '@cloudflare/kumo/components/loader'
import { Pagination } from '@cloudflare/kumo/components/pagination'
import { Text } from '@cloudflare/kumo/components/text'
import { Tooltip } from '@cloudflare/kumo/components/tooltip'
import { useEffect, useRef, type ReactNode } from 'react'
import { toast } from 'sonner'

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

function useBannerToast(message: string, notify: () => void) {
  const notifiedRef = useRef('')
  useEffect(() => {
    if (!message) {
      notifiedRef.current = ''
      return
    }
    if (notifiedRef.current === message) {
      return
    }
    notifiedRef.current = message
    notify()
  }, [message])
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  useBannerToast(message, () => {
    toast.error(message, onRetry ? { action: { label: '重试', onClick: onRetry } } : undefined)
  })
  return null
}

export function SuccessBanner({ message }: { message: string }) {
  useBannerToast(message, () => {
    toast.success(message)
  })
  return null
}

export function InfoBanner({ message }: { message: string }) {
  useBannerToast(message, () => {
    toast.info(message)
  })
  return null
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
  return <Empty title={title} description={description} contents={action} />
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
  onPerPageChange,
}: {
  page: number
  perPage: number
  total: number
  onPageChange: (nextPage: number) => void
  onPerPageChange?: (nextPerPage: number) => void
}) {
  const pageSizeOptions = Array.from(new Set([10, 20, 50, 100, perPage])).sort((a, b) => a - b)
  const range =
    total === 0 ? '0-0' : `${(page - 1) * perPage + 1}-${Math.min(page * perPage, total)}`
  return (
    <div className="flex flex-col gap-3 border-t border-kumo-hairline px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-xs text-kumo-subtle whitespace-nowrap">
        共 {total} 条，显示第 {range} 条
      </span>
      <div className="flex items-center gap-2">
        {onPerPageChange && (
          <select
            aria-label="每页条数"
            value={perPage}
            onChange={(e) => onPerPageChange(Number(e.target.value))}
            className="h-9 shrink-0 rounded-lg border-0 bg-kumo-control px-2.5 text-sm text-kumo-default ring ring-kumo-line outline-none focus:outline-none focus:ring-[1.5px] focus:ring-kumo-focus/50"
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {size} 条/页
              </option>
            ))}
          </select>
        )}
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
          <Pagination.Controls />
        </Pagination>
      </div>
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
  title: ReactNode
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
          className="size-8 justify-center p-0"
          onClick={onClick}
        />
      }
    />
  )
}
