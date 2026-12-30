// TC03, dashboard half: opens the built dashboard against the local TC03 API, posts one more SIMULATED reading
// while the page is open, times how long it takes to appear, and saves screenshots of every page.
// Needs: tc03_pipeline.py --hold running with TC03_KEY set, `vite preview` on port 4173, and playwright-core + Chrome.
import { chromium } from 'playwright-core'

const [, , outDir] = process.argv
const API = 'http://127.0.0.1:5055'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
await page.addInitScript((api) => localStorage.setItem('vikasa-api-url', api), API)
await page.goto('http://localhost:4173/')
await page.getByText('0.192').first().waitFor({ timeout: 20000 })
console.log('PASS  dashboard shows the firmware reading: NDVI 0.192')

const now = new Date().toISOString()
const started = Date.now()
const response = await fetch(`${API}/api/sensor-data`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-API-Key': process.env.TC03_KEY },
  body: JSON.stringify({ reading_id: `VIKASA-SIM-LIVE-${started}`, plant_id: 'SIM-FW', session_id: 'SIM-TC03',
    operator_id: 'TC03-SCRIPT', timestamp: now, red_reflectance: 8, nir_reflectance: 45, ndvi: 0.698,
    temperature_c: 26.4, humidity_pct: 58, soil_moisture_pct: 55, ambient_light_raw: 2400, notes: 'SIMULATED' }),
})
await page.getByText('0.698').first().waitFor({ timeout: 30000 })
console.log(`PASS  new reading (HTTP ${response.status}) appeared without a page reload after ${((Date.now() - started) / 1000).toFixed(1)} s`)

for (const [name, path] of [['overview', '/'], ['plants', '/plants'], ['optical', '/optical'], ['environment', '/environment'],
  ['history', '/history'], ['alerts', '/alerts'], ['system', '/system']]) {
  await page.goto(`http://localhost:4173${path}`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${outDir}/${name}.png`, fullPage: true })
}
console.log(errors.length ? `FAIL  page errors: ${errors.join('; ')}` : 'PASS  7 pages rendered with no page errors')
await browser.close()
