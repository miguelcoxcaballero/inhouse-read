import { switchShelfView } from './helpers/shelf-view-gesture.mjs'
import { expect, test } from '@playwright/test';

test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
const point=(id,x,y)=>({id,x,y});
async function pinch(cdp,x,y,start,end) {
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(1,x-start/2,y),point(2,x+start/2,y)]});
  for(let i=1;i<=3;i++) {
    const distance=start+(end-start)*i/3;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(1,x-distance/2,y),point(2,x+distance/2,y)]});
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}

test('finger-only zoom preserves book interaction, promotes textures, pans and resets with a pinch',async ({page})=>{
  test.setTimeout(120_000);
  await page.emulateMedia({reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>localStorage.setItem('inhouse-read-shelf-plants',JSON.stringify([
    {key:'plant:zoom-test',seed:'zoom-test',catalogId:'sansevieria',variant:'sansevieria',potId:'muskot',width:42,height:124,shelf:0,x:.6}
  ])));
  await page.goto('/');
  await page.locator('#file-picker').setInputFiles('tests/e2e/fixtures/tiny.pdf');
  await expect(page.locator('.pdf-page-canvas')).toBeVisible();
  await page.getByRole('button',{name:'Volver a la estantería'}).click();
  await expect(page.locator('.ihr-flyout')).toHaveCount(0);
  await switchShelfView(page, 'isometric');
  const canvas=page.locator('.ihr-bookshelf-scene'),scroller=page.locator('.ihr-bookshelf__scroll');
  await expect(canvas).toHaveAttribute('data-view-progress','1',{timeout:30_000});
  await expect(canvas).toHaveAttribute('data-animating','false');
  await expect(page.getByRole('group',{name:'Zoom de la estantería',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Acercar estantería',exact:true})).toHaveCount(0);
  const initialHeight=await scroller.evaluate(node=>node.scrollHeight),frame=await canvas.boundingBox();
  const cdp=await page.context().newCDPSession(page),x=frame.x+frame.width/2,y=frame.y+190;
  await pinch(cdp,x,y,140,190);
  await expect.poll(async()=>Number(await canvas.getAttribute('data-inspection-zoom'))).toBeGreaterThan(1.2);
  await expect(canvas).toHaveAttribute('data-inspection-moving','false');
  await expect(canvas).toHaveAttribute('data-high-resolution-books','1');
  await expect(canvas).toHaveAttribute('data-high-resolution-plants','1',{timeout:30_000});
  expect(await scroller.evaluate(node=>node.scrollHeight)).toBe(initialHeight);
  const px=frame.x+frame.width*.72,py=frame.y+frame.height*.4;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(1,px,py)]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(1,px+70,py)]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect.poll(async()=>JSON.parse(await canvas.getAttribute('data-inspection-pan'))[0]).toBeGreaterThan(40);
  await expect(canvas).toHaveAttribute('data-inspection-moving','false');
  await page.locator('.ihr-spine').first().tap();
  await expect(page.getByRole('button',{name:/Toca para leer/})).toBeVisible({timeout:30_000});
  await page.getByRole('button',{name:'Cerrar',exact:true}).click();
  await expect(page.locator('.ihr-flyout')).toHaveCount(0);
  await pinch(cdp,x,y,180,60);
  await expect(canvas).toHaveAttribute('data-inspection-zoom','1.0000');
  await expect(canvas).toHaveAttribute('data-full-cabinet-in-frame','true');
  await page.mouse.move(x,y);await page.mouse.wheel(0,-150);
  await expect(canvas).toHaveAttribute('data-inspection-zoom','1.0000');
  await expect(page.locator('.ihr-spine.is-dragging')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a finger flick coasts and a fresh touch stops it without losing the fitted viewport',async ({page},testInfo)=>{
  test.setTimeout(90_000);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(()=>localStorage.setItem('inhouse-read-shelf-plants','[]'));
  await page.goto('/');await switchShelfView(page, 'isometric');
  const canvas=page.locator('.ihr-bookshelf-scene');await expect(canvas).toHaveAttribute('data-view-progress','1',{timeout:30_000});
  const frame=await canvas.boundingBox(),cdp=await page.context().newCDPSession(page),x=frame.x+frame.width/2,y=frame.y+90;
  await pinch(cdp,x,y,100,200);
  await expect.poll(async()=>Number(await canvas.getAttribute('data-inspection-zoom'))).toBeGreaterThan(1.8);
  await expect(canvas).toHaveAttribute('data-inspection-moving','false');
  const px=frame.x+120,py=frame.y+150;
  await canvas.evaluate(node=>{
    window.flickInputTrace=[];
    const threshold=JSON.parse(node.dataset.inspectionPan)[0]+61;
    // Time the first published pose after release on the page clock, even
    // when the next Playwright round trip is blocked behind a GPU readback.
    window.flickPose=new Promise(resolve=>{
      addEventListener('pointerup',event=>{
        const finish=()=>{
          observer.disconnect();
          clearTimeout(timer);
          resolve({pan:JSON.parse(node.dataset.inspectionPan)[0],ms:performance.now()-event.timeStamp});
        };
        const observer=new MutationObserver(()=>{
          if(JSON.parse(node.dataset.inspectionPan)[0]>threshold)finish();
        });
        observer.observe(node,{attributes:true,attributeFilter:['data-inspection-pan']});
        const timer=setTimeout(finish,3000);
      },{once:true,capture:true});
    });
    for (const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','blur']) {
      addEventListener(type,event=>window.flickInputTrace.push({type,stamp:event.timeStamp,
        handled:performance.now(),id:event.pointerId,x:event.clientX,y:event.clientY}),{capture:true});
    }
  });
  const startPan=JSON.parse(await canvas.getAttribute('data-inspection-pan'))[0],stamp=Date.now()/1000;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',timestamp:stamp,touchPoints:[point(1,px,py)]});
  for(let i=1;i<=3;i++) {
    await page.waitForTimeout(16); // input samples from a deliberate short flick
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',timestamp:stamp+i*.016,touchPoints:[point(1,px+20*i,py)]});
  }
  // Hardware timestamps keep the flick's duration independent of GPU/test-driver delays.
  const release=startPan+60;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',timestamp:stamp+.064,touchPoints:[]});
  try {
    const pose=await page.evaluate(()=>window.flickPose);
    console.log('Shelf first coast pose',JSON.stringify(pose));
    expect(pose.pan).toBeGreaterThan(release+1);
    expect(pose.ms).toBeLessThanOrEqual(3000);
  } catch (failure) {
    const trace=await canvas.evaluate(node=>({events:window.flickInputTrace,pan:node.dataset.inspectionPan,
      moving:node.dataset.inspectionMoving,miss:node.dataset.inspectionCacheMissReason}));
    console.error('Shelf flick trace',JSON.stringify(trace));
    await testInfo.attach('flick-input-clock',{body:JSON.stringify(trace),contentType:'application/json'});
    throw failure;
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(1,px,py)]});
  const stopped=JSON.parse(await canvas.getAttribute('data-inspection-pan'))[0];
  await page.waitForTimeout(100);expect(JSON.parse(await canvas.getAttribute('data-inspection-pan'))[0]).toBe(stopped);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(canvas).toHaveAttribute('data-inspection-moving','false');
  // A magnified cabinet owns single-finger panning. Fit it again before
  // using the horizontal view gesture; this also preserves the pan checks.
  await pinch(cdp,x,y,200,70);
  await expect(canvas).toHaveAttribute('data-inspection-zoom','1.0000');
  await switchShelfView(page, 'spine');
  await expect(canvas).toHaveAttribute('data-inspection-zoom','1.0000');
});

test.describe('high density mobile display',()=>{
test.use({deviceScaleFactor:3});

test('a pinch released in one task commits before the next animation frame',async ({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(()=>{
    localStorage.setItem('inhouse-read-shelf-view','isometric');
    localStorage.setItem('inhouse-read-shelf-type','baggebo');
    localStorage.setItem('inhouse-read-shelf-plants','[]');
  });
  await page.goto('./');
  const scene=page.locator('.ihr-bookshelf-scene');
  await expect(scene).toHaveAttribute('data-native-room-presentation','true');
  await expect(scene).toHaveAttribute('data-animating','false');
  const pose=await scene.evaluate(canvas=>{
    const scroller=canvas.closest('.ihr-bookshelf__scroll'),bounds=canvas.getBoundingClientRect();
    const x=bounds.left+bounds.width/2,y=bounds.top+bounds.height/2;
    const event=(type,id,offset)=>scroller.dispatchEvent(new PointerEvent(type,{
      bubbles:true,cancelable:true,pointerType:'touch',pointerId:id,clientX:x+offset,clientY:y
    }));
    // Dispatch the complete gesture without yielding to the browser.
    event('pointerdown',1,-50);event('pointerdown',2,50);
    event('pointermove',1,-100);event('pointermove',2,100);
    event('pointerup',1,-100);event('pointerup',2,100);
    return {zoom:canvas.dataset.inspectionZoom,moving:canvas.dataset.inspectionMoving,
      width:canvas.width,height:canvas.height,minWidth:Math.ceil(bounds.width*devicePixelRatio),
      minHeight:Math.ceil(bounds.height*devicePixelRatio)};
  });
  expect(pose.zoom).toBe('2.0000');
  expect(pose.moving).toBe('false');
  expect(pose.width).toBeGreaterThanOrEqual(pose.minWidth);
  expect(pose.height).toBeGreaterThanOrEqual(pose.minHeight);
});

test('zoom-in draws screen-density pixels during the gesture and after release',async ({page})=>{
  test.setTimeout(60_000);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    localStorage.setItem('inhouse-read-shelf-view','isometric');
    localStorage.setItem('inhouse-read-shelf-type','baggebo');
    localStorage.setItem('inhouse-read-shelf-plants','[]');
    const programs=new WeakMap(), useProgram=WebGL2RenderingContext.prototype.useProgram;
    window.roomReplays=0;
    WebGL2RenderingContext.prototype.useProgram=function(program){
      if(program&&!programs.has(program)) programs.set(program,
        this.getAttachedShaders(program)?.some(shader=>this.getShaderSource(shader)?.includes('vec2 p = point + outputOrigin')));
      if(programs.get(program)) window.roomReplays++;
      return useProgram.call(this,program);
    };
  });
  await page.goto('/');
  const scene=page.locator('.ihr-bookshelf-scene');
  await expect(scene).toHaveAttribute('data-native-room-presentation','true');
  await expect(scene).toHaveAttribute('data-animating','false');
  await expect(scene).toHaveAttribute('data-pixel-ratio','3');

  const samples=await scene.evaluate(async canvas=>{
    const scroller=canvas.closest('.ihr-bookshelf__scroll'), bounds=canvas.getBoundingClientRect();
    const x=bounds.left+bounds.width/2, y=bounds.top+120;
    const event=(type,id,offset)=>scroller.dispatchEvent(new PointerEvent(type,{
      bubbles:true,cancelable:true,pointerType:'touch',pointerId:id,clientX:x+offset,clientY:y
    }));
    const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const density=()=>{
      const room=document.querySelector('.ihr-bookshelf-native-room-canvas');
      const bounds=room.getBoundingClientRect();
      return Math.min(room.width/bounds.width,room.height/bounds.height);
    };
    const fitted=density();
    event('pointerdown',1,-50);event('pointerdown',2,50);
    const beforeCached=window.roomReplays;
    event('pointermove',1,-55);event('pointermove',2,55);
    await frame();
    const first={replay:window.roomReplays-beforeCached,density:density(),cached:canvas.dataset.inspectionCacheActive==='true'};
    // Theme changes invalidate the saved pixels while the contacts remain down.
    const samples=[];
    for(let i=0;i<3;i++){
      const before=window.roomReplays;
      document.documentElement.dataset.theme=i%2?'light':'dark';
      event('pointermove',1,-80-i*10);event('pointermove',2,80+i*10);
      await frame();
      samples.push({ratio:canvas.dataset.movingPaint,moving:canvas.dataset.inspectionMoving,
        replay:window.roomReplays-before,density:density()});
    }
    const exported=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    const painted=exported.some((channel,index)=>index%4===3&&channel>0);
    const restored=density();
    event('pointerup',1,-100);event('pointerup',2,100);
    return {fitted,first,samples,painted,restored};
  });
  expect(samples.fitted).toBeGreaterThanOrEqual(3);
  expect(samples.first).toMatchObject({replay:0,cached:false});
  expect(samples.first.density).toBeGreaterThanOrEqual(3);
  expect(samples.samples.filter(sample=>sample.ratio==='3'&&sample.replay===0).length).toBeGreaterThanOrEqual(2);
  expect(samples.samples.every(sample=>sample.moving==='true'&&sample.density>=3)).toBe(true);
  expect(samples.painted).toBe(true);
  expect(samples.restored).toBeGreaterThanOrEqual(3);
  await expect(scene).toHaveAttribute('data-inspection-moving','false');
  await expect(scene).toHaveAttribute('data-inspection-zoom','2.0000');
  await expect(scene).toHaveAttribute('data-native-room-presentation','true');
  await expect(scene).toHaveAttribute('data-pixel-ratio','3');
  await expect(scene).not.toHaveAttribute('data-moving-paint','3');
});

test('reuses new full-density tiles after panning across a lit shelf',async ({page},testInfo)=>{
  test.setTimeout(120_000);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    localStorage.setItem('inhouse-read-shelf-view','isometric');
    localStorage.setItem('inhouse-read-shelf-plants','[]');
    localStorage.setItem('inhouse-read-shelf-lamps',JSON.stringify([
      {key:'lamp:pan-1',lampId:'tarnaby',shelf:1,x:.86,isOn:true},
      {key:'lamp:pan-2',lampId:'tarnaby',shelf:2,x:.86,isOn:true},
    ]));
  });
  await page.goto('/');
  const scene=page.locator('.ihr-bookshelf-scene');
  await expect(scene).toHaveAttribute('data-native-room-presentation','true',{timeout:45_000});
  await expect(page.locator('.ihr-lamp')).toHaveCount(2);
  const {x,y,width}=await scene.boundingBox();
  const touch=await page.context().newCDPSession(page);
  await pinch(touch,x+width/2,y+90,100,200);
  await expect(scene).toHaveAttribute('data-inspection-zoom','2.0000',{timeout:30_000});
  await expect(scene).toHaveAttribute('data-inspection-moving','false');
  const sample=()=>scene.evaluate(canvas=>{
    const room=document.querySelector('.ihr-bookshelf-native-room-canvas');
    const rect=room?.getBoundingClientRect();
    return {pan:JSON.parse(canvas.dataset.inspectionPan)[0],
      sceneFrames:Number(canvas.dataset.renderCount||0),
      draws:Number(canvas.dataset.snapshotRenderCount||0),
      composed:Number(canvas.dataset.inspectionCompositorFrames||0),
      density:rect?.width&&rect?.height?Math.min(room.width/rect.width,room.height/rect.height):0};
  });
  const fingerprint=()=>scene.evaluate(async()=>{
    const room=document.querySelector('.ihr-bookshelf-native-room-canvas');
    const gl=room.getContext('webgl2');
    const pixels=new Uint8Array(room.width*room.height*4);
    gl.readPixels(0,0,room.width,room.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    const digest=await crypto.subtle.digest('SHA-256',pixels);
    return {width:room.width,height:room.height,digest:Array.from(new Uint8Array(digest)),
      centerAlpha:pixels[((room.height>>1)*room.width+(room.width>>1))*4+3]};
  });
  const original=await fingerprint();
  const before=await sample(), frames=[];
  await scene.evaluate(()=>{
    const gl=document.querySelector('.ihr-bookshelf-native-room-canvas').getContext('webgl2');
    const copy=gl.copyTexSubImage2D.bind(gl);
    window.panCopies=0;
    gl.copyTexSubImage2D=(...args)=>{window.panCopies++;return copy(...args);};
  });
  const finger=(type,offset)=>touch.send('Input.dispatchTouchEvent',{
    type,touchPoints:type==='touchEnd'?[]:[point(1,x+120+offset,y+150)]
  });
  await finger('touchStart',0);
  for(let i=1;i<=18;i++) {
    const offset=18*(i<=9?i:18-i);
    const previous=frames.at(-1)||before;
    await finger('touchMove',offset);
    await expect.poll(async()=>{
      const current=await sample();
      return current.sceneFrames>previous.sceneFrames && Math.abs(current.pan-before.pan-offset)<1;
    },{timeout:12_000}).toBe(true);
    frames.push(await sample());
    if(i===4) {
      const pixels=await scene.evaluate(canvas=>[
        canvas,document.querySelector('.ihr-bookshelf-inspection-snapshot')
      ].map(output=>output.getContext('2d').getImageData(output.width>>1,output.height>>1,1,1).data[3]));
      expect(pixels.every(alpha=>alpha>0)).toBe(true);
    }
  }
  const restored=await fingerprint();
  const copies=await page.evaluate(()=>window.panCopies);
  await finger('touchEnd',0);
  await expect(scene).toHaveAttribute('data-inspection-moving','false');
  await testInfo.attach('full-density-pan-frames',{body:JSON.stringify({before,frames,copies}),contentType:'application/json'});
  const after=frames.at(-1);
  expect(frames.every(frame=>frame.density>=3)).toBe(true);
  expect(after.draws-before.draws).toBeLessThanOrEqual(5);
  expect(after.composed-before.composed).toBeGreaterThanOrEqual(10);
  expect(copies).toBe(0);
  expect(after.draws-before.draws).toBe(4);
  expect(original.centerAlpha).toBeGreaterThan(0);
  expect(restored).toEqual(original);
});

test('keeps screen-density pixels through the animated shelf turn',async ({page})=>{
  test.setTimeout(60_000);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(()=>{
    localStorage.setItem('inhouse-read-shelf-type','baggebo');
    localStorage.setItem('inhouse-read-shelf-view','spine');
    localStorage.setItem('inhouse-read-shelf-plants','[]');
  });
  await page.goto('/');
  const scene=page.locator('.ihr-bookshelf-scene');
  await expect(scene).toHaveAttribute('data-native-room-presentation','true');
  await scene.evaluate(canvas=>{
    window.turnSamples=[];
    new MutationObserver(()=>{
      const room=document.querySelector('.ihr-bookshelf-native-room-canvas');
      const rect=room?.getBoundingClientRect();
      window.turnSamples.push({moving:canvas.dataset.animating==='true',
        density:rect?.width&&rect?.height?Math.min(room.width/rect.width,room.height/rect.height):0});
    }).observe(canvas,{attributes:true,attributeFilter:['data-render-count']});
  });
  await switchShelfView(page,'isometric');
  await expect(scene).toHaveAttribute('data-view-progress','1',{timeout:30_000});
  await expect(scene).toHaveAttribute('data-animating','false');
  const samples=await page.evaluate(()=>window.turnSamples);
  expect(samples.filter(sample=>sample.moving).length).toBeGreaterThan(1);
  expect(samples.every(sample=>sample.density>=3)).toBe(true);
});

test('reuses the full-density framebuffer when turning to the front and back',async ({page})=>{
  test.setTimeout(90_000);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(()=>{
    localStorage.setItem('inhouse-read-shelf-type','baggebo');
    localStorage.setItem('inhouse-read-shelf-view','isometric');
    localStorage.setItem('inhouse-read-shelf-plants','[]');
  });
  await page.goto('/');
  const scene=page.locator('.ihr-bookshelf-scene');
  await expect(scene).toHaveAttribute('data-native-room-presentation','true');
  await expect(scene).toHaveAttribute('data-view-progress','1');
  await expect(scene).toHaveAttribute('data-inspection-snapshot-resolution',/\[/);
  await expect(scene).toHaveAttribute('data-animating','false');
  const room=page.locator('.ihr-bookshelf-native-room-canvas');
  await room.evaluate(canvas=>{
    const sizes=[];
    const gl=canvas.getContext('webgl2'), copy=gl.copyTexSubImage2D.bind(gl);
    const buffer={canvas,sizes,copies:0};
    gl.copyTexSubImage2D=(...args)=>{buffer.copies++;return copy(...args);};
    new MutationObserver(records=>sizes.push(...records.map(record=>record.attributeName)))
      .observe(canvas,{attributes:true,attributeFilter:['width','height']});
    window.turnBuffer=buffer;
  });
  for(const [mode,progress] of [['spine','0'],['isometric','1']]){
    await switchShelfView(page,mode);
    await expect(scene).toHaveAttribute('data-view-progress',progress,{timeout:30_000});
    await expect(scene).toHaveAttribute('data-animating','false');
    const alpha=await scene.evaluate(canvas=>canvas.getContext('2d').getImageData(canvas.width>>1,canvas.height>>1,1,1).data[3]);
    expect(alpha).toBeGreaterThan(0);
    const state=await room.evaluate(canvas=>{
      const bounds=canvas.getBoundingClientRect();
      return {sameCanvas:canvas===window.turnBuffer.canvas,sizes:window.turnBuffer.sizes,copies:window.turnBuffer.copies,
        density:Math.min(canvas.width/bounds.width,canvas.height/bounds.height)};
    });
    expect(state.sameCanvas).toBe(true);
    expect(state.density).toBeGreaterThanOrEqual(3);
    expect(state.sizes,mode).toEqual([]);
    if(mode==='spine')expect(state.copies).toBe(0);
  }
});
});

