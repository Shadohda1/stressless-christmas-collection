// Installation is always initiated by the user. Never request notification permission here.
const sheet = document.getElementById('installHelp')
const trigger = document.getElementById('installButton')
const status = document.getElementById('installStatus')
const offline = document.getElementById('offlineStatus')
const mode = matchMedia('(display-mode: standalone)')
let invitation
function update() {
  const standalone = mode.matches || navigator.standalone === true
  trigger.hidden = standalone || !invitation
  sheet.querySelector('summary').textContent = standalone ? 'Offline access' : 'Install app'
  status.textContent = standalone ? 'Open as an installed web app.' :
    'In Safari on iPhone, choose Share, then Add to Home Screen. In a compatible desktop or Android browser, look for Install app or Add to Home screen in the menu.'
}
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  invitation = event
  update()
})
window.addEventListener('appinstalled', () => {
  invitation = null
  update()
  status.textContent = 'Installation accepted. Open the app from your device and check offline access.'
})
mode.addEventListener?.('change', update)
trigger.addEventListener('click', async () => {
  if (!invitation) return
  const prompt = invitation
  invitation = null
  trigger.hidden = true
  try {
    await prompt.prompt()
    await prompt.userChoice
  } catch {
    status.textContent = 'Install prompt unavailable. Try the browser menu.'
  }
})
update()
async function checkCache() {
  offline.textContent = 'Offline files unconfirmed. Open while connected and check again.'
  try {
    if (!navigator.serviceWorker?.controller) return
    const keys = (await caches.keys()).filter(name=>name.startsWith('be-ready-shell-'))
    if (keys.length !== 1) return
    const cache = await caches.open(keys[0])
    const records = await cache.keys()
    if (records.length && await cache.match('/index.html') && await cache.match('/app.mjs'))
      offline.textContent = 'Offline files detected in this browser. Test by reopening offline before relying on them.'
  } catch { /* Local storage access is optional. */ }
}
sheet.addEventListener('toggle', () => { if (sheet.open) checkCache() })
navigator.serviceWorker?.addEventListener('controllerchange', checkCache)
