import { Banner } from '@cloudflare/kumo/components/banner'
import { Button } from '@cloudflare/kumo/components/button'
import { InfoIcon } from '@phosphor-icons/react'
import { useEffect, useState, type ReactNode } from 'react'
import { api } from '@/api/client'

export function TipMessageBox({ code, children }: { code: string; children: ReactNode }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .get<{ visible?: boolean }>(`/ui/tips/${encodeURIComponent(code)}`)
      .then((res) => {
        if (!cancelled) setVisible(Boolean(res.visible))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [code])

  if (!visible) return null

  async function close() {
    setVisible(false)
    try {
      await api.post(`/ui/tips/${encodeURIComponent(code)}/hide`)
    } catch {}
  }

  return (
    <Banner
      variant="default"
      icon={<InfoIcon weight="fill" />}
      description={children}
      action={
        <Button variant="ghost" size="sm" onClick={() => void close()}>
          关闭
        </Button>
      }
    />
  )
}
