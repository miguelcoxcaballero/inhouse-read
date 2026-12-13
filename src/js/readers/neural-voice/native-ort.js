// Android runs the same ONNX tensors on a native executor. A real inference
// completion returns through WebView.evaluateJavascript, so synthesis does
// not wait for a background Worker message queue. No timer or fake audio.
import {readerUI as ui} from '../rust-ui-required.js'
const error = message => Object.assign(new Error(message), {code:'init-failed'})
const constructors = {float32:Float32Array,int64:BigInt64Array}
export function encodeTensor(data, env = globalThis) {
  const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
  // Recent Android WebViews encode bytes directly in native code. Avoid
  // copying each 128 KiB upload through a JS character array and a UTF-16 string.
  if (typeof bytes.toBase64 === 'function') return bytes.toBase64()
  const parts = []
  for (let i=0;i<bytes.length;i+=4096) parts.push(String.fromCharCode(...bytes.subarray(i,i+4096)))
  return env.btoa(parts.join(''))
}
// Older WebViews return a binary string. Copy its bytes directly into the
// final tensor buffer instead of materialising an iterable of characters.
function binaryBytes(binary) {
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}
export function decodeTensor({type,dims,data}, env = globalThis) {
  const Constructor=constructors[type]
  if (!Constructor || !Array.isArray(dims) || dims.some(n=>!Number.isSafeInteger(n)||n<0)) throw error('Invalid native tensor')
  const bytes=typeof Uint8Array.fromBase64==='function'
    ? Uint8Array.fromBase64(data)
    : binaryBytes(env.atob(data))
  if (bytes.byteLength%Constructor.BYTES_PER_ELEMENT || dims.reduce((a,b)=>a*b,1)*Constructor.BYTES_PER_ELEMENT!==bytes.byteLength) throw error('Invalid native tensor length')
  return new NativeTensor(type,new Constructor(bytes.buffer),dims)
}
export class NativeTensor {
  constructor(type,data,dims) {
    const Constructor=constructors[type]
    if (!Constructor || !(data instanceof Constructor) || !Array.isArray(dims) || dims.some(n=>!Number.isSafeInteger(n)||n<0) || dims.reduce((a,b)=>a*b,1)!==data.length) throw error('Invalid tensor')
    this.type=type;this.data=data;this.dims=dims
  }
  dispose() {}
}
// The runtime: the request numbering, the model upload with its executor fences, the inference round trip and the
// release are rust-ui (native_ort.rs). The tensor codec, the event listener and the session objects stay here.
const codec={encode:encodeTensor,decode:decodeTensor}
const session=(state,value)=>{
  const record={value,released:false}
  // decodeTensor allocates fresh JS storage. NativeTensor.dispose never detaches it.
  return {inputNames:value.inputNames,outputNames:value.outputNames,independentOutputBuffers:true,
    run:feeds=>ui().native_ort_run(state,record,feeds,codec),
    release:()=>ui().native_ort_release(state,record)}
}
export function createNativeOrt({env=globalThis,bridge=env.InhouseInference}={}) {
  const state=ui().native_ort_open(env,bridge)
  state.listener=event=>ui().native_ort_event(state,event)
  env.addEventListener('inhouse-inference',state.listener)
  try {
    bridge.begin(state.token)
  } catch (failure) {
    // No runtime is returned to the caller, so it cannot dispose this listener.
    try { ui().native_ort_dispose(state) } catch { /* preserve the startup error */ }
    throw failure
  }
  return {
    Tensor:NativeTensor,
    InferenceSession:{create:model=>ui().native_ort_create(state,model,codec,session)},
    dispose:()=>ui().native_ort_dispose(state)
  }
}
