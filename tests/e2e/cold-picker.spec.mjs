import { test, expect } from '@playwright/test'
import { adaptiveContentPDF } from './fixtures/pdf-adaptive-content.mjs'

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

test('an adaptive PDF chosen after scene creation takes priority over the first shelf paint',async ({page})=>{
  test.setTimeout(90_000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  // Deliver the real file input event in the first microtask after the
  // room is mounted. A WebDriver round trip can miss this short window.
  await page.addInitScript(bytes=>{
    localStorage.setItem('inhouse-read-reading-preferences',JSON.stringify({pdfMode:'text',theme:'sepia'}))
    const observer=new MutationObserver(()=>{
      const scene=document.querySelector('.ihr-bookshelf-scene')
      if(!scene)return
      observer.disconnect()
      const input=document.querySelector('#file-picker')
      const selection=new DataTransfer()
      selection.items.add(new File([new Uint8Array(bytes)],'illustrated.pdf',{type:'application/pdf'}))
      input.files=selection.files
      window.pickerRoom=scene
      window.pickerRenders=Number(scene.dataset.renderCount||0)
      input.dispatchEvent(new Event('change',{bubbles:true}))
    })
    observer.observe(document,{childList:true,subtree:true})
  },[...adaptiveContentPDF()])
  await page.goto('./')
  await expect(page.locator('.pdf-reflow-page')).toBeVisible()
  await expect(page.locator('.pdf-reflow-image')).toHaveCount(2)
  const counts=await page.evaluate(()=>[window.pickerRenders,Number(window.pickerRoom.dataset.renderCount||0)])
  expect(counts).toEqual([0,0])
  await page.locator('#reader-back').click()
  await expect(page.locator('.ihr-spine')).toHaveCount(1,{timeout:45_000})
  await expect(page.locator('body')).not.toHaveClass(/is-closing-reader/,{timeout:30_000})
  await expect(page.locator('.ihr-bookshelf-scene')).toHaveAttribute('data-render-count',/^[1-9]/)
  expect(errors).toEqual([])
})
