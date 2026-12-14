export type HotkeyAction = 'before' | 'perspective' | 'reset' | 'apply' | 'export' | 'exportAll' | 'playPause'

export const HOTKEY_LABELS: Record<HotkeyAction, string> = {
  before: 'Before / after',
  perspective: 'Perspective toggle',
  reset: 'Reset camera',
  apply: 'Apply modifications',
  export: 'Export current texture',
  exportAll: 'Export all textures',
  playPause: 'Play / pause animation',
}

export const DEFAULT_HOTKEYS: Record<HotkeyAction, string> = {
  before: 'KeyB',
  perspective: 'KeyP',
  reset: 'KeyR',
  apply: 'KeyA',
  export: 'KeyE',
  exportAll: 'Shift+KeyE',
  playPause: 'Space',
}

export function eventMatches(event: KeyboardEvent, combo: string): boolean {
  const parts = combo.split('+')
  const code = parts[parts.length - 1]
  return event.code === code
    && event.shiftKey === parts.includes('Shift')
    && event.altKey === parts.includes('Alt')
    && event.ctrlKey === parts.includes('Control')
}

export function eventToCombo(event: KeyboardEvent): string {
  const parts: string[] = []
  if (event.ctrlKey) parts.push('Control')
  if (event.altKey) parts.push('Alt')
  if (event.shiftKey) parts.push('Shift')
  if (['Space', 'Tab', 'Enter'].includes(event.code)) {
    parts.push(event.code)
  } else if (event.code.startsWith('Key')) {
    parts.push(event.code)
  } else if (event.code.startsWith('Digit')) {
    parts.push(event.code)
  } else {
    return ''
  }
  return parts.join('+')
}

export function formatCombo(combo: string): string {
  return combo.replace('Key', '').replace('Digit', '').replace('+', ' + ').replace('Shift', 'Shift+')
}
