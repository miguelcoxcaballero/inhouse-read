// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NativePcmPlayer, encodePcm } from './helpers/live-native-player.js'
import { audioContext, nativeAudio, pauseNativeAudio, resetAudio, stopNativeAudio, unlockAudio } from './helpers/live-audio.js'
import { NeuralEngine } from '../../src/js/readers/neural-voice/engine.js'
import { NeuralVoiceEngine } from '../../src/js/readers/neural-voice/index.js'
import { fakeClients, feedJob, flush, recordEvents } from './neural-fakes.js'

let current
function setup() {
  const env = new EventTarget(), bridge = { getProtocol:()=>1, begin:vi.fn(), enqueue:vi.fn(), reset:vi.fn(), truncateAfter:vi.fn(), pause:vi.fn(), stop:vi.fn(), getState:()=>JSON.stringify(current.clock) }
  Object.assign(env, { InhousePcm:bridge, btoa, Worker(){}, WebAssembly:{}, caches:{} })
  const start=vi.fn(), end=vi.fn(), error=vi.fn(), player=new NativePcmPlayer({env,onStart:start,onEnd:end,onError:error})
  current = {env,bridge,player,start,end,error,clock:{}}
  unlockAudio(env)
  return current
}
const pcm = new Float32Array(22050).fill(.1)
function event(type, unit, extra={}) {
  current.env.dispatchEvent(new CustomEvent('inhouse-pcm',{detail:{session:nativeAudio()?.session,epoch:current.player.epoch,type,unit,...extra}}))
}
afterEach(() => { current?.player.dispose(); current=null; resetAudio(); vi.useRealTimers() })

