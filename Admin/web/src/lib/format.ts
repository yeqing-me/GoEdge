export function formatBytes(value: number | undefined | null): string {
  if (!value || !Number.isFinite(value) || value <= 0) {
    return '0 B'
  }
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB']
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1)
  const amount = value / Math.pow(1024, index)
  return `${amount >= 100 || index === 0 ? amount.toFixed(0) : amount.toFixed(1)} ${units[index]}`
}

export function formatBitsPerSecond(value: number | undefined | null): string {
  if (!value || !Number.isFinite(value) || value <= 0) {
    return '0 bps'
  }
  const units = ['bps', 'Kbps', 'Mbps', 'Gbps', 'Tbps']
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1000)), units.length - 1)
  const amount = value / Math.pow(1000, index)
  return `${amount >= 100 || index === 0 ? amount.toFixed(0) : amount.toFixed(1)} ${units[index]}`
}

export function formatNumber(value: number | undefined | null): string {
  if (!value || !Number.isFinite(value)) {
    return '0'
  }
  return value.toLocaleString('zh-CN')
}

export function formatPercent(value: number | undefined | null, digits = 1): string {
  if (!value || !Number.isFinite(value)) {
    return '0%'
  }
  return `${value.toFixed(digits)}%`
}

export function formatTimestamp(ts: number | undefined | null): string {
  if (!ts || ts <= 0) {
    return '-'
  }
  const date = new Date(ts > 1e12 ? ts : ts * 1000)
  return date.toLocaleString('zh-CN', { hour12: false })
}
