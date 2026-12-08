/*
 * Provera na telefonu: snimci menija, slot aparata sa tri bubnja, bannera, svake igre, rezultata, leaderboarda i QR ekrana u tri veličine
 * telefona (uspravno, položeno, mali ekran), sa emulacijom dodira. Bez dodatnih paketa: pokreće
 * lokalni Chrome u headless režimu i upravlja njime preko DevTools protokola.
 *
 *   npm run dev                      (u drugom terminalu)
 *   npm run check:mobile             snimci idu u .mobile-shots/
 *   npm run check:mobile -- clion    samo meni, banner i igra jednog proizvoda
 *
 * Promenljive: APP_URL (podrazumevano http://localhost:5173/), CHROME_PATH (putanja do Chrome-a).
 * Greške iz konzole stranice ispisuju se na kraju.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const APP_URL = process.env.APP_URL ?? 'http://localhost:5173/'
const OUT = join(process.cwd(), '.mobile-shots')
const PORT = 9338
const DEVICES = [
  { name: 'portrait', width: 390, height: 844 },
  { name: 'landscape', width: 844, height: 390 },
  { name: 'small', width: 360, height: 640 },
]
const PRODUCTS = ['clion', 'pycharm', 'intellij-idea', 'webstorm', 'air', 'datagrip', 'rider']
const only = process.argv[2]
const COUNTDOWN_MS = 4600 // odbrojavanje 3-2-1 + GO!

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean)

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const store = (call) => `import('/src/app/store.js').then((m) => m.useAppStore.getState().${call})`

async function main() {
  const chromePath = CHROME_CANDIDATES.find((path) => existsSync(path))
  if (!chromePath) throw new Error('Chrome nije pronađen; postavi CHROME_PATH.')
  mkdirSync(OUT, { recursive: true })
  const profile = mkdtempSync(join(tmpdir(), 'mobile-check-'))
  const chrome = spawn(
    chromePath,
    ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--mute-audio', 'about:blank'],
    { stdio: 'ignore' },
  )

  try {
    let version
    for (let i = 0; i < 50 && !version; i++) {
      version = await fetch(`http://127.0.0.1:${PORT}/json/version`)
        .then((r) => r.json())
        .catch(() => sleep(200))
    }
    const cdp = await connect(version.webSocketDebuggerUrl)
    const errors = []

    for (const device of DEVICES) {
      const page = await cdp.newPage(device, (text) => errors.push(`[${device.name}] ${text}`))
      await page.go(APP_URL)
      const shot = (name) => page.screenshot(join(OUT, `${device.name}-${name}.png`))

      await shot('menu')
      // Popup za izbor igre (ikonica džojpada u gornjoj traci menija).
      await page.eval(`document.querySelector('[aria-label="Izaberi igru"]').click()`)
      await sleep(500)
      await shot('picker')
      await page.eval(`document.querySelector('[aria-label="Izaberi igru"]').click()`)
      await sleep(300)
      // Slot aparat sa tri bubnja (tri brza pritiska na SPIN, sa razmakom kao prst): aparat, pa jedan
      // spin za poene sa salda, snimljen čim bubnjevi stanu (sa `?slot=win` u APP_URL to je dobitak).
      const spinButton = `[...document.querySelectorAll('button')].find((b) => /^(SPIN|STOP)$/.test(b.textContent.trim()))`
      for (let i = 0; i < 3; i++) {
        await page.eval(`${spinButton}.click()`)
        await sleep(120)
      }
      await sleep(1500)
      await shot('machine')
      await page.eval(`${spinButton}.click()`)
      await sleep(1000)
      for (let i = 0; i < 40 && (await page.eval(`${spinButton}.textContent.trim()`)) === 'STOP'; i++) await sleep(150)
      await sleep(300)
      await shot('machine-spin')
      await page.eval(`document.querySelector('[aria-label="Zatvori (Esc)"]')?.click()`)
      await sleep(300)
      const products = only ? [only] : PRODUCTS
      await page.eval(store(`selectProduct('${products[0]}')`))
      await sleep(900)
      await shot('banner')
      for (const id of products) {
        await page.eval(store(`playProduct('${id}')`))
        await sleep(COUNTDOWN_MS)
        await shot(`game-${id}`)
      }
      if (!only) {
        await page.eval(store(`finishGame({ gameId: 'inheritance-run', score: 1234, reason: 'timeout', summary: null })`))
        await sleep(1500)
        await shot('results')
        // Poslednja igra je Rider (inheritance-run). Upis nadimka: sa `npm run dev:api` plasman, bez njega poruka o grešci (oba stanja moraju da stanu).
        await page.eval(`(() => {
          const input = document.querySelector('#nickname')
          const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
          setValue.call(input, 'mobile_check')
          input.dispatchEvent(new Event('input', { bubbles: true }))
          setTimeout(() => input.form.requestSubmit(), 50)
        })()`)
        await sleep(1500)
        await shot('results-saved')
        await page.eval(store('openLeaderboard()'))
        await sleep(900)
        await shot('leaderboard')
        await page.eval(store('openShare()'))
        await sleep(900)
        await shot('share')
      }
      await page.close()
    }

    console.log(`Snimci: ${OUT}`)
    if (errors.length) console.log(`Greške u konzoli:\n${errors.join('\n')}`)
    cdp.close()
  } finally {
    chrome.kill()
    await sleep(300)
    rmSync(profile, { recursive: true, force: true })
  }
}

/** Minimalan DevTools klijent (Node 22+ ima ugrađen WebSocket). */
async function connect(url) {
  const ws = new WebSocket(url)
  await new Promise((resolve) => ws.addEventListener('open', resolve))
  let nextId = 0
  const pending = new Map()
  const listeners = new Set()
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg)
      pending.delete(msg.id)
    } else for (const listener of listeners) listener(msg)
  })
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++nextId
      pending.set(id, (msg) => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result)))
      ws.send(JSON.stringify({ id, method, params, sessionId }))
    })

  return {
    close: () => ws.close(),
    async newPage({ width, height }, onError) {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
      const call = (method, params) => send(method, params, sessionId)
      listeners.add((msg) => {
        if (msg.sessionId !== sessionId) return
        if (msg.method === 'Runtime.exceptionThrown') {
          onError(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text)
        }
        if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
          onError(msg.params.args.map((arg) => arg.value ?? arg.description).join(' '))
        }
      })
      await call('Runtime.enable')
      await call('Page.enable')
      await call('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 2,
        mobile: true,
        screenOrientation: width > height ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 },
      })
      await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
      return {
        async go(url) {
          await call('Page.navigate', { url })
          await sleep(2500)
        },
        async eval(expression) {
          const result = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
          if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description)
          return result.result?.value
        },
        async screenshot(path) {
          const { data } = await call('Page.captureScreenshot', { format: 'png' })
          writeFileSync(path, Buffer.from(data, 'base64'))
        },
        close: () => send('Target.closeTarget', { targetId }),
      }
    },
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