describe('natural Android Float32 PCM sink', () => {
  it('rejects invalid samples beyond a page mark before queuing partial audio',()=>{
    const t=setup(),input=new Float32Array(8000);input[7000]=NaN
    expect(()=>t.player.schedule(1,input,8000,{last:true,marks:[{sample:3000,offset:12}]})).toThrow('invalid PCM')
    expect(t.bridge.enqueue).not.toHaveBeenCalled();expect(t.player.units.size).toBe(0);expect(t.player.nextTime).toBe(0)
  })
  it('page marks use contiguous exact PCM and native receipts with zero JS timer dependence',()=>{
    vi.useFakeTimers();const t=setup(),mark=vi.fn();t.player.onMark=mark
    const input=Float32Array.from({length:8000},(_,i)=>Math.sin(i/31)*.3)
    t.player.schedule(1,input,8000,{last:true,marks:[{sample:3000,offset:17}]})
    const packets=t.bridge.enqueue.mock.calls
    expect(packets).toHaveLength(2)
    expect(Buffer.concat(packets.map(p=>Buffer.from(p[3],'base64')))).toEqual(Buffer.from(input.buffer))
    vi.advanceTimersByTime(300000);expect(mark).not.toHaveBeenCalled()
    event('start',packets[0][2]);event('done',packets[0][2])
    expect(t.end).not.toHaveBeenCalled();expect(t.start).toHaveBeenCalledExactlyOnceWith(1)
    event('start',packets[1][2]);expect(mark).toHaveBeenCalledExactlyOnceWith(1,17)
    event('done',packets[1][2]);expect(t.end).toHaveBeenCalledExactlyOnceWith(1)
  })
  it('keeps the first page offset at each sample and preserves the exact waveform', () => {
    const t = setup(), seen = []
    t.player.onMark = (id, offset) => seen.push([id, offset])
    const input = Float32Array.from({length: 8000}, (_, i) => i / 8000)
    t.player.schedule(1, input, 8000, {last:true, marks:[
      {sample:7999, offset:90}, {sample:4000, offset:45}, {sample:0, offset:0},
      {sample:4000, offset:46}, {sample:-1, offset:2}, {sample:8000, offset:91},
      {sample:0, offset:1}, {sample:22.5, offset:4}
    ]})
    const packets = t.bridge.enqueue.mock.calls
    const bytes = packets.map(args => Buffer.from(args[3], 'base64'))
    expect(bytes.map(part => part.length)).toEqual([16000, 15996, 4])
    expect(Buffer.concat(bytes)).toEqual(Buffer.from(input.buffer))
    for (const packet of packets) {
      event('start', packet[2])
      event('done', packet[2])
    }
    expect(seen).toEqual([[1,0], [1,45], [1,90]])
    expect(t.end).toHaveBeenCalledExactlyOnceWith(1)
  })
  it('serializes only the validated slice on modern and legacy WebViews', () => {
    const t = setup()
    const samples = new Float32Array([NaN, -0, 0.125, -0.5, 0.25, Infinity])
    const view = samples.subarray(1, 5)
    const expected = Buffer.from(view.buffer, view.byteOffset, view.byteLength).toString('base64')
    const fallback = vi.spyOn(t.player, '_encoder')
    const original = Object.getOwnPropertyDescriptor(Uint8Array.prototype, 'toBase64')
    const native = vi.fn(function () { return Buffer.from(this).toString('base64') })
    try {
      Object.defineProperty(Uint8Array.prototype, 'toBase64', {configurable:true, value:native})
      t.player.schedule(1, view, 22050, {last:true})
      expect(native).toHaveBeenCalledTimes(1)
      expect(fallback).not.toHaveBeenCalled()
      delete Uint8Array.prototype.toBase64
      t.player.schedule(2, view, 22050, {last:true})
      expect(fallback).toHaveBeenCalledTimes(1)
      expect(t.bridge.enqueue.mock.calls.map(args => args[3])).toEqual([expected, expected])
    } finally {
      if (original) Object.defineProperty(Uint8Array.prototype, 'toBase64', original)
      else delete Uint8Array.prototype.toBase64
    }
  })
  it('transports the exact Float32 samples as little endian without downsampling or quantisation', () => {
    const input = new Float32Array([0, -.2, .125, 1, -.9999])
    const bytes = Buffer.from(encodePcm(input),'base64')
    expect([...input].map((_,i)=>bytes.readFloatLE(i*4))).toEqual([...input])
    expect([...input]).toEqual([0,Math.fround(-.2),.125,1,Math.fround(-.9999)])
    expect(()=>encodePcm(new Float32Array([NaN]))).toThrow('invalid PCM')
  })
  it('unlocks a native foreground session synchronously without creating Web Audio', () => {
    const t=setup()
    expect(t.bridge.begin).toHaveBeenCalledOnce()
    expect(audioContext()).toMatchObject({native:true,state:'running'})
    unlockAudio(t.env); expect(t.bridge.begin).toHaveBeenCalledOnce()
  })
  it('supports a native-only AudioTrack sink with the same neural model prerequisites', () => {
    const t=setup()
    expect(NeuralEngine.isSupported(t.env)).toBe(true)
    expect(NeuralVoiceEngine.isSupported(t.env)).toBe(true)
    expect(NeuralEngine.isSupported({...t.env, InhousePcm:{getProtocol:()=>0}})).toBe(false)
  })
  it('waits for authentic native start/done; elapsed JavaScript time cannot advance a fragment', () => {
    vi.useFakeTimers(); const t=setup()
    t.player.schedule(1,pcm,22050,{last:true})
    vi.advanceTimersByTime(300_000)
    expect(t.start).not.toHaveBeenCalled(); expect(t.end).not.toHaveBeenCalled()
    event('done',1); expect(t.end).not.toHaveBeenCalled()
    event('start',1); event('start',1); event('done',1); event('done',1)
    expect(t.start).toHaveBeenCalledExactlyOnceWith(1); expect(t.end).toHaveBeenCalledExactlyOnceWith(1)
  })
  it('registers a fragment before a synchronous enqueue callback', () => {
    const t=setup(); t.bridge.enqueue.mockImplementation((_session,_epoch,n)=>event('start',n))
    t.player.schedule(7,pcm,22050,{last:true})
    expect(t.start).toHaveBeenCalledExactlyOnceWith(7); expect(t.player.playing()).toBe(7)
  })
  it.each([false, true])('cancels the old page mark and remaining PCM inside onStart (replace=%s)', replace => {
    const t = setup(), mark = vi.fn()
    t.player.onMark = mark
    t.bridge.enqueue.mockImplementation((_session, epoch, wire) => event('start', wire, { epoch }))
    t.start.mockImplementationOnce(() => {
      t.player.stopAll({ keepSession: true })
      if (replace) t.player.schedule(7, pcm.subarray(0, 800), 8000, {
        last: true, marks: [{ sample: 0, offset: 93 }]
      })
    })
    t.player.schedule(7, pcm, 22050, {
      last: true, marks: [{ sample: 0, offset: 12 }, { sample: 8000, offset: 28 }]
    })
    const packets = t.bridge.enqueue.mock.calls
    expect(packets).toHaveLength(replace ? 2 : 1)
    expect(mark.mock.calls).toEqual(replace ? [[7, 93]] : [])
    expect(t.player.units.size).toBe(replace ? 1 : 0)
    expect(t.player.wires.size).toBe(replace ? 1 : 0)
    expect(t.player.nextTime).toBeCloseTo(replace ? 0.1 : 0)
    event('done', packets[0][2], { epoch: packets[0][1] })
    expect(t.end).not.toHaveBeenCalled()
    if (replace) {
      event('done', packets[1][2], { epoch: packets[1][1] })
      expect(t.end).toHaveBeenCalledExactlyOnceWith(7)
    }
  })
  it('uses the native rendered-frame clock and queues fragments without a gap', () => {
    const t=setup(); t.player.schedule(1,pcm,22050,{last:true})
    t.clock={session:nativeAudio().session,epoch:t.player.epoch,playedSeconds:.25}
    expect(t.player.schedule(2,pcm,22050,{last:true})).toBe(1)
    expect(t.player.buffered()).toBe(1.75); expect(t.player.drained()).toBe(false)
    t.clock.playedSeconds=2; expect(t.player.drained()).toBe(true)
  })
  it('rejects a stale head clock and callbacks after a restart in the same foreground session', () => {
    const t=setup(); t.player.schedule(1,pcm,22050,{last:true}); const oldEpoch=t.player.epoch
    t.clock={session:nativeAudio().session,epoch:oldEpoch,playedSeconds:19}
    t.player.stopAll({keepSession:true})
    expect(t.player.schedule(2,pcm,22050,{last:true})).toBe(0)
    event('start',2,{epoch:oldEpoch}); event('error',-1,{epoch:oldEpoch})
    expect(t.start).not.toHaveBeenCalled(); expect(t.error).not.toHaveBeenCalled()
    expect(t.bridge.stop).not.toHaveBeenCalled()
  })
  it('Pause retains a cancellable paused session, and Stop removes that notification/session', () => {
    const t=setup(), session=nativeAudio().session
    t.player.schedule(1,pcm,22050,{last:true}); t.player.stopAll({pause:true})
    expect(t.bridge.pause).toHaveBeenCalledWith(session)
    expect(nativeAudio()).toMatchObject({session,paused:true}); expect(audioContext()).toBeNull()
    t.player.stopAll()
    expect(t.bridge.stop).toHaveBeenCalledWith(session); expect(nativeAudio()).toBeNull()
    event('start',1,{session}); expect(t.start).not.toHaveBeenCalled()
  })
  it('resuming creates a fresh session and rejects PCM events from the paused one', () => {
    const t=setup(), previous=nativeAudio().session
    t.player.schedule(1,pcm,22050,{last:true}); t.player.stopAll({pause:true})
    unlockAudio(t.env); expect(nativeAudio().session).not.toBe(previous)
    t.player.schedule(2,pcm,22050,{last:true})
    event('start',2,{session:previous}); expect(t.start).not.toHaveBeenCalled()
    event('start',2); expect(t.start).toHaveBeenCalledWith(2)
  })
  it('forgets cancelled PCM time after the last retained receipt, even with page marks', () => {
    const t = setup()
    t.player.schedule(1, pcm, 22050, {last:true, marks:[{sample:11025, offset:17}]})
    t.player.schedule(2, pcm, 22050, {last:true})
    const [first, final, removed] = t.bridge.enqueue.mock.calls.map(args => args[2])
    t.clock = {session:nativeAudio().session, epoch:t.player.epoch, playedSeconds:1}
    for (const wire of [first, final]) {
      event('start', wire)
      event('done', wire)
    }
    expect(t.end).toHaveBeenCalledExactlyOnceWith(1)
    expect(t.player.buffered()).toBe(1)
    t.player.truncateAfter(1)
    expect(t.bridge.truncateAfter).toHaveBeenCalledWith(t.clock.session, t.clock.epoch, final)
    expect(t.player.buffered()).toBe(0)
    expect(t.player.drained()).toBe(true)
    expect(t.player.schedule(3, pcm, 22050, {last:true})).toBe(1)
    event('start', removed)
    event('done', removed)
    expect(t.player.buffered()).toBe(1)
    expect(t.end).toHaveBeenCalledTimes(1)
    expect(t.start).toHaveBeenCalledTimes(1)
  })
  it('truncates queued lookahead without cancelling the audible unit', () => {
    const t=setup(); t.player.schedule(1,pcm,22050,{last:true}); t.player.schedule(2,pcm,22050,{last:true})
    event('start',1); t.player.truncateAfter(1)
    expect(t.player.playing()).toBe(1); expect(t.bridge.truncateAfter).toHaveBeenCalledWith(nativeAudio().session,t.player.epoch,1)
    event('start',2); expect(t.start).toHaveBeenCalledTimes(1)
    expect(t.player.schedule(3,pcm,22050,{last:true})).toBe(1)
  })
  it('does not accept invalid sample rates or non-finite PCM', () => {
    const t=setup()
    expect(()=>t.player.schedule(1,pcm,7999)).toThrow()
    expect(()=>t.player.schedule(1,new Float32Array([Infinity]),22050)).toThrow()
    expect(t.bridge.enqueue).not.toHaveBeenCalled()
  })
  it('disposes the native event listener and stops even a paused session', () => {
    const t=setup(); pauseNativeAudio(); t.player.dispose()
    expect(t.bridge.stop).toHaveBeenCalledOnce(); stopNativeAudio()
    event('error',-1); expect(t.error).not.toHaveBeenCalled()
  })
  it('opening/selecting/downloading a voice cannot start a native foreground service',()=>{
    const t=setup(); stopNativeAudio(); t.bridge.begin.mockClear()
    const engine=new NeuralEngine({env:t.env,store:{list:async()=>new Set()}})
    engine.unlock({playback:false})
    expect(t.bridge.begin).not.toHaveBeenCalled();expect(nativeAudio()).toBeNull()
    engine.unlock();expect(t.bridge.begin).toHaveBeenCalledOnce();engine.stop()
  })
  it('the engine cancels loading and ignores late worker PCM after Stop', async () => {
    const t=setup(), clients=fakeClients()
    const engine=new NeuralEngine({env:t.env,store:{list:async()=>new Set()},createClient:clients.createClient})
    engine._installed.add('piper:es_MX-claude-high')
    engine.speak({text:'Primero.',voiceId:'piper:es_MX-claude-high',id:'old'}); await flush()
    const job=clients.last().jobs[0]; engine.stop(); feedJob(job,1); await flush()
    expect(t.bridge.enqueue).not.toHaveBeenCalled(); expect(t.bridge.stop).toHaveBeenCalled()
  })
  it('bounds native delivery of cached fragments and resumes from the rendered clock without changing PCM', async()=>{
    vi.useFakeTimers();const t=setup(),clients=fakeClients(),events=recordEvents(t.env)
    const engine=new NeuralEngine({env:t.env,store:{list:async()=>new Set()},createClient:clients.createClient})
    const voiceId='piper:es_MX-claude-high',texts=Array.from({length:7},(_,i)=>`Texto ${i}.`)
    const samples=new Float32Array(8000*20).fill(.1)
    engine._installed.add(voiceId)
    for(const text of texts)engine.cache.put(`es_MX-claude-high#0|0.5|${text}`,[{pcm:samples,sampleRate:8000,dur:20,last:true}])
    engine.speak({text:texts[0],voiceId,rate:.5,id:'first',upcoming:texts.slice(1)})
    await flush()
    expect(t.bridge.enqueue).toHaveBeenCalledTimes(1)
    const [,epoch,unit,encoded]=t.bridge.enqueue.mock.calls[0]
    expect(Buffer.from(encoded,'base64').equals(Buffer.from(samples.buffer))).toBe(true)
    expect(clients.made).toHaveLength(0)
    t.clock={session:nativeAudio().session,epoch,playedSeconds:12}
    vi.advanceTimersByTime(1000);await flush()
    expect(t.bridge.enqueue).toHaveBeenCalledTimes(2)
    expect(engine.player.buffered()).toBe(28)
    t.env.dispatchEvent(new CustomEvent('inhouse-pcm',{detail:{session:nativeAudio().session,epoch,type:'start',unit}}))
    engine.stop();vi.advanceTimersByTime(60_000);await flush()
    expect(t.bridge.enqueue).toHaveBeenCalledTimes(2)
    expect(events.filter(e=>e.type==='error')).toEqual([])
  })
  it('reports playback failure and cancels native service instead of advancing silently', async () => {
    const t=setup(), clients=fakeClients(), events=recordEvents(t.env)
    const engine=new NeuralEngine({env:t.env,store:{list:async()=>new Set()},createClient:clients.createClient})
    engine._installed.add('piper:es_MX-claude-high')
    t.bridge.enqueue.mockImplementation(()=>{throw new Error('closed')})
    engine.speak({text:'Primero.',voiceId:'piper:es_MX-claude-high',id:'a'}); await flush()
    feedJob(clients.last().jobs[0],1); await flush()
    expect(events).toContainEqual({type:'error',id:'a',reason:'native-playback-failed'})
    expect(engine.run).toBeNull(); expect(nativeAudio()).toBeNull()
  })
})
