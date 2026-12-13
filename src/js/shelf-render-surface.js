import { Vector2, Vector4 } from 'three';

// The display buffer is the primary shelf frame. Only a consumer that must
// overwrite it needs a separate GPU texture. An export can use the live
// pixels directly, including the original multisample resolve and tone map.
export function createShelfRenderSurface(renderer, cache) {
  const canvas = renderer.domElement;
  const gl = renderer.getContext?.();
  const retained = gl?.getContextAttributes?.()?.preserveDrawingBuffer === true;
  const slot = {};
  const size = new Vector2(), scissor = new Vector4();
  const plan = new Float64Array(8);
  const canDrawRegion = renderer.isWebGLRenderer === true && typeof cache.exactFrame === 'function' &&
    typeof renderer.getScissor === 'function';
  let live = null;

  function isLive(frame) {
    return live !== null && live.frame === frame && !renderer.getRenderTarget?.() && !gl.isContextLost?.() &&
      canvas.width === live.width && canvas.height === live.height &&
      gl.drawingBufferWidth === live.width && gl.drawingBufferHeight === live.height;
  }

  function present(descriptor, copy = true) {
    live = null;
    const pixelWidth = Math.floor(descriptor.width * descriptor.ratio);
    const pixelHeight = Math.floor(descriptor.height * descriptor.ratio);
    const { sourceX, sourceY } = descriptor;
    if (!retained || !cache.exactFrame(descriptor) || sourceX < 0 || sourceY < 0 ||
      sourceX + pixelWidth > canvas.width || sourceY + pixelHeight > canvas.height) {
      return copy ? cache.capture(slot,descriptor) : null;
    }
    const frame = { ...descriptor,pixelWidth,pixelHeight };
    live = { frame,width:canvas.width,height:canvas.height };
    if (isLive(frame)) return frame;
    live = null;
    return copy ? cache.capture(slot,descriptor) : null;
  }

  function archive(frame, targetSlot = slot) {
    if (!isLive(frame)) return null;
    const copy = cache.capture(targetSlot,frame);
    if (copy) live = null;
    return copy;
  }

  function draw(scene,camera) {
    live = null;
    renderer.render(scene,camera);
  }

  function drawRegion(scene,camera,view,width,height,minRatio,moving) {
    if (!canDrawRegion || renderer.getRenderTarget?.()) return null;
    renderer.getSize(size);
    const bufferWidth = size.x, bufferHeight = size.y, ratio = renderer.getPixelRatio();
    if (!moving && bufferWidth === width && bufferHeight === height) return null;
    if (Math.floor(width*ratio) < Math.ceil(width*minRatio) || Math.floor(height*ratio) < Math.ceil(height*minRatio)) return null;
    if (!view.movingPaint(ratio,bufferWidth,bufferHeight,canvas.width,canvas.height,plan)) return null;
    const [drawn,x,y,w,h,sourceX,sourceY] = plan;
    let descriptor = {x:0,y:0,width,height,ratio:drawn,sourceX,sourceY};
    if (!cache.exactFrame(descriptor)) {
      descriptor = {...descriptor,physical:true,pixelWidth:Math.floor(width*drawn),pixelHeight:Math.floor(height*drawn)};
      if (!cache.exactFrame(descriptor)) return null;
    }

    const scissorTest = renderer.getScissorTest();
    renderer.getScissor(scissor);
    let frame;
    try {
      renderer.setViewport(x,y,w,h);
      renderer.setScissor(x,y,w,h);
      renderer.setScissorTest(true);
      draw(scene,camera);
      frame = present(descriptor);
    } finally {
      renderer.setScissor(scissor);
      renderer.setScissorTest(scissorTest);
      renderer.setViewport(0,0,bufferWidth,bufferHeight);
    }
    if (!frame) return null;
    const region = {x:sourceX,y:canvas.height-sourceY-frame.pixelHeight,width:canvas.width,height:canvas.height};
    const scaleX = width/frame.pixelWidth, scaleY = height/frame.pixelHeight;
    return {frame,region,margin:0,crop:{left:-region.x*scaleX,top:-region.y*scaleY,
      width:region.width*scaleX,height:region.height*scaleY}};
  }

  return { slot,canDrawRegion,draw,drawRegion,present,isLive,archive,reset:() => { live = null; } };
}
