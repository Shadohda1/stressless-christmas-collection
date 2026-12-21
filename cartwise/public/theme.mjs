// Resolve the palette in the document head, before the first paint.
;(() => {
  const key = 'cartwise.theme.v1'
  const page = document.documentElement
  const tint = document.querySelector('meta[name="theme-color"]')
  const lightTint = tint.content
  const system = window.matchMedia?.('(prefers-color-scheme: dark)')
  let picker, status

  function apply(value) {
    const mode = value === 'dark' || value === 'light' ? value : 'system'
    const dark = mode === 'dark' || (mode === 'system' && system?.matches)
    page.dataset.theme = mode
    page.dataset.scheme = dark ? 'dark' : 'light'
    tint.content = dark ? tint.dataset.dark : lightTint
    if (picker) picker.value = mode
  }

  function restore() {
    try {
      apply(localStorage.getItem(key))
      if (status) status.textContent = ''
    } catch {
      apply(page.dataset.theme)
    }
  }

  restore()
  const follow = () => {
    if (page.dataset.theme === 'system') apply('system')
  }
  if (system?.addEventListener) system.addEventListener('change', follow)
  else system?.addListener?.(follow)

  document.addEventListener('DOMContentLoaded', () => {
    picker = document.getElementById('theme')
    status = document.getElementById('themeStatus')
    picker.value = page.dataset.theme
    picker.addEventListener('change', () => {
      apply(picker.value)
      try {
        if (picker.value === 'system') localStorage.removeItem(key)
        else localStorage.setItem(key, picker.value)
        status.textContent = ''
      } catch {
        status.textContent = 'Theme changed for this tab only. Browser storage is unavailable.'
      }
    })
  })

  window.addEventListener('storage', event => {
    // Read the latest value in case multiple tabs changed it in quick succession.
    if (event.key === key || event.key === null) restore()
  })
  window.addEventListener('pageshow', event => {
    if (event.persisted && !status?.textContent) restore()
  })
})()
