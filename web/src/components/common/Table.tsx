import { Table as KumoTable } from '@cloudflare/kumo/components/table'
import { forwardRef, type HTMLAttributes, type ReactNode, type TdHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type StickyColumn = 'left' | 'right'

type TableRootProps = HTMLAttributes<HTMLTableElement> & {
  layout?: 'auto' | 'fixed'
  footer?: ReactNode
  bare?: boolean
}

type TableHeaderProps = HTMLAttributes<HTMLTableSectionElement> & {
  variant?: 'default' | 'compact'
  sticky?: boolean
}

type TableRowProps = HTMLAttributes<HTMLTableRowElement> & {
  variant?: 'default' | 'selected'
}

type TableHeadProps = HTMLAttributes<HTMLTableCellElement> & {
  sticky?: StickyColumn
}

type TableCellProps = TdHTMLAttributes<HTMLTableCellElement> & {
  sticky?: StickyColumn
}

const TableRoot = forwardRef<HTMLTableElement, TableRootProps>(function TableRoot(
  { className, children, footer, bare = false, ...props },
  ref,
) {
  const table = (
    <div className="min-w-0">
      <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
        <KumoTable
          ref={ref}
          className={cn(
            '[&_td]:border-b [&_td]:border-kumo-fill [&_tr:last-child_td]:border-b-0',
            className,
          )}
          {...props}
        >
          {children}
        </KumoTable>
      </div>
    </div>
  )
  if (bare) {
    return (
      <>
        {table}
        {footer}
      </>
    )
  }
  return (
    <div className="overflow-hidden rounded-lg border border-kumo-hairline bg-kumo-base">
      {table}
      {footer}
    </div>
  )
})

const TableHeader = forwardRef<HTMLTableSectionElement, TableHeaderProps>(function TableHeader(
  { className, ...props },
  ref,
) {
  return (
    <KumoTable.Header
      ref={ref}
      className={cn('[&_tr]:bg-kumo-recessed [&_tr:hover]:bg-kumo-recessed', className)}
      {...props}
    />
  )
})

const TableRow = forwardRef<HTMLTableRowElement, TableRowProps>(function TableRow(
  { className, ...props },
  ref,
) {
  return (
    <KumoTable.Row
      ref={ref}
      className={cn('even:bg-transparent hover:bg-kumo-tint', className)}
      {...props}
    />
  )
})

const TableHead = forwardRef<HTMLTableCellElement, TableHeadProps>(function TableHead(
  { className, ...props },
  ref,
) {
  return <KumoTable.Head ref={ref} className={cn('whitespace-nowrap', className)} {...props} />
})

const TableCell = forwardRef<HTMLTableCellElement, TableCellProps>(function TableCell(props, ref) {
  return <KumoTable.Cell ref={ref} {...props} />
})

export const Table = Object.assign(TableRoot, {
  Header: TableHeader,
  Head: TableHead,
  Body: KumoTable.Body,
  Row: TableRow,
  Cell: TableCell,
  Footer: KumoTable.Footer,
  CheckCell: KumoTable.CheckCell,
  CheckHead: KumoTable.CheckHead,
  ResizeHandle: KumoTable.ResizeHandle,
})
