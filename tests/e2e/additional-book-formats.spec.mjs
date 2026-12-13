import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { coldOfflinePage, localBookBytes, reopenOfflineBook, waitForOfflineShell } from './helpers/offline-shell.mjs'

async function renderedBook(page, format) {
  return page.evaluate(kind => {
    const contents = document.querySelector('foliate-view')?.renderer?.getContents?.() || []
    if (kind === 'cbz') {
      for (const { doc } of contents) {
        const image = doc?.querySelector('img')
        if (!image?.complete || !image.naturalWidth) continue
        const sample = document.createElement('canvas')
        sample.width = sample.height = 1
        const context = sample.getContext('2d')
        context.drawImage(image, 0, 0, 1, 1, 0, 0, 1, 1)
        const color = Array.from(context.getImageData(0, 0, 1, 1).data)
        return { width:image.naturalWidth, height:image.naturalHeight, color }
      }
      return null
    }
    return contents.map(({doc}) => doc?.body?.textContent || '').join(' ').replace(/\s+/g,' ').trim()
  }, format)
}

for (const format of ['mobi', 'azw3', 'fb2', 'cbz']) {
  test(`${format.toUpperCase()} renders its imported original after an offline restart`, async ({ browser, baseURL }, info) => {
    test.setTimeout(180_000)
    const name = `lectura-es.${format}`
    const fixture = `tests/e2e/fixtures/${name}`
    const bytes = await readFile(fixture)
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    const expected = format === 'cbz'
      ? { width:480, height:720, color:[76,112,152,255] }
      : /La sala de lectura|La llegada|Después de un largo día/
    const context = await browser.newContext({ viewport:{width:390,height:844}, reducedMotion:'reduce' })
    let page = await context.newPage()
    const checkContent = async () => {
      const observed = expect.poll(() => renderedBook(page,format), {timeout:60_000})
      if (format==='cbz') await observed.toEqual(expected)
      else await observed.toMatch(expected)
    }
    try {
      await page.goto(baseURL)
      await waitForOfflineShell(page)
      await page.locator('#file-picker').setInputFiles(fixture)
      await expect(page.locator('#reader-format-badge')).toHaveText(format.toUpperCase(),{timeout:60_000})
      await checkContent()
      await expect.poll(() => localBookBytes(page,name),{timeout:60_000})
        .toMatchObject({bytes:bytes.length,sha256,hasDriveCopy:false})
      const before = await localBookBytes(page,name)
      const cold = await coldOfflinePage(context,page,baseURL)
      page = cold.page
      await reopenOfflineBook(page,before.id,format)
      await expect(page.locator('#reader-format-badge')).toHaveText(format.toUpperCase())
      await checkContent()
      const after = await localBookBytes(page,name)
      expect(after).toEqual(before)
      expect(cold.evidence.errors).toEqual([])
      expect(cold.evidence.responses.some(response => response.serviceWorker && /\/assets\/foliate-reader-/.test(response.url))).toBe(true)
      await info.attach('offline-book-format',{body:JSON.stringify({format,before,after,rendered:await renderedBook(page,format)}),
        contentType:'application/json'})
    } finally { await context.close() }
  })
}
