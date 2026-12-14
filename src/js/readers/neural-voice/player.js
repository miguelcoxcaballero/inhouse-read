// Web Audio playback of synthesised chunks, a gapless queue on the audio clock: the scheduling, what the constructor
// builds and what each member answers are rust-ui (neural_player.rs, which documents them); this class keeps the
// closures the browser calls back.
import { readerUI as ui } from '../rust-ui-required.js'

// What a player is given when its maker gives none: the notifications and the timers.
const defaults = { noop() {}, setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: id => clearTimeout(id) }

// A browser can move between both inactive states before audio resumes.
const clockPaused = ctx => ctx?.state === 'suspended' || ctx?.state === 'interrupted'

export class GaplessPlayer {
  /**
   * @param {{context:()=>BaseAudioContext|null, onStart?:(unit:number)=>void, onEnd?:(unit:number)=>void,
   *          setTimer?:typeof setTimeout, clearTimer?:typeof clearTimeout}} options
   */
  constructor(options) { ui().gapless_construct(this, options, defaults) }

  get now() { return ui().gapless_now(this) }
  get latency() { return ui().gapless_latency(this) }
  buffered() { return ui().gapless_buffered(this) }
  drained() { return ui().gapless_drained(this) }
  playing() { return ui().player_playing(this) }
  schedule(unit, pcm, sampleRate, options) { return ui().gapless_schedule(this, unit, pcm, sampleRate, options) }
  stopAll() {
    this.#detach()
    ui().gapless_stop_all(this)
  }
  truncateAfter(unit) {
    ui().player_truncate_after(this, unit)
    if (!this.#paused) return
    this.#paused.tasks = this.#paused.tasks.filter(({task,u}) => this.units.get(task.unit) === u)
    if (!this.#paused.tasks.length) this.#detach()
  }
  // Before the first user gesture, the browser may keep the clock suspended.
  // Expired timers then wait on one state event instead of polling each mark.
  #paused = null
  #detach() {
    const paused = this.#paused
    this.#paused = null
    if (paused) paused.ctx.removeEventListener('statechange', paused.resume)
  }
  #park(ctx, item) {
    if (this.#paused?.ctx !== ctx) {
      this.#detach()
      const resume = () => {
        if (clockPaused(ctx) || this.#paused?.ctx !== ctx) return
        const {tasks} = this.#paused
        this.#detach()
        if (ctx.state !== 'running' || this.getContext() !== ctx) return
        for (const {u,time,task,slot} of tasks) {
          if (this.units.get(task.unit) === u) ui().gapless_arm(this,u,time,task,slot)
        }
      }
      this.#paused = {ctx, resume, tasks:[]}
      ctx.addEventListener('statechange', resume)
    }
    item.u.timers.delete(item.slot.handle)
    item.slot.handle = undefined
    this.#paused.tasks.push(item)
  }
  _wake(u, time, task, slot, ms) {
    return slot.handle = this.setTimer(() => {
      if (this.units.get(task.unit) !== u) return
      const ctx = this.getContext()
      if (clockPaused(ctx) && ctx.addEventListener && ctx.removeEventListener) {
        this.#park(ctx, {u,time,task,slot})
        return
      }
      ui().gapless_arm(this, u, time, task, slot)
    }, ms)
  }
  _released(source, piece) {
    return () => {
      // Audio may finish rendering before the output latency elapses.
      // Release only the node. The clock still owns the marks and end cue.
      source.onended = null
      if (piece) piece.source = null
      try { source.disconnect() } catch { /* already disconnected */ }
    }
  }
}

