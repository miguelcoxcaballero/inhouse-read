import { readDriveLibrarySnapshots, readDriveLibraryRevision, writeDriveLibrarySnapshot, uploadDriveCover, downloadDriveFile } from './drive-client.js'
import { spineCustomization } from './book-colors.js'
import { readBackupCheckpoint, saveBackupCheckpoint, mergeBackupCheckpoint } from './cloud-backup-state.js'
import { SYNC_SETTINGS } from './cloud-settings.js'
import { cloudModule } from './cloud-native.js'

// Field-level last-write-wins registers, in a separate manifest per device
// (rust-ui/src/library_backup.rs). This class owns the platform callbacks and
// creates the Rust object once the module is in memory.
export class LibraryBackup {
  #native = null
  #loading = null
  #host
  #polling = null
  #epoch = 0

  constructor(library, cloud, { storage = localStorage, onSettings = () => {}, onChange = () => {}, onStatus = () => {}, onSnapshot = () => {}, onLiveApplied = () => {}, onReadingPlaces = () => {} } = {}) {
    this.#host = {
      library, cloud, storage, onSettings, onChange, onStatus, onSnapshot, onLiveApplied, onReadingPlaces, settings: SYNC_SETTINGS,
      withLock: (name, run) => globalThis.navigator?.locks?.request ? navigator.locks.request(name, run) : run(),
      randomUUID: () => crypto.randomUUID(),
      readDriveLibrarySnapshots: (...args) => readDriveLibrarySnapshots(...args),
      readDriveLibraryRevision: (...args) => readDriveLibraryRevision(...args),
      writeDriveLibrarySnapshot: (...args) => writeDriveLibrarySnapshot(...args),
      uploadDriveCover: (...args) => uploadDriveCover(...args),
      downloadDriveFile: (...args) => downloadDriveFile(...args),
      readBackupCheckpoint: (...args) => readBackupCheckpoint(...args),
      saveBackupCheckpoint: (...args) => saveBackupCheckpoint(...args),
      mergeBackupCheckpoint: (...args) => mergeBackupCheckpoint(...args),
      spineCustomization
    }
  }

  #ready() {
    if (this.#native) return Promise.resolve(this.#native)
    return this.#loading ||= cloudModule().then(ui => this.#native ||= new ui.RustLibraryBackup(this.#host))
      .finally(() => { this.#loading = null })
  }

  // The Rust generation starts when the operation reaches the native object.
  // Also cover the gap between a JS request and that first native call.
  #whenReady(run) {
    const epoch = this.#epoch
    return this.#ready().then(native => {
      if (epoch !== this.#epoch) throw new Error('La cuenta de Google ha cambiado.')
      return run(native)
    })
  }

  /** The running sync, if any (the app does not start another one meanwhile). */
  get task() { return this.#native?.task ?? null }
  get device() { return this.#native?.device }
  reset() {
    this.#epoch++
    this.#polling = null
    this.#native?.reset()
  }
  sync(accountId) { return this.#native ? this.#native.sync(accountId) : this.#whenReady(native => native.sync(accountId)) }
  markBookChanged(accountId, id, fields) { return this.#native?.markBookChanged(accountId, id, fields) || false }
  markSettingChanged(accountId, key) { return this.#native?.markSettingChanged(accountId, key) || false }
  captureRoom(accountId) { return this.#whenReady(native => native.captureRoom(accountId)) }
  receiveSnapshot(accountId, snapshot) { return this.#whenReady(native => native.receiveSnapshot(accountId, snapshot)) }
  drainLive(accountId) { return this.#native?.drainLive(accountId) || Promise.resolve() }
  poll(accountId) {
    if (this.#polling) return this.#polling
    const task = this.#whenReady(native => native.poll(accountId)).finally(() => {
      if (this.#polling === task) this.#polling = null
    })
    this.#polling = task
    return task
  }
}
