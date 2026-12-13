//! Pure direct-room protocol. Browser RTC/crypto objects remain JS-owned;
//! this object stores only bounded data and can be freed on every account switch.
use std::collections::{BTreeMap,BTreeSet,VecDeque};
use wasm_bindgen::prelude::*;
use js_sys::{Array,JSON,Object};
use crate::cloud_host::*;
const MAX_PACKET:usize=2*1024*1024;
const FIRST_PACKET_BUDGET:usize=64*1024;
const MAX_PEERS:usize=8;
#[derive(Default)]struct Peer{file:String,modified:String,read:f64,started:f64,retry:f64,status:u8,nonce:String,failures:u32,sdp:String}
#[wasm_bindgen]pub struct RustLiveRoom{account:String,own:String,peers:BTreeMap<String,Peer>,seen:VecDeque<String>,last_key:String,last_packet:String,checkpoint_parts:Vec<String>,motion_sequence:u64,motion_seen:BTreeMap<String,f64>,motion_tip:String,motion_lineage:Vec<String>,motion_rest:BTreeMap<String,JsValue>}
fn identity(value:&str)->bool{!value.is_empty()&&value.len()<=128&&value.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'-'||b==b'_')}
fn pairs(value:&JsValue)->JsValue{
 let result=Array::new();let source=if value.is_object(){value.clone()}else{object(&[])};
 let keys=Object::keys(source.unchecked_ref());keys.sort();
 for key in keys.iter(){result.push(&Array::of2(&key,&get(&source,&string(&key))));}result.into()
}
fn snapshot_key(snapshot:&JsValue)->Result<String,JsValue>{
 let mut books:Vec<JsValue>=Array::from(&get(snapshot,"books")).iter().collect();books.sort_by_key(|b|string(&get(b,"driveFileId")));
 let rows=Array::new();for b in books{rows.push(&Array::of2(&get(&b,"driveFileId"),&pairs(&get(&b,"fields"))));}
 json(&Array::of2(&rows,&pairs(&get(snapshot,"settings"))).into())
}
fn registers(value:&JsValue,max:u32)->bool{
 if !value.is_object()||Array::is_array(value){return false;}
 let keys=Object::keys(value.unchecked_ref());if keys.length()>max{return false;}
 keys.iter().all(|key|{let name=string(&key);let e=get(value,&name);
 !["__proto__","prototype","constructor"].contains(&name.as_str())&&e.is_object()&&get(&e,"at").as_f64().is_some_and(|n|n.is_finite()&&n>=0.0)&&get(&e,"device").as_string().is_some_and(|s|!s.is_empty()&&s.len()<=256)&&has_own(&e,"value")})
}
fn valid_snapshot(snapshot:&JsValue)->bool{
 if get(snapshot,"schemaVersion").as_f64()!=Some(1.0)||!Array::is_array(&get(snapshot,"books")){return false;}
 let books=Array::from(&get(snapshot,"books"));if books.length()>10000||!registers(&get(snapshot,"settings"),32){return false;}
 books.iter().all(|book|{
  let id=get(&book,"driveFileId");let fields=get(&book,"fields");
  id.is_string()&&identity(&string(&id))&&!["__proto__","prototype","constructor"].contains(&string(&id).as_str())&&registers(&fields,64)
 })
}
fn most_recent_book_field(book:&JsValue)->f64{
 let fields=get(book,"fields");
 Object::keys(fields.unchecked_ref()).iter().fold(0.0,|at,key|at.max(number(&get(&get(&fields,&string(&key)),"at"))))
}
impl RustLiveRoom{
 fn envelope(&self,snapshot:JsValue,id:&str)->Result<String,JsValue>{
  json(&object(&[("v",1.into()),("account",self.account.clone().into()),("from",self.own.clone().into()),("id",id.into()),("snapshot",snapshot)]))
 }
 /// Each part is a complete v1 register message. Their union is the original
 /// checkpoint, and a reader on the previous protocol can apply them in order.
 fn partition(&self,snapshot:&JsValue,id:&str)->Result<Vec<String>,JsValue>{
  let mut books:Vec<_>=Array::from(&get(snapshot,"books")).iter().map(|book|(most_recent_book_field(&book),book)).collect();
  books.sort_by(|(a,_),(b,_)|b.total_cmp(a));
  let empty=object(&[]);
  let device=get(snapshot,"deviceId");
  let packet_base=|index:usize|{
   let settings=if index==0{get(snapshot,"settings")}else{empty.clone()};
   let frame=object(&[("schemaVersion",1.into()),("deviceId",device.clone()),("settings",settings),("books",Array::new().into())]);
   // The final property is always the empty `books` array. The serialized rows
   // are inserted here without a second stringify or an estimated UTF-8 size.
   let mut packet=self.envelope(frame,&format!("{id}-{index}"))?;
   let Some(prefix)=packet.strip_suffix("]}}")else{return Err(error("Invalid live checkpoint framing"));};
   packet.truncate(prefix.len());
   Ok::<String,JsValue>(packet)
  };
  let mut parts=Vec::new();
  let mut packet=packet_base(0)?;
  if packet.len()+3>MAX_PACKET{return Ok(Vec::new());}
  let mut rows=0;
  for (_,book) in books{
   let row=json(&book)?;
   let size=packet.len()+row.len()+usize::from(rows>0)+3;
   if size>MAX_PACKET || parts.is_empty()&&rows>0&&size>FIRST_PACKET_BUDGET{
    packet.push_str("]}}");parts.push(packet);packet=packet_base(parts.len())?;rows=0;
   }
   if packet.len()+row.len()+3>MAX_PACKET{return Ok(Vec::new());}
   if rows>0{packet.push(',');}
   packet.push_str(&row);rows+=1;
  }
  if packet.len()+3>MAX_PACKET{return Ok(Vec::new());}
  packet.push_str("]}}");parts.push(packet);Ok(parts)
 }
}
#[wasm_bindgen]
impl RustLiveRoom{
 #[wasm_bindgen(constructor)]pub fn new(account:String,own:String)->Result<RustLiveRoom,JsValue>{
  if account.is_empty()||account.len()>256||!identity(&own){return Err(error("Invalid live identity"));}
  Ok(Self{account,own,peers:BTreeMap::new(),seen:VecDeque::new(),last_key:String::new(),last_packet:String::new(),checkpoint_parts:Vec::new(),motion_sequence:0,motion_seen:BTreeMap::new(),motion_tip:String::new(),motion_lineage:Vec::new(),motion_rest:BTreeMap::new()})
 }
 pub fn observe(&mut self,files:JsValue,now:f64)->JsValue{
  let actions=Array::new();
  let stale:Vec<String>=self.peers.iter().filter(|(_,p)|p.status!=2&&js_sys::Date::parse(&p.modified)<now-90000.0).map(|(id,_)|id.clone()).collect();
  for id in stale{self.peers.remove(&id);actions.push(&Array::of3(&"close".into(),&id.into(),&JsValue::NULL));}
  // Old per-session mailboxes stay in Drive. Never let the first 64 stale
  // files hide the active phone/browser further down a paginated listing.
  let mut files:Vec<_>=Array::from(&files).iter().collect();
  files.sort_by(|a,b|js_sys::Date::parse(&string(&get(b,"modifiedTime"))).total_cmp(&js_sys::Date::parse(&string(&get(a,"modifiedTime")))));
  let mut discovered=BTreeSet::new();
  for file in files{
   let name=string(&get(&file,"name"));let Some(peer)=name.strip_prefix("live-v1-").and_then(|n|n.strip_suffix(".json"))else{continue;};
   if peer==self.own||!identity(peer){continue;}
   let modified=string(&get(&file,"modifiedTime"));let at=js_sys::Date::parse(&modified);
   if !at.is_finite()||at<now-90000.0||at>now+120000.0{continue;}
   if !discovered.insert(peer.to_owned()){continue;}
   if !self.peers.contains_key(peer)&&self.peers.len()>=MAX_PEERS{continue;}
   let p=self.peers.entry(peer.to_owned()).or_insert_with(||Peer{started:now,..Peer::default()});p.file=string(&get(&file,"id"));
   if p.modified!=modified||p.read<0.0{p.modified=modified;actions.push(&Array::of3(&"read".into(),&peer.into(),&p.file.clone().into()));p.read=now;}
   if self.own.as_str()<peer&&(p.status==0||p.status==3&&now>=p.retry){p.status=1;p.started=now;actions.push(&Array::of3(&"offer".into(),&peer.into(),&p.file.clone().into()));}
  }
  actions.into()
 }
 pub fn pending(&mut self,now:f64)->JsValue{
  let actions=Array::new();
  for(peer,p)in &mut self.peers{
   if p.status==1&&now-p.started>12000.0{p.status=3;p.failures=p.failures.saturating_add(1);p.retry=now+(1000.0*2f64.powi(p.failures.min(4) as i32)).min(15000.0);actions.push(&Array::of3(&"close".into(),&peer.as_str().into(),&p.file.as_str().into()));}
   else if p.status<2&&now-p.started<=12000.0&&now-p.read>=300.0{p.read=now;actions.push(&Array::of3(&"read".into(),&peer.as_str().into(),&p.file.as_str().into()));}
  }actions.into()
 }
 pub fn readFailed(&mut self,peer:String){if let Some(p)=self.peers.get_mut(&peer){p.read=-1.0;}}
 pub fn forgetSnapshot(&mut self,id:String){self.seen.retain(|known|known!=&id);}
 pub fn receiveStateRelay(&mut self,peer:String,envelope:JsValue)->JsValue{
  if !self.peers.contains_key(&peer){return JsValue::NULL;}
  let Some(encoded)=get(&envelope,"packet").as_string().filter(|s|s.len()<=MAX_PACKET)else{return JsValue::NULL;};
  let Ok(packet)=JSON::parse(&encoded)else{return JsValue::NULL;};
  if string(&get(&packet,"from"))!=peer{return JsValue::NULL;}
  // Registers carry their own monotonic versions. A returning device may
  // legitimately need an old checkpoint; it cannot overwrite newer fields.
  self.receive(encoded)
 }
 pub fn beginOffer(&mut self,peer:String,nonce:String,now:f64)->bool{
  if self.own>=peer||!identity(&nonce)||nonce.len()<16{return false;}let Some(p)=self.peers.get_mut(&peer)else{return false;};
  p.nonce=nonce;p.status=1;p.started=now;true
 }
 pub fn signal(&mut self,peer:String,payload:JsValue,now:f64)->JsValue{
  if string(&get(&payload,"account"))!=self.account||string(&get(&payload,"from"))!=peer||string(&get(&payload,"to"))!=self.own{return JsValue::NULL;}
  let kind=string(&get(&payload,"type"));let nonce=string(&get(&payload,"nonce"));let sdp=string(&get(&payload,"sdp"));let at=number(&get(&payload,"at"));
  if !identity(&nonce)||nonce.len()<16||!sdp.starts_with("v=0")||sdp.len()>32000||!at.is_finite()||(now-at).abs()>120000.0{return JsValue::NULL;}
  let Some(p)=self.peers.get_mut(&peer)else{return JsValue::NULL;};
  if kind=="offer"&&self.own>peer{
   if p.nonce==nonce&&p.status!=3{if p.sdp==sdp{return JsValue::NULL;}p.sdp=sdp;return payload;}p.nonce=nonce;p.sdp=sdp;p.status=1;p.started=now;return payload;
  }
  if kind=="answer"&&self.own<peer&&(p.status==1||p.status==2)&&p.nonce==nonce{if p.sdp==sdp{return JsValue::NULL;}p.sdp=sdp;return payload;}
  JsValue::NULL
 }
 pub fn connected(&mut self,peer:String){if let Some(p)=self.peers.get_mut(&peer){p.status=2;p.failures=0;}}
 pub fn failed(&mut self,peer:String,now:f64){if let Some(p)=self.peers.get_mut(&peer){p.status=3;p.failures=p.failures.saturating_add(1);p.retry=now+(1000.0*2f64.powi(p.failures.min(4) as i32)).min(15000.0);}}
 #[wasm_bindgen(getter)]pub fn connectedCount(&self)->usize{self.peers.values().filter(|p|p.status==2).count()}
 #[wasm_bindgen(getter)]pub fn peerCount(&self)->usize{self.peers.len()}
 pub fn receiveRelay(&mut self,peer:String,envelope:JsValue,now:f64)->JsValue{
  let at=get(&envelope,"at").as_f64().unwrap_or(f64::NAN);
  if !now.is_finite()||!at.is_finite()||(now-at).abs()>6000.0||!self.peers.contains_key(&peer){return JsValue::NULL;}
  let Some(encoded)=get(&envelope,"packet").as_string().filter(|s|s.len()<=98304)else{return JsValue::NULL;};
  let Ok(packet)=JSON::parse(&encoded)else{return JsValue::NULL;};
  if string(&get(&packet,"from"))!=peer{return JsValue::NULL;}
  self.receiveMotion(encoded)
 }
 pub fn publish(&mut self,snapshot:JsValue,id:String)->Result<JsValue,JsValue>{
  if !valid_snapshot(&snapshot)||!identity(&id){return Ok(JsValue::NULL);}
  let key=snapshot_key(&snapshot)?;
  let encoded=self.envelope(snapshot,&id)?;if encoded.len()>MAX_PACKET{return Ok(JsValue::NULL);}
  self.last_packet=encoded.clone();if key==self.last_key{return Ok(JsValue::NULL);}self.last_key=key;Ok(encoded.into())
 }
 pub fn publishCheckpoint(&mut self,snapshot:JsValue,id:String)->Result<Array,JsValue>{
  if !valid_snapshot(&snapshot)||!identity(&id){return Ok(Array::new());}
  let key=snapshot_key(&snapshot)?;
  let encoded=self.envelope(snapshot.clone(),&id)?;
  let parts=if encoded.len()<=MAX_PACKET{vec![encoded]}
   else if id.len()<=120{self.partition(&snapshot,&id)?}else{Vec::new()};
  if parts.is_empty(){return Ok(Array::new());}
  self.checkpoint_parts=parts;
  if self.last_key==key{return Ok(Array::new());}
  self.last_key=key;Ok(self.checkpointParts())
 }
 pub fn checkpointParts(&self)->Array{self.checkpoint_parts.iter().map(|part|JsValue::from_str(part)).collect()}
 #[wasm_bindgen(getter)]pub fn latest(&self)->String{self.last_packet.clone()}
 pub fn publishMotion(&mut self,frame:JsValue)->Result<JsValue,JsValue>{
  if !crate::room_motion::valid(&frame){return Ok(JsValue::NULL);}
  let base=string(&get(&frame,"base"));let commit=string(&get(&frame,"commit"));
  let base=if get(&frame,"base").is_string(){base}else{String::new()};
  let commit=if get(&frame,"commit").is_string(){commit}else{String::new()};
  if base!=self.motion_tip{self.motion_tip=base.clone();self.motion_lineage.clear();self.motion_rest.clear();}
  if !base.is_empty()&&self.motion_lineage.last()!=Some(&base){self.motion_lineage.push(base.clone());}
  if self.motion_lineage.len()>32{self.motion_lineage.drain(..self.motion_lineage.len()-32);}
  // Backpressure and the encrypted relay coalesce packets. Each packet must
  // therefore retain the causal base and completed affected poses, even if
  // the receiver never saw the preceding end frame.
  let lineage=Array::new();for revision in &self.motion_lineage{lineage.push(&revision.clone().into());}set(&frame,"lineage",&lineage.into());
  let mut poses=self.motion_rest.clone();
  let incoming=Array::from(&get(&frame,"poses"));
  for row in incoming.iter(){poses.insert(string(&Array::from(&row).get(0)),row);}
  if poses.len()>512{poses.clear();for row in incoming.iter(){poses.insert(string(&Array::from(&row).get(0)),row);}}
  if string(&get(&frame,"phase"))!="cancel"{let merged=Array::new();for row in poses.values(){merged.push(row);}set(&frame,"poses",&merged.into());}
  if !commit.is_empty(){self.motion_tip=commit;self.motion_rest=poses;}
  self.motion_sequence=self.motion_sequence.wrapping_add(1).max(number(&get(&frame,"sequence")) as u64);set(&frame,"sequence",&(self.motion_sequence as f64).into());
  set(&frame,"v",&1.into());set(&frame,"t",&"room-motion".into());set(&frame,"account",&self.account.clone().into());set(&frame,"from",&self.own.clone().into());
  let encoded=json(&frame)?;Ok(if encoded.len()<=98304{encoded.into()}else{JsValue::NULL})
 }
 pub fn receiveMotion(&mut self,encoded:String)->JsValue{
  if encoded.len()>98304{return JsValue::NULL;}let Ok(packet)=JSON::parse(&encoded)else{return JsValue::NULL;};
  if get(&packet,"v").as_f64()!=Some(1.0)||string(&get(&packet,"t"))!="room-motion"||string(&get(&packet,"account"))!=self.account{return JsValue::NULL;}
  let source=string(&get(&packet,"from"));if source==self.own||!identity(&source)||!crate::room_motion::valid(&packet){return JsValue::NULL;}
  let sequence=number(&get(&packet,"sequence"));if self.motion_seen.get(&source).is_some_and(|n|*n>=sequence){return JsValue::NULL;}
  if self.motion_seen.len()>=128&&!self.motion_seen.contains_key(&source){if let Some(first)=self.motion_seen.keys().next().cloned(){self.motion_seen.remove(&first);}}
  self.motion_seen.insert(source,sequence);packet
 }
 pub fn receive(&mut self,encoded:String)->JsValue{
  if encoded.len()>MAX_PACKET{return JsValue::NULL;}let Ok(packet)=JSON::parse(&encoded)else{return JsValue::NULL;};
  if get(&packet,"v").as_f64()!=Some(1.0)||string(&get(&packet,"account"))!=self.account{return JsValue::NULL;}
  let source=string(&get(&packet,"from"));let id=string(&get(&packet,"id"));
  if source==self.own||!identity(&source)||!identity(&id){return JsValue::NULL;}
  if self.seen.contains(&id){return object(&[("id",id.into()),("duplicate",JsValue::TRUE)]);}
  let snapshot=get(&packet,"snapshot");if !valid_snapshot(&snapshot){return JsValue::NULL;}
  let Ok(key)=snapshot_key(&snapshot)else{return JsValue::NULL;};self.last_key=key;
  self.seen.push_back(id.clone());if self.seen.len()>128{self.seen.pop_front();}
  object(&[("id",id.into()),("snapshot",snapshot)])
 }
}
