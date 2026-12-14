import { test, expect } from '@playwright/test'

// Siembra una racha de 3 días que termina ayer y deja hoy a 8 s del objetivo.
const seed = () => {
  if (sessionStorage.getItem('streak-seeded')) return
  sessionStorage.setItem('streak-seeded', '1')
  const pad = v => String(v).padStart(2, '0')
  const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const days = {}, now = new Date()
  for (let i = 1; i <= 3; i++) { const d = new Date(now); d.setDate(d.getDate() - i); days[key(d)] = 300 }
  days[key(now)] = 292
  localStorage.setItem('inhouse-read-streak-device', JSON.stringify({ v: 1, days, best: 3, celebrated: '' }))
  window.__widget = []
  window.__books = []
  window.InhouseStreak = { update: json => window.__widget.push(JSON.parse(json)), updateBook: json => window.__books.push(json ? JSON.parse(json) : null), canPin: () => true, isPlaced: () => false, requestPin: () => { window.__pinRequested = true } }
  window.__vibrations = []
  navigator.vibrate = pattern => { window.__vibrations.push(pattern); return true }
}

test('la racha se amplía tras 5 minutos de lectura y muestra la celebración', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(seed)
  const errors = []; page.on('pageerror', e => errors.push(e.message))
  await page.goto('./')
  const homeChip = page.locator('.header-actions [data-streak-chip]')
  await expect(homeChip).toHaveAttribute('data-state', 'idle')
  await expect(homeChip).toHaveAttribute('aria-label', 'Racha de 3 días. Te falta 1 minuto de lectura hoy.')

  await homeChip.click()
  const panel = page.getByRole('dialog', { name: /3 días de racha/ })
  await expect(panel).toBeVisible()
  await expect(panel.locator('.streak-day.is-done').first()).toBeVisible()
  await expect(panel.locator('.streak-day.is-today')).toHaveCount(1)
  // Android ofrece anclar el widget desde el panel.
  // The offer is its title and its drawing; the line under it appears only to say what to do next.
  await expect(panel.locator('[data-streak-widget-text]')).toBeHidden()
  await panel.getByRole('button', { name: /Añade la racha a tu pantalla de inicio/ }).click()
  expect(await page.evaluate(() => window.__pinRequested)).toBe(true)
  await expect(panel).toContainText('Confírmalo en el aviso de Android')
  await expect(panel.locator('[data-streak-widget-text]')).toHaveText('También puedes añadirlo desde los widgets del lanzador.')
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(homeChip).toBeFocused()

  await page.locator('#file-picker').setInputFiles('tests/e2e/fixtures/lectura-es.epub')
  await expect(page.locator('#reader-top-title')).not.toBeEmpty()
  const celebration = page.getByRole('dialog', { name: /Racha ampliada.*4 días de racha/ })
  await expect(celebration).toBeVisible({ timeout: 20_000 })
  await expect(celebration.locator('.streak-roll-new')).toHaveText('4')
  await expect(celebration.locator('.streak-week-day.is-today')).toHaveCount(1)
  const next = celebration.getByRole('button', { name: 'Continuar' })
  await expect(next).toBeFocused()
  // Vibraciones al encenderse la llama, al contar y al marcar el día.
  await expect.poll(() => page.evaluate(() => window.__vibrations.length)).toBeGreaterThanOrEqual(3)
  await next.click()
  await expect(celebration).toBeHidden()

  const readerChip = page.locator('.reader-heading [data-streak-chip]')
  await expect(readerChip).toHaveAttribute('data-state', 'lit')
  await expect(readerChip).toHaveText('4')
  // Solo los días cumplidos se sincronizan; el progreso de hoy queda en el dispositivo.
  const stored = await page.evaluate(() => ({
    synced: JSON.parse(localStorage.getItem('inhouse-read-streak')),
    device: JSON.parse(localStorage.getItem('inhouse-read-streak-device'))
  }))
  expect(Object.values(stored.synced.days).every(seconds => seconds === 300)).toBe(true)
  expect(Object.keys(stored.synced.days)).toHaveLength(4)
  expect(stored.synced.celebrated).toBe(stored.device.celebrated)
  // El widget recibe los cuatro días cumplidos, hoy incluido.
  const widget = await page.evaluate(() => window.__widget.at(-1))
  expect(widget.days).toHaveLength(4)
  expect(widget.days).toContain(widget.day)
  expect(widget.seconds).toBe(300)

  // Al volver a abrir la app el mismo día no se repite la celebración.
  await page.reload()
  await expect(page.locator('.header-actions [data-streak-chip]')).toHaveAttribute('data-state', 'lit')
  await page.locator('#file-picker').setInputFiles('tests/e2e/fixtures/lectura-es.epub')
  await expect(page.locator('#reader-top-title')).not.toBeEmpty()
  await page.waitForTimeout(2500)
  await expect(page.locator('.streak-celebration')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('el widget recibe el último libro y el ajuste lo quita', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 390, height: 844 })
  // Sin racha a punto de cumplirse: la celebración no debe tapar el lector.
  await page.addInitScript(() => {
    window.__books = []
    // StreakWidgetBridge retains the last PNG only on an explicit keepCover.
    window.InhouseStreak = {
      update() {}, canPin: () => false, isPlaced: () => false,
      updateBook(json) {
        const book = json ? JSON.parse(json) : null
        if (book?.keepCover === true) {
          if ('cover' in book) throw new Error('Unexpected image in a minutes-only update')
          book.cover = window.__books.at(-1)?.cover
        }
        window.__books.push(book)
      }
    }
  })
  await page.goto('./')
  await page.locator('#file-picker').setInputFiles('tests/e2e/fixtures/lectura-es.epub')
  await expect(page.locator('#reader-top-title')).not.toBeEmpty()
  // Mientras el libro carga, la cabecera del lector no acepta toques.
  // The press is retried only while the reader is still on screen: once it is accepted the reader hides at once, but
  // the shelf it returns to can keep the page busy for more than the 2 s below, and pressing a hidden button again
  // would wait for ever.
  await expect(page.locator('#reader-screen')).toBeVisible()
  await expect(async () => {
    if (await page.locator('#reader-screen').isVisible()) await page.locator('#reader-back').click({ timeout: 2_000 })
    await expect(page.locator('#reader-screen')).toBeHidden({ timeout: 2_000 })
  }).toPass({ timeout: 20_000 })
  await expect.poll(() => page.evaluate(() => window.__books.filter(Boolean).length), { timeout: 15_000 }).toBeGreaterThan(0)
  const books = await page.evaluate(() => window.__books)
  const book = books.at(-1)
  for (const entry of books.filter(Boolean)) expect(entry.cover).toMatch(/^iVBORw0KGgo/)
  expect(book.title).toBe('La Sala de Lectura')
  expect(book.cover).toMatch(/^iVBORw0KGgo/)
  expect(Number.isInteger(book.minutes)).toBe(true)

  const png = Buffer.from(book.cover, 'base64')
  expect(png.length).toBeGreaterThan(8)
  expect(png.length).toBeLessThan(300000)
  expect([...png.subarray(0,8)]).toEqual([137,80,78,71,13,10,26,10])
  // The short fixture can finish counting either side of the first sync.
  // Change only its remaining time and exercise an incremental update too.
  await page.evaluate(async () => {
    const db = await new Promise((resolve,reject) => {
      const open = indexedDB.open('inhouse-read')
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    try {
      await new Promise((resolve,reject) => {
        const tx = db.transaction('books','readwrite')
        const cursor = tx.objectStore('books').openCursor()
        cursor.onsuccess = () => {
          if (!cursor.result) return tx.abort()
          cursor.result.update({...cursor.result.value, wordCount:4600, progressFraction:0.5})
        }
        tx.oncomplete = resolve
        tx.onabort = () => reject(tx.error)
      })
    } finally { db.close() }
    Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'})
    try { document.dispatchEvent(new Event('visibilitychange')) }
    finally { delete document.visibilityState }
  })
  await expect.poll(() => page.evaluate(() => window.__books.at(-1)?.minutes)).toBe(10)
  const progress = await page.evaluate(() => window.__books.at(-1))
  expect(progress.keepCover).toBe(true)
  expect(progress.cover).toBe(book.cover)

  await page.locator('#drive-profile-btn').click()
  const toggle = page.getByRole('checkbox', { name: /Mostrar en el widget la portada/ })
  await expect(toggle).toBeVisible()
  await expect(toggle).toBeChecked()
  await toggle.uncheck()
  await expect.poll(() => page.evaluate(() => window.__books.at(-1))).toBe(null)
  expect(await page.evaluate(() => localStorage.getItem('inhouse-read-widget-book'))).toBe('off')
})

