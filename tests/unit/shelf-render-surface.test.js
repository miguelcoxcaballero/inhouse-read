import { expect, it, vi } from 'vitest';
import { createShelfRenderSurface } from '../../src/js/shelf-render-surface.js';

function fixture(preserveDrawingBuffer) {
  const gl = { drawingBufferWidth:960,drawingBufferHeight:1800,getContextAttributes:() => ({ preserveDrawingBuffer }) };
  const renderer = { domElement:{width:960,height:1800},getContext:() => gl };
  const cache = { exactFrame:() => true,capture:vi.fn((slot,frame) => ({...frame,texture:{}})) };
  const descriptor = {width:320,height:500,ratio:3,sourceX:0,sourceY:300};
  return {renderer,cache,descriptor,surface:createShelfRenderSurface(renderer,cache)};
}

it('holds consecutive native frames without copying until a renderer borrower needs one', () => {
  const {cache,descriptor,surface} = fixture(true);
  const first = surface.present(descriptor), last = surface.present(descriptor);
  expect(cache.capture).not.toHaveBeenCalled();
  expect(surface.isLive(first)).toBe(false);
  expect(surface.isLive(last)).toBe(true);
  expect(last).toMatchObject({pixelWidth:960,pixelHeight:1500});
  expect(surface.archive(last)?.texture).toBeDefined();
  expect(cache.capture).toHaveBeenCalledExactlyOnceWith(surface.slot,last);
  expect(surface.archive(last)).toBeNull();
});

it('rejects invalidated direct frames and supports drivers that cannot retain them', () => {
  const {renderer,cache,descriptor,surface} = fixture(true);
  const frame = surface.present(descriptor);
  renderer.domElement.height--;
  expect(surface.archive(frame)).toBeNull();
  expect(cache.capture).not.toHaveBeenCalled();
  const fallback = fixture(false);
  expect(fallback.surface.present(descriptor)?.texture).toBeDefined();
  expect(fallback.cache.capture).toHaveBeenCalledOnce();
});

it('can decline a direct tile without copying and archive a live tile in a separate slot', () => {
  const fallback = fixture(false);
  expect(fallback.surface.present(fallback.descriptor,false)).toBeNull();
  expect(fallback.cache.capture).not.toHaveBeenCalled();

  const {cache,descriptor,surface} = fixture(true);
  const frame = surface.present(descriptor,false), inspectionSlot = {};
  cache.capture.mockReturnValueOnce(null);
  expect(surface.archive(frame,inspectionSlot)).toBeNull();
  expect(surface.isLive(frame)).toBe(true);
  expect(surface.archive(frame,inspectionSlot)?.texture).toBeDefined();
  expect(cache.capture).toHaveBeenLastCalledWith(inspectionSlot,frame);
  expect(surface.isLive(frame)).toBe(false);
});
