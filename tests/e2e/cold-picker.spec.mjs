import { test, expect } from '@playwright/test'

test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2})

test('a PDF selected during startup gets the first page before the hidden room',async ({page})=>{
  test.setTimeout(120_000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  let release
  const held=new Promise(resolve=>{release=resolve})
  await page.route('**/assets/inhouse_read_shelf_bg-*.wasm',async route=>{
    await held
    await route.continue()
  })
  try {
    await page.goto('./',{waitUntil:'domcontentloaded'})
    await page.locator('#file-picker').setInputFiles('tests/e2e/fixtures/reading-journey.pdf')
    const start=Date.now()
    release()
    await expect(page.locator('.pdf-page-canvas').first()).toBeVisible({timeout:30_000})
    const rooms=await page.locator('.ihr-bookshelf-scene').count()
    console.log('Cold picker',JSON.stringify({firstPageMs:Date.now()-start,rooms}))
    expect(rooms).toBe(0)
    await expect(page.locator('#reader-top-title')).not.toContainText('Abriendo libro')
    await page.locator('#reader-back').click()
    await expect(page.locator('.ihr-spine')).toHaveCount(1,{timeout:45_000})
    await expect(page.locator('.ihr-bookshelf-scene')).toBeVisible({timeout:30_000})
    expect(errors).toEqual([])
  } finally {release()}
})
