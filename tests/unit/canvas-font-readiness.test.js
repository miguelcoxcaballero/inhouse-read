import {describe,expect,it,vi} from 'vitest';
import {paintWithCanvasFonts,refreshCanvasFontsAfterPaint} from '../../src/js/canvas-font-readiness.js';

describe('font readiness after the first canvas text paint',()=>{
  it('does not subscribe or repaint when the observed post-paint set is loaded',()=>{
    const callback=vi.fn(),read=vi.fn(()=>Promise.resolve());
    refreshCanvasFontsAfterPaint(callback,{status:'loaded',get ready(){return read();}});
    expect(read).not.toHaveBeenCalled();expect(callback).not.toHaveBeenCalled();
  });
  it('waits for the current loading promise and invokes exactly once',async()=>{
    const callback=vi.fn();let finish;const ready=new Promise(resolve=>{finish=resolve;});
    const pending=refreshCanvasFontsAfterPaint(callback,{status:'loading',ready});
    await Promise.resolve();expect(callback).not.toHaveBeenCalled();
    finish();await pending;expect(callback).toHaveBeenCalledOnce();
  });
  it('retains the original promise branch for unknown status',async()=>{
    const callback=vi.fn(),ready=Promise.resolve('loaded');
    await refreshCanvasFontsAfterPaint(callback,{ready});expect(callback).toHaveBeenCalledOnce();
  });
  it('does nothing when the document has no FontFaceSet',()=>{
    const callback=vi.fn();expect(refreshCanvasFontsAfterPaint(callback,null)).toBeUndefined();
    expect(callback).not.toHaveBeenCalled();
  });
  it('uses the replacement readiness promise created by first text measurement',async()=>{
    const callback=vi.fn(),old=Promise.resolve();let finish;
    const next=new Promise(resolve=>{finish=resolve;});
    const fonts={status:'loaded',ready:old};
    // The caller performs real initial text construction before this helper.
    fonts.status='loading';fonts.ready=next;
    const pending=refreshCanvasFontsAfterPaint(callback,fonts);await old;
    expect(callback).not.toHaveBeenCalled();finish();await pending;expect(callback).toHaveBeenCalledOnce();
  });
  it('does not hide a rejection from the original readiness promise',async()=>{
    const failure=new Error('font loading failed'),callback=vi.fn();
    await expect(refreshCanvasFontsAfterPaint(callback,{status:'loading',ready:Promise.reject(failure)})).rejects.toBe(failure);
    expect(callback).not.toHaveBeenCalled();
  });
});

describe('first 3D paint',()=>{
  function fixture(){
    const face={status:'loaded'}, settled=vi.fn();
    const fonts=Object.assign(new Set([face,{status:'unloaded'}]),{status:'loading',ready:Promise.resolve()});
    return {face,settled,fonts};
  }
  it('avoids a second texture pass when only layout was pending',async()=>{
    const {fonts,settled}=fixture(),paint=vi.fn();
    const done=paintWithCanvasFonts(paint,settled,fonts);
    expect(paint).toHaveBeenCalledOnce();
    await done;
    expect(settled).toHaveBeenCalledWith(false);
  });
  it('refreshes for late lettering started by the first measurement',async()=>{
    const {fonts,settled}=fixture(),face=[...fonts][1];
    fonts.status='loaded';
    const done=paintWithCanvasFonts(()=>{
      fonts.status='loading';
      face.status='loading';
      fonts.ready=Promise.resolve().then(()=>{face.status='loaded';});
    },settled,fonts);
    expect(settled).not.toHaveBeenCalled();
    await done;
    expect(settled).toHaveBeenCalledWith(true);
  });
  it('detects a replacement even if counts and statuses match',async()=>{
    const {fonts,settled,face}=fixture();
    await paintWithCanvasFonts(()=>{fonts.delete(face);fonts.add({status:'loaded'});},settled,fonts);
    expect(settled).toHaveBeenCalledWith(true);
  });
  it('retains the original fallback without an iterable font set',async()=>{
    const settled=vi.fn();
    await paintWithCanvasFonts(()=>{},settled,{status:'loading',ready:Promise.resolve()});
    expect(settled).toHaveBeenCalledWith(true);
  });
});
