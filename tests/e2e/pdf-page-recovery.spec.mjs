import { test, expect } from '@playwright/test'

test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:3,reducedMotion:'reduce'})

test('a failed PDF canvas leaves the original page readable and the next tap retries it',async ({page})=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(()=>localStorage.setItem('inhouse-read-reading-preferences',
    JSON.stringify({theme:'paper',pdfMode:'original',brightness:100})))
  await page.goto(process.env.IHR_TEST_URL || './')
  await page.locator('#file-picker').setInputFiles('tests/e2e/fixtures/reading-journey.pdf')
  const surface=page.locator('.pdf-reader'), location=page.locator('#reader-location')
  const next=page.locator('#reader-next'), canvas=surface.locator('.pdf-page-canvas')
  await expect(canvas).toBeVisible()
  await expect(surface).toHaveAttribute('aria-busy','false')
  for (const number of [1,2]) {
    const turn = async () => {
      if (number===1) return next.click()
      const {x,y,width,height}=await surface.boundingBox()
      await page.touchscreen.tap(x+width*.94,y+height*.5)
    }
    await expect(location).toHaveAttribute('aria-label',new RegExp(`Página ${number} de 4`))
    await canvas.evaluate(initial=>{
      const original=HTMLCanvasElement.prototype.getContext
      window.failedPage={initial,width:initial.width}
      HTMLCanvasElement.prototype.getContext=function(type,...args) {
        if (this!==initial && this.matches('.pdf-page-canvas') && type==='2d') {
          HTMLCanvasElement.prototype.getContext=original
          window.failedPage.destination=this
          throw new Error('Transient canvas failure')
        }
        return original.call(this,type,...args)
      }
    })
    await turn()
    await expect.poll(()=>page.evaluate(()=>Boolean(window.failedPage.destination))).toBe(true)
    await expect(surface).toHaveAttribute('aria-busy','false')
    await expect(location).toHaveAttribute('aria-label',new RegExp(`Página ${number} de 4`))
    expect(await canvas.evaluate(current=>{
      const {initial,width,destination}=window.failedPage
      return current===initial && width>0 && current.width===width && destination.width===0
    })).toBe(true)
    const notice=page.getByRole('status').filter({hasText:'No se pudo pasar de página'})
    await expect(notice).toBeVisible()
    await turn()
    await expect(notice).toHaveCount(0)
    await expect(location).toHaveAttribute('aria-label',new RegExp(`Página ${number+1} de 4`))
    await expect(surface).toHaveAttribute('aria-busy','false')
    await expect(canvas).toBeVisible()
  }
  expect(errors).toEqual([])
})