test.describe('wide touch display with a primary trackpad',()=>{
  test.use({viewport:{width:760,height:560},deviceScaleFactor:2.25,hasTouch:true,isMobile:true});

  test('keeps the display density when the primary pointer is fine',async ({page},info)=>{
    test.setTimeout(90_000);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.addInitScript(()=>{
      const match=window.matchMedia.bind(window);
      window.matchMedia=query=>{
        const result=match(query);
        if (query==='(pointer: coarse)' || query==='(any-pointer: coarse)') {
          Object.defineProperty(result,'matches',{value:query==='(any-pointer: coarse)'});
        }
        return result;
      };
      localStorage.setItem('inhouse-read-shelf-type','baggebo');
      localStorage.setItem('inhouse-read-shelf-view','spine');
      localStorage.setItem('inhouse-read-shelf-plants','[]');
    });
    await page.goto('/');
    const scene=page.locator('.ihr-bookshelf-scene');
    await expect(scene).toHaveAttribute('data-native-room-presentation','true');
    const initial=await scene.evaluate(canvas=>{
      window.mixedPointerFrames=[];
      const sample=()=>{
        const room=document.querySelector('.ihr-bookshelf-native-room-canvas');
        const rect=room?.getBoundingClientRect();
        return {moving:canvas.dataset.animating==='true',
          density:rect?.width&&rect?.height?Math.min(room.width/rect.width,room.height/rect.height):0};
      };
      new MutationObserver(()=>window.mixedPointerFrames.push(sample()))
        .observe(canvas,{attributes:true,attributeFilter:['data-render-count']});
      return sample();
    });
    expect(initial.density).toBeGreaterThanOrEqual(2.25);
    await switchShelfView(page,'isometric');
    await expect(scene).toHaveAttribute('data-view-progress','1',{timeout:30_000});
    await expect(scene).toHaveAttribute('data-animating','false');
    const frames=await page.evaluate(()=>window.mixedPointerFrames);
    await info.attach('mixed-pointer-density',{body:JSON.stringify({initial,frames}),contentType:'application/json'});
    expect(frames.filter(frame=>frame.moving).length).toBeGreaterThan(1);
    expect(frames.every(frame=>frame.density>=2.25)).toBe(true);
  });
});
