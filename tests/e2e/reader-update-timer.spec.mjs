import {test,expect} from '@playwright/test'
test.use({viewport:{width:390,height:844},reducedMotion:'reduce'})
test('deployment timer across local reading and network transitions',async({page,context})=>{
 test.setTimeout(120000)
 await page.addInitScript(()=>{
   const original=setInterval,clear=clearInterval,active=new Set()
   window.setInterval=(callback,ms,...args)=>{
     const token=original(callback,ms,...args)
     if(ms===600000)active.add(token)
     return token
   }
   window.clearInterval=token=>{active.delete(token);clear(token)}
   window.activeUpdates=()=>active.size
 })
 await page.goto('/')
 const counts=[]
 const sample=async()=>counts.push(await page.evaluate(()=>window.activeUpdates()))
 await expect(page.locator('.ihr-bookshelf-scene')).toBeAttached({timeout:45000})
 await sample()
 await page.locator('#file-picker').setInputFiles('tests/e2e/fixtures/lectura-es.pdf')
 await expect(page.locator('.pdf-text-layer span').first()).toBeVisible({timeout:45000})
 await sample()
 for(const offline of [true,false]){
   await context.setOffline(offline)
   await expect.poll(()=>page.evaluate(()=>navigator.onLine)).toBe(!offline)
   await sample()
 }
 await page.locator('#reader-back').click()
 await expect(page.locator('#reader-screen')).toBeHidden({timeout:30000})
 await sample()
 console.log('Update intervals',counts)
 expect(counts).toEqual([1,0,0,0,1])
})
