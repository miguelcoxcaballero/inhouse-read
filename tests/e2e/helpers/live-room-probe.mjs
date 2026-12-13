const relay=process.env.IHR_TEST_TURN_URL?{urls:process.env.IHR_TEST_TURN_URL,username:'room-test',credential:'local-fixture-only'}:null;
export async function roomProbe(page,{snapshots=false}={}){
 await page.addInitScript(({relay,snapshots})=>{
  if(!/^https?:$/.test(location.protocol))return;
  globalThis.__roomSavedTrace=[];
  const put=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){
   if(key==='inhouse-read-shelf-physics-v1')try{const v=JSON.parse(value);__roomSavedTrace.push({at:Date.now(),portable:v[1]?.[0]===20261018,rows:v[2]});if(__roomSavedTrace.length>24)__roomSavedTrace.shift()}catch{}
   return put.call(this,key,value);
  };
  const Native=RTCPeerConnection;globalThis.__roomChannels=[];globalThis.__roomPeers=[];globalThis.__roomMotionPackets=[];globalThis.__roomSentMotions=[];
  globalThis.__roomSnapshots={sent:[],received:[]};
  const recordSnapshots=direction=>{
   let bytes=null,offset=0;
   return data=>{
    try {
     if(typeof data==='string'){
      const {size}=JSON.parse(data);
      if(Number.isInteger(size)&&size>0&&size<=2*1024*1024){bytes=new Uint8Array(size);offset=0;}
      return;
     }
     const chunk=data instanceof ArrayBuffer?new Uint8Array(data):data;
     if(!bytes||!(chunk instanceof Uint8Array))return;
     bytes.set(chunk,offset);offset+=chunk.length;
     if(offset!==bytes.length)return;
     const {id,snapshot}=JSON.parse(new TextDecoder().decode(bytes));bytes=null;
     const target=__roomSnapshots[direction];
     target.push({at:Date.now(),id,books:snapshot.books.map(({driveFileId,fields})=>({driveFileId,
      bookmarks:fields.bookmarks?.value?.map(place=>place.locator?.value),
      quotes:fields.quotes?.value?.map(quote=>quote.text),
      page:fields.readingPosition?.value?.locator?.value
     }))});
     if(target.length>24)target.shift();
    } catch { bytes=null; }
   };
  };
  const watch=c=>{
   const record=(target,data)=>{if(typeof data!=='string')return;try{const value=JSON.parse(data);if(value.t==='room-motion'){target.push({at:Date.now(),value});if(target.length>256)target.shift()}}catch{}};
   const snapshotSent=snapshots&&c.label==='inhouse-read-room-v1'?recordSnapshots('sent'):null;
   const snapshotReceived=snapshots&&c.label==='inhouse-read-room-v1'?recordSnapshots('received'):null;
   c.addEventListener('message',e=>{record(globalThis.__roomMotionPackets,e.data);snapshotReceived?.(e.data)});
   const send=c.send.bind(c);
   c.send=data=>{record(globalThis.__roomSentMotions,data);snapshotSent?.(data);return send(data)};
   return c;
  };
  globalThis.RTCPeerConnection=class extends Native{
   constructor(...args){super(...(relay?[{...args[0],iceServers:[relay],iceTransportPolicy:'relay'}]:args));globalThis.__roomPeers.push(this);this.addEventListener('datachannel',e=>globalThis.__roomChannels.push(watch(e.channel)))}
   createDataChannel(...args){const c=super.createDataChannel(...args);globalThis.__roomChannels.push(watch(c));return c}
  }
 },{relay,snapshots})
}
