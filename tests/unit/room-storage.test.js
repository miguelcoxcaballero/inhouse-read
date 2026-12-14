import {afterEach,expect,it,vi} from 'vitest';
import {observeRoomStorage} from '../../scripts/perf/room-storage.mjs';

function instrument(){
  class GL {
    TEXTURE0=33984;
    bindVertexArray(){} deleteVertexArray(){} bindBuffer(){} deleteBuffer(){} bufferData(){}
    activeTexture(){} bindTexture(){} deleteTexture(){} texStorage2D(){}
  }
  vi.stubGlobal('WebGL2RenderingContext',GL);
  vi.stubGlobal('roomStorage',undefined);
  observeRoomStorage();
  return new GL();
}
afterEach(()=>vi.unstubAllGlobals());

it('tracks index storage per vertex array, including reallocations and partial uploads',()=>{
  const gl=instrument(),vao={},buffer={};
  gl.bindVertexArray(vao); gl.bindBuffer(34963,buffer); gl.bufferData(34963,40);
  gl.bindVertexArray(null); gl.bindBuffer(34963,{}); gl.bufferData(34963,new Uint16Array(8),0,2);
  gl.bindVertexArray(vao); gl.bufferData(34963,new Float32Array(10),0,2,4);
  expect(globalThis.roomStorage()).toMatchObject({buffers:2,liveBufferBytes:28,totals:{bufferData:68}});
  gl.deleteBuffer(buffer);gl.deleteBuffer(buffer);
  expect(globalThis.roomStorage()).toMatchObject({buffers:1,liveBufferBytes:12});
});

it('counts mip chains, cube faces and deletions independently across texture units',()=>{
  const gl=instrument(),texture={};
  gl.bindTexture(3553,texture);
  gl.activeTexture(33985);gl.bindTexture(3553,{});gl.texStorage2D(3553,1,33321,2,3);
  gl.activeTexture(33984);gl.texStorage2D(3553,2.5,35907,5,2);
  gl.bindTexture(34067,{});gl.texStorage2D(34067,1,34842,2,2);
  gl.deleteTexture(texture);
  expect(globalThis.roomStorage()).toMatchObject({textures:2,liveTextureBytes:198,
    totals:{textureStorage:246,unknownFormats:0},textureCalls:{'5/2/35907/2/3553':1}});
});
