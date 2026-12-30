import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ThemeColorPicker } from './ThemeColorPicker'

describe('ThemeColorPicker', () => {
  it('opens the hue palette, previews changes and commits on release', async () => {
    const onReset = vi.fn()
    const onHueCommit = vi.fn()
    render(<ThemeColorPicker hue={260} isDefault={false} onHueCommit={onHueCommit} onReset={onReset} />)

    await userEvent.click(screen.getByRole('button', { name: '主题色' }))
    expect(await screen.findByText('主题色', { selector: 'h2' })).toBeTruthy()
    const slider = screen.getByRole('slider', { name: '主题色' }) as HTMLInputElement
    expect(slider.value).toBe('260')
    expect(screen.getByText('260')).toBeTruthy()

    fireEvent.change(slider, { target: { value: '180' } })
    await waitFor(() => {
      expect(document.documentElement.style.getPropertyValue('--theme-hue')).toBe('180')
    })
    expect(screen.getByText('180')).toBeTruthy()

    fireEvent.pointerUp(slider)
    expect(onHueCommit).toHaveBeenCalledWith(180)

    await userEvent.click(screen.getByRole('button', { name: '恢复默认' }))
    expect(onReset).toHaveBeenCalledTimes(1)
  })

  it('hides the reset button for the default theme', async () => {
    render(<ThemeColorPicker hue={260} isDefault onHueCommit={vi.fn()} onReset={vi.fn()} />)

    await userEvent.click(screen.getByRole('button', { name: '主题色' }))
    expect(await screen.findByText('主题色', { selector: 'h2' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '恢复默认' })).toBeNull()
  })
})
