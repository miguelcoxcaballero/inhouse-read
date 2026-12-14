import {getRustUI} from './rust-ui.js'
import {createLegacyNativeImportShelfGate} from './native-import-shelf-gate-legacy.js'
// Adopt current transfer/reader flags without calling either callback. The
// active import never acquires a second gate or releases its room early.
export function createNativeImportShelfGate({isReaderVisible,refresh,setPickerActive}){
 const legacy=createLegacyNativeImportShelfGate({isReaderVisible,refresh});let owner=legacy,disposed=false
 const current=()=>{
  if(owner!==legacy||disposed)return owner
  const Native=getRustUI()?.RustImportShelfGate
  if(!Native||!['setActive','deferRefresh'].every(key=>typeof Native.prototype?.[key]==='function'))return owner
  let next
  try{next=new Native(...legacy.transferState(),isReaderVisible,refresh)}catch{next?.free();return owner}
  legacy.releaseOwnedState();owner=next;return owner
 }
 // Android reports a level. Picker opens can overlap each other and the
 // inbox, so releasing one source must leave the other source in control.
 let inbox=false,pickers=0,paused=false
 function sync(){
  if(disposed)return
  const active=inbox||pickers>0
  // A picker can interrupt the very first graphics submission. The inbox
  // may still be transferring another document when that picker finishes.
  if(pickers && !paused){paused=true;setPickerActive?.(true)}
  if(!active && paused){paused=false;setPickerActive?.(false)}
  current().setActive(active)
 }
 return{
  setActive(value){inbox=Boolean(value);sync()},
  async duringPicker(open){
   pickers++
   try{sync();return await open()}
   finally{pickers--;sync()}
  },
  deferRefresh:()=>current().deferRefresh(),
  destroy(){if(disposed)return;disposed=true;if(owner!==legacy)owner.free();legacy.releaseOwnedState();owner=legacy}}
}
