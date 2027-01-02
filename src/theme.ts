import { writable } from 'svelte/store'

type Theme = 'light' | 'dark'
const key = 'nextup.theme'

interface ThemeHost {
  localStorage: Pick<Storage, 'getItem' | 'setItem'>
  addEventListener(
    type: 'storage',
    callback: (event: Pick<StorageEvent, 'key' | 'newValue'>) => void,
  ): void
}

// One instance per WebView for the lifetime of its document.
export function createTheme(host: ThemeHost, root: Pick<HTMLElement, 'dataset'>) {
  const current = writable<Theme>('light')
  function apply(value: string | null) {
    const mode = value === 'dark' ? 'dark' : 'light'
    root.dataset.theme = mode
    current.set(mode)
  }

  try {
    apply(host.localStorage.getItem(key))
  } catch {
    apply(null)
  }
  host.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) apply(event.newValue)
  })

  return {
    subscribe: current.subscribe,
    toggle() {
      const next = root.dataset.theme === 'dark' ? 'light' : 'dark'
      apply(next)
      try {
        host.localStorage.setItem(key, next)
      } catch {
        // Keep the current window usable if WebView storage is disabled.
      }
    },
  }
}
