import {test,expect} from '@playwright/test';
import {createServer} from 'vite';
import {createServer as createHttpServer} from 'node:http';
// Real Chromium: the Rust shelf module draws the whole IKEA BAGGEBO (posts, pans, tabs, screws, expanded-metal
// sheets, brace) with the browser's own Math; the model is compared byte for byte with the frozen JavaScript
// original built from three.js, and both are timed (cold first build, then repeated builds, alternating).
const html=`<!doctype html><script type="module">
import {loadRustShelf} from '/inhouse-read/src/js/rust-shelf.js';
import * as THREE from 'three';
import {createBaggebo,createBaggeboCabinet} from '/inhouse-read/src/js/baggebo-model.js';
import {createBaggebo as reference} from '/inhouse-read/tests/unit/helpers/reference-baggebo-model.js';
const shelf=await loadRustShelf();if(!shelf?.baggebo_template)throw Error('Actual shelf module with the BAGGEBO required');
const bytes=a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength);
const same=(a,b)=>a.length===b.length&&a.every((value,i)=>value===b[i]);
window.checkBaggebo=()=>{
 // Cold: the first build of each implementation (the template is built once and then cloned).
 let start=performance.now();const first=createBaggebo();const coldRust=performance.now()-start;
 start=performance.now();const second=reference();const coldJs=performance.now()-start;
 let comparedBytes=0;
 try{
  if(JSON.stringify(first.userData.parts)!==JSON.stringify(second.userData.parts))throw Error('Parts differ');
  if(first.children.length!==second.children.length)throw Error('Batches differ');
  for(let i=0;i<second.children.length;i++){
   const a=first.children[i].geometry,b=second.children[i].geometry;
   if(Object.keys(a.attributes).join()!==Object.keys(b.attributes).join())throw Error('Attribute order differs');
   for(const name of Object.keys(b.attributes)){
    const x=a.attributes[name],y=b.attributes[name];
    if(x.array.constructor!==y.array.constructor||x.normalized!==y.normalized||!same(bytes(x.array),bytes(y.array)))throw Error('Attribute bytes differ: '+name);comparedBytes+=y.array.byteLength;
   }
   if(a.index.array.constructor!==b.index.array.constructor||!same(bytes(a.index.array),bytes(b.index.array)))throw Error('Index differs');
   if(JSON.stringify(a.boundingBox)!==JSON.stringify(b.boundingBox)||JSON.stringify(a.boundingSphere)!==JSON.stringify(b.boundingSphere))throw Error('Bounds differ');
  }
 }finally{first.userData.dispose();second.userData.dispose();}
 const run=kind=>{const model=(kind==='rust'?createBaggebo:reference)();model.userData.dispose();};
 for(let i=0;i<3;i++){run('rust');run('js');}
 const timings={js:[],rust:[]};
 for(let round=0;round<9;round++)for(const kind of round%2?['rust','js']:['js','rust']){const t=performance.now();for(let i=0;i<5;i++)run(kind);timings[kind].push((performance.now()-t)/5);}
 const median=a=>[...a].sort((x,y)=>x-y)[4];
 return{comparedBytes,coldRust,coldJs,js:median(timings.js),rust:median(timings.rust),handles:shelf.shelf_live_handles()};
};
window.checkCabinetUploads=()=>{
 const width=720,height=440,positions=[-600,0,600];
 function draw(shared){
  const renderer=new THREE.WebGLRenderer({preserveDrawingBuffer:true});
  renderer.setSize(width,height);
  const gl=renderer.getContext(),bufferData=gl.bufferData.bind(gl);
  let uploaded=0;
  gl.bufferData=(target,source,...other)=>{
   if(target===gl.ARRAY_BUFFER||target===gl.ELEMENT_ARRAY_BUFFER)uploaded+=source.byteLength||0;
   return bufferData(target,source,...other);
  };
  const scene=new THREE.Scene();scene.background=new THREE.Color('#bec6d0');
  const start=performance.now();
  const cabinet=shared?createBaggeboCabinet(600,positions):new THREE.Group();
  if(!shared)for(const x of positions){const unit=createBaggebo();unit.position.x=x;cabinet.add(unit);}
  const buildMs=performance.now()-start;
  const release=()=>shared?cabinet.userData.disposeGeometry():cabinet.children.forEach(unit=>unit.userData.dispose());
  const camera=new THREE.OrthographicCamera(-1200,1200,730,-730,1,10000);
  camera.position.set(660,200,2300);camera.lookAt(0,-550,-125);
  const key=new THREE.DirectionalLight('#fff8e4',2);key.position.set(2,3,7);
  scene.add(cabinet,key,new THREE.AmbientLight('#e4f0ff',1.2));
  try{
   renderer.render(scene,camera);
   const pixels=new Uint8Array(width*height*4);
   gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   let visiblePixels=0;
   for(let at=0;at<pixels.length;at+=4){
    if(pixels[at]!==pixels[0]||pixels[at+1]!==pixels[1]||pixels[at+2]!==pixels[2])visiblePixels++;
   }
   const geometries=renderer.info.memory.geometries;
   release();
   return {pixels,uploaded,geometries,remaining:renderer.info.memory.geometries,visiblePixels,buildMs};
  }finally{renderer.dispose();renderer.forceContextLoss();}
 }
 const before=draw(false),candidate=draw(true);
 const equal=same(before.pixels,candidate.pixels);
 delete before.pixels;delete candidate.pixels;
 return {equal,before,candidate};
};
</script>`;
let vite,http,url;
test.beforeAll(async()=>{
 vite=await createServer({configFile:false,root:process.cwd(),base:'/inhouse-read/',optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,watch:null},plugins:[{name:'baggebo-fixture',configureServer(server){server.middlewares.use(async(req,res,next)=>{
  if(req.url?.split('?')[0]!=='/inhouse-read/__baggebo')return next();
  try{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/inhouse-read/__baggebo',html));}catch(e){next(e);}
 });}}]});
 http=createHttpServer(vite.middlewares);await new Promise(r=>http.listen(0,'127.0.0.1',r));url='http://127.0.0.1:'+http.address().port+'/inhouse-read/__baggebo';
});
test.afterAll(async()=>{http?.closeAllConnections();if(http)await new Promise(r=>http.close(r));await vite?.close();});
test('the BAGGEBO built by the Rust shelf module is byte-identical to the three.js original',async({page},testInfo)=>{
 test.setTimeout(120_000);const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 await page.goto(url);await page.waitForFunction(()=>typeof window.checkBaggebo==='function');
 const result=await page.evaluate(()=>window.checkBaggebo());
 expect(result.comparedBytes).toBeGreaterThan(1_000_000);
 console.log(JSON.stringify(result));await testInfo.attach('baggebo',{body:JSON.stringify(result,null,2),contentType:'application/json'});
});

test('one cabinet uploads each indexed geometry once with the same rendered pixels',async({page},testInfo)=>{
 test.setTimeout(120_000);
 await page.goto(url);await page.waitForFunction(()=>typeof window.checkCabinetUploads==='function');
 const result=await page.evaluate(()=>window.checkCabinetUploads());
 await testInfo.attach('cabinet-geometry-upload',{body:JSON.stringify(result),contentType:'application/json'});
 expect(result.equal).toBe(true);
 expect(result.before.visiblePixels).toBeGreaterThan(10_000);
 expect(result.before.uploaded).toBeGreaterThan(1_000_000);
 expect(result.candidate.uploaded*3).toBe(result.before.uploaded);
 expect(result.candidate.geometries*3).toBe(result.before.geometries);
 expect(result.before.remaining).toBe(0);
 expect(result.candidate.remaining).toBe(0);
});
