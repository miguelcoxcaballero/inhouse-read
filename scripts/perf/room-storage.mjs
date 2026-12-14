// Runs in the page before WebGL starts. Counts requested buffer and immutable
// texture storage until explicit deletion. Excludes GC, driver overhead,
// staging, default framebuffers, context loss and renderbuffers.
export function observeRoomStorage() {
  const proto = globalThis.WebGL2RenderingContext?.prototype;
  if (!proto) return;
  const contexts = new WeakMap(), calls = new Map();
  const totals = {bufferData:0,textureStorage:0,unknownFormats:0};
  function tracker() {
    const sizes = new WeakMap();
    return {
      count:0, bytes:0,
      remove(resource) {
        if (!sizes.has(resource)) return;
        this.bytes -= sizes.get(resource);
        this.count--;
        sizes.delete(resource);
      },
      record(resource, bytes) {
        this.remove(resource);
        sizes.set(resource, bytes);
        this.count++;
        this.bytes += bytes;
      }
    };
  }
  const buffers = tracker(), textures = tracker();
  function hook(name, after) {
    const original = proto[name];
    proto[name] = function(...args) {
      const result = original.apply(this,args);
      let state = contexts.get(this);
      if (!state) {
        state = {buffers:new Map(),textures:new Map(),unit:this.TEXTURE0,vao:null,elements:new WeakMap()};
        contexts.set(this,state);
      }
      after(state,...args);
      return result;
    };
  }
  hook('bindVertexArray',(state,vao)=>state.vao=vao);
  hook('deleteVertexArray',(state,vao)=>{ if (state.vao===vao) state.vao=null; });
  hook('bindBuffer',(state,target,buffer)=>{
    if (target===34963 && state.vao) state.elements.set(state.vao,buffer);
    else state.buffers.set(target,buffer);
  });
  hook('deleteBuffer',(_,buffer)=>buffers.remove(buffer));
  hook('bufferData',(state,target,input,usage,offset=0,length=0)=>{
    const buffer=target===34963 && state.vao ? state.elements.get(state.vao) : state.buffers.get(target);
    if (!buffer) return;
    const stride=input?.BYTES_PER_ELEMENT || 1;
    const bytes=typeof input==='number' ? input : length ? length*stride : (input?.byteLength||0)-offset*stride;
    buffers.record(buffer,bytes);
    totals.bufferData+=bytes;
  });
  hook('activeTexture',(state,unit)=>state.unit=unit);
  hook('bindTexture',(state,target,texture)=>state.textures.set(state.unit+':'+target,texture));
  hook('deleteTexture',(_,texture)=>textures.remove(texture));
  hook('texStorage2D',(state,target,levels,format,width,height)=>{
    const texture=state.textures.get(state.unit+':'+target);
    if (!texture) return;
    levels=Math.trunc(levels);
    const key=[width,height,format,levels,target].join('/');
    calls.set(key,(calls.get(key)||0)+1);
    // R8, RG8, RGB8, RGBA8, SRGB8_ALPHA8, RG16F, RGBA16F and RGBA32F.
    const stride=({33321:1,33323:2,32849:3,32856:4,35907:4,33327:4,34842:8,34836:16})[format];
    if (!stride) {totals.unknownFormats++;return;}
    let pixels=0;
    for(let i=0;i<levels;i++) {
      pixels+=width*height;
      width=Math.max(width>>1,1);height=Math.max(height>>1,1);
    }
    const bytes=pixels*stride*(target===34067?6:1);
    textures.record(texture,bytes);
    totals.textureStorage+=bytes;
  });
  globalThis.roomStorage=()=>({totals,textureCalls:Object.fromEntries(calls),
    liveBufferBytes:buffers.bytes,liveTextureBytes:textures.bytes,
    buffers:buffers.count,textures:textures.count});
}
