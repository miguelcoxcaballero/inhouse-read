//! Library decisions and atomic read/modify/write operations, and the promises of their
//! IndexedDB requests and transactions. No module load happens in a transaction.
//!
//! A book record (`books` store, keyPath `id`, index `lastOpenedAt`):
//! - `id`: stable hash of the book's origin (`drive:<fileId>` or `local:<name>:<size>`);
//! - `title`, `author?`, `format` (readable label: 'PDF' | 'EPUB' | 'MOBI' | ...);
//! - `sourceType`: 'local' | 'drive', with `driveFileId` only for Drive books;
//! - `content?`: the book's own bytes (a Blob, also when downloaded from Drive), so it reopens
//!   without asking for the file again or any folder API (the same on Android and desktop);
//! - `cover?`: the rendered cover Blob, when one could be extracted;
//! - `contentRevision?`: identity of these committed original bytes;
//! - `pendingDriveUpload?`: local reservation for the account and committed original, until Drive is linked;
//! - `wordCount?`, `wordCountVersion?`, `wordCountComplete?`, `wordCountContentRevision?`: the
//!   complete extractable text across all PDF pages/spine sections, its counting convention
//!   (independent of reader layout), whether it is complete (partial/legacy counts never
//!   determine shelf geometry) and the bytes it belongs to;
//! - `addedAt`, `lastOpenedAt`, `progressFraction` (0..1) and `locator?` (a PDF page or a
//!   foliate CFI/fraction, opaque to the store).
//!
//! Books taken off the shelf are remembered in `removed-books` (keyPath `id`).
use wasm_bindgen::prelude::*;
use js_sys::{Array,Object,Promise};
use crate::host::{read,method,truthy,absent,call,global,set};
use crate::cloud_host::{self,object,copy_data_entries,data_entry};
use crate::reading_place_delta as places;
type R<T> = Result<T,JsValue>;
const BOOKS:&str="books";const REMOVED:&str="removed-books";
fn s(value:&str)->JsValue{JsValue::from_str(value)}
fn optional(value:&JsValue,key:&str)->R<JsValue>{if absent(value){Ok(JsValue::UNDEFINED)}else{read(value,key)}}
fn or(a:JsValue,b:JsValue)->JsValue{if truthy(&a){a}else{b}}
fn coalesce(a:JsValue,b:JsValue)->JsValue{if absent(&a){b}else{a}}
fn opts(value:&JsValue,key:&str,fallback:JsValue)->R<JsValue>{let value=read(value,key)?;Ok(if value.is_undefined(){fallback}else{value})}
fn callback(env:&JsValue,name:&str,args:&[&JsValue])->R<JsValue>{call(&read(env,name)?,name,args)}
async fn wait(value:R<JsValue>)->R<JsValue>{cloud_host::settle(value).await}
async fn request(_env:&JsValue,value:R<JsValue>)->R<JsValue>{wait(Ok(idb_request(&value?)?.into())).await}
async fn db(value:&JsValue)->R<JsValue>{wait(Ok(value.clone())).await}
fn now()->R<JsValue>{method(&read(&global(),"Date")?,"now",&[])}
fn number(value:&JsValue)->R<f64>{Ok(crate::host::num(&call(&read(&global(),"Number")?,"Number",&[value])?))}
fn joined(values:&[JsValue])->R<JsValue>{method(&s(""),"concat",&values.iter().collect::<Vec<_>>())}
fn fields(parts:&[&JsValue])->R<JsValue>{let entries=Array::new();for part in parts{copy_data_entries(&entries,part)?;}Ok(Object::from_entries(&entries.into())?.into())}
fn complete(_env:&JsValue,transaction:&JsValue)->R<JsValue>{Ok(idb_committed(transaction)?.into())}
fn store_at(db:&JsValue,name:&str,mode:&str)->R<JsValue>{method(&method(db,"transaction",&[&s(name),&s(mode)])?,"objectStore",&[&s(name)])}
fn transaction(db:&JsValue)->R<JsValue>{let names=Array::new();names.push(&s(BOOKS));names.push(&s(REMOVED));method(db,"transaction",&[&names.into(),&s("readwrite")])}
fn matches_pending_upload(removal:&JsValue,source:&JsValue)->R<bool>{
 let pending=read(removal,"pendingDriveUpload")?;
 let id=optional(&pending,"id")?;let account=optional(&pending,"account")?;
 Ok(truthy(&id)&&truthy(&account)&&id==read(source,"driveFileId")?&&account==read(source,"cloudAccountId")?)
}
fn matches(removal:&JsValue,source:&JsValue)->R<bool>{
 if read(removal,"id")?==read(source,"id")?{return Ok(true);}
 if matches_pending_upload(removal,source)?{return Ok(true);}
 if truthy(&read(removal,"cloudAccountId")?)&&truthy(&read(source,"cloudAccountId")?)&&read(removal,"cloudAccountId")?!=read(source,"cloudAccountId")?{return Ok(false);}
 if truthy(&read(removal,"driveFileId")?)&&truthy(&read(source,"driveFileId")?){return Ok(read(removal,"driveFileId")?==read(source,"driveFileId")?);}
 Ok(truthy(&read(removal,"name")?)&&truthy(&read(source,"name")?)&&read(removal,"name")?==read(source,"name")?&&number(&read(removal,"size")?)?==number(&read(source,"size")?)?)
}
fn fallback(source:&JsValue,previous:&JsValue,key:&str)->R<JsValue>{
 let value=read(source,key)?;if truthy(&value){Ok(value)}else{read(previous,key)}
}
fn removal_identity(source:&JsValue,previous:&JsValue)->R<JsValue>{
 let previous=if previous.is_undefined(){Object::new().into()}else{previous.clone()};
 let entries=Array::new();data_entry(&entries,&s("id"),&read(source,"id")?);
 let name=fallback(source,&previous,"name")?;data_entry(&entries,&s("name"),&or(name,s("")));
 let size=read(source,"size")?;let size=number(&if absent(&size){read(&previous,"size")?}else{size})?;
 data_entry(&entries,&s("size"),&JsValue::from_f64(if size.is_nan()||size==0.0{0.0}else{size}));
 if truthy(&fallback(source,&previous,"driveFileId")?){
  data_entry(&entries,&s("driveFileId"),&fallback(source,&previous,"driveFileId")?);
 }
 if truthy(&fallback(source,&previous,"cloudAccountId")?){
  data_entry(&entries,&s("cloudAccountId"),&fallback(source,&previous,"cloudAccountId")?);
 }
 let pending=fallback(source,&previous,"pendingDriveUpload")?;
 if truthy(&pending)&&!truthy(&fallback(source,&previous,"driveFileId")?){
  data_entry(&entries,&s("pendingDriveUpload"),&pending);
 }
 let removed=read(&previous,"removedAt")?;data_entry(&entries,&s("removedAt"),&if truthy(&removed){removed}else{now()?});
 Ok(Object::from_entries(&entries.into())?.into())
}
#[wasm_bindgen]
pub fn library_id_for_source(source:JsValue)->R<JsValue>{
 // Destructuring reads every field before deciding which source kind applies.
 let kind=read(&source,"sourceType")?;let drive=read(&source,"driveFileId")?;let name=read(&source,"name")?;let size=read(&source,"size")?;
 if kind==s("drive")&&truthy(&drive){joined(&[s("drive:"),drive])}else{joined(&[s("local:"),name,s(":"),size])}
}
#[wasm_bindgen]
pub fn library_get(database:JsValue,env:JsValue,id:JsValue)->Promise{cloud_host::start(async move{
 let store=store_at(&db(&database).await?,BOOKS,"readonly")?;
 Ok(coalesce(request(&env,method(&store,"get",&[&id])).await?,JsValue::NULL))
})}
#[wasm_bindgen]
pub fn library_is_removed(database:JsValue,env:JsValue,source:JsValue,confirm_drive_upload:bool)->Promise{cloud_host::start(async move{
 let source=if source.is_string(){object(&[("id",source)])}else{source};if !truthy(&source){return Ok(JsValue::FALSE);}
 let database=db(&database).await?;
 let store=store_at(&database,REMOVED,"readonly")?;
 let removals=request(&env,method(&store,"getAll",&[])).await?;
 if confirm_drive_upload{
  for removal in Array::from(&removals).iter(){
   if !matches_pending_upload(&removal,&source)?{continue;}
   let store=store_at(&database,REMOVED,"readwrite")?;
   let completion=complete(&env,&read(&store,"transaction")?)?;
   let id=read(&removal,"id")?;
   let latest=request(&env,method(&store,"get",&[&id])).await?;
   if !truthy(&latest)||!matches(&latest,&source)?{wait(Ok(completion)).await?;return Ok(JsValue::FALSE);}
   if matches_pending_upload(&latest,&source)?{
    let confirmed=object(&[("id",id),("driveFileId",read(&source,"driveFileId")?),("cloudAccountId",read(&source,"cloudAccountId")?)]);
    method(&store,"put",&[&removal_identity(&confirmed,&latest)?])?;
   }
   wait(Ok(completion)).await?;return Ok(JsValue::TRUE);
  }
 }
 for removal in Array::from(&removals).iter(){if matches(&removal,&source)?{return Ok(JsValue::TRUE);}}Ok(JsValue::FALSE)
})}
#[wasm_bindgen]
pub fn library_add(database:JsValue,env:JsValue,partial:JsValue,options:JsValue)->Promise{cloud_host::start(async move{
 let restore=opts(&options,"restoreRemoved",JsValue::FALSE)?;
 let id=read(&partial,"id")?;let id=if absent(&id){library_id_for_source(partial.clone())?}else{id};
 let transaction=transaction(&db(&database).await?)?;let completion=complete(&env,&transaction)?;
 let store=method(&transaction,"objectStore",&[&s(BOOKS)])?;let removed=method(&transaction,"objectStore",&[&s(REMOVED)])?;
 let removals=request(&env,method(&removed,"getAll",&[])).await?;let matching=Array::new();
 for removal in Array::from(&removals).iter(){
  // The spread is evaluated for each predicate, including its getter order.
  if matches(&removal,&fields(&[&partial,&object(&[("id",id.clone())])])?)?{matching.push(&removal);}
 }
 if matching.length()>0&&!truthy(&restore){wait(Ok(completion)).await?;return Ok(JsValue::NULL);}
 if truthy(&restore){for removal in matching.iter(){method(&removed,"delete",&[&read(&removal,"id")?])?;}}
 let existing=request(&env,method(&store,"get",&[&id])).await?;let time=now()?;
 let all=method(&read(&global(),"Object")?,"entries",&[&partial])?;let defined=Array::new();
 for pair in Array::from(&all).iter(){let pair=Array::from(&pair);if !pair.get(1).is_undefined(){defined.push(&pair);}}
 let defined:JsValue=Object::from_entries(&defined.into())?.into();
 let entries=Array::new();data_entry(&entries,&s("progressFraction"),&JsValue::from_f64(0.0));copy_data_entries(&entries,&existing)?;copy_data_entries(&entries,&defined)?;
 data_entry(&entries,&s("id"),&id);data_entry(&entries,&s("addedAt"),&coalesce(optional(&existing,"addedAt")?,time.clone()));data_entry(&entries,&s("lastOpenedAt"),&time);
 let record:JsValue=Object::from_entries(&entries.into())?.into();request(&env,method(&store,"put",&[&record])).await?;wait(Ok(completion)).await?;Ok(record)
})}
#[wasm_bindgen]
pub fn library_update_progress(database:JsValue,env:JsValue,id:JsValue,progress:JsValue,locator:JsValue)->Promise{cloud_host::start(async move{
 let store=store_at(&db(&database).await?,BOOKS,"readwrite")?;let completion=complete(&env,&read(&store,"transaction")?)?;
 let existing=request(&env,method(&store,"get",&[&id])).await?;if !truthy(&existing){return Ok(JsValue::NULL);}
 let previous=crate::host::num(&read(&existing,"progressUpdatedAt")?);let previous=if previous.is_finite(){previous}else{0.0};
 let time:JsValue=js_sys::Math::max(crate::host::num(&now()?),previous+1.0).into();let record=fields(&[&existing,&object(&[("progressFraction",progress),("locator",locator),("progressUpdatedAt",time.clone()),("progressDirty",JsValue::TRUE),("lastOpenedAt",time)])])?;
 request(&env,method(&store,"put",&[&record])).await?;wait(Ok(completion)).await?;Ok(record)
})}
#[wasm_bindgen]
pub fn library_remove_from_shelf(database:JsValue,env:JsValue,book:JsValue,options:JsValue)->Promise{cloud_host::start(async move{
 let removed_at=read(&options,"removedAt")?;let id=if book.is_string(){book.clone()}else{optional(&book,"id")?};if !truthy(&id){return Ok(JsValue::NULL);}
 let transaction=transaction(&db(&database).await?)?;let completion=complete(&env,&transaction)?;
 let store=method(&transaction,"objectStore",&[&s(BOOKS)])?;let removed=method(&transaction,"objectStore",&[&s(REMOVED)])?;
 let record=request(&env,method(&store,"get",&[&id])).await?;
 // `ifAbsent`: the caller saw no copy on this shelf (a removal another device made, or one already applied
 // here). A copy there now was added since, such as the user opening the book from Drive: leave it, resolve null.
 if truthy(&opts(&options,"ifAbsent",JsValue::FALSE)?)&&truthy(&record){wait(Ok(completion)).await?;return Ok(JsValue::NULL);}
 let previous=request(&env,method(&removed,"get",&[&id])).await?;
 let source=fields(&[&if book.is_object()&&!book.is_function(){book}else{Object::new().into()},&record,&object(&[("id",id.clone())])])?;
 // Keep an unconfirmed alias for a create that might finish after removal.
 // Only Drive discovery or a successful upload can publish its real file ID.
 let pending=optional(&record,"pendingDriveUpload")?;
 let reserved=optional(&pending,"id")?;
 if truthy(&reserved)&&optional(&pending,"revision")?==optional(&record,"contentRevision")?&&!truthy(&read(&source,"driveFileId")?){
  crate::host::set(&source,"pendingDriveUpload",&object(&[("id",reserved),("account",optional(&pending,"account")?)]))?;
 }else{
  crate::host::set(&source,"pendingDriveUpload",&JsValue::UNDEFINED)?;
 }
 let removal=removal_identity(&source,&previous)?;
 if removed_at.as_f64().is_some_and(|n|n.is_finite()&&n>0.0){crate::host::set(&removal,"removedAt",&removed_at)?;}
 method(&removed,"put",&[&removal])?;method(&store,"delete",&[&id])?;wait(Ok(completion)).await?;Ok(removal)
})}
#[wasm_bindgen]
pub fn library_remember_removed(database:JsValue,env:JsValue,book:JsValue,drive:JsValue,account:JsValue)->Promise{cloud_host::start(async move{
 let store=store_at(&db(&database).await?,REMOVED,"readwrite")?;let completion=complete(&env,&read(&store,"transaction")?)?;
 let previous=request(&env,method(&store,"get",&[&read(&book,"id")?])).await?;
 if truthy(&previous){let source=fields(&[&book,&object(&[("driveFileId",drive),("cloudAccountId",account)])])?;method(&store,"put",&[&removal_identity(&source,&previous)?])?;}
 wait(Ok(completion)).await?;Ok(JsValue::UNDEFINED)
})}
#[wasm_bindgen]
pub fn library_patch(database:JsValue,env:JsValue,id:JsValue,patch:JsValue,options:JsValue)->Promise{cloud_host::start(async move{
 let guard=read(&options,"ifCurrent")?;let store=store_at(&db(&database).await?,BOOKS,"readwrite")?;let completion=complete(&env,&read(&store,"transaction")?)?;
 let existing=request(&env,method(&store,"get",&[&id])).await?;if !truthy(&existing){return Ok(JsValue::NULL);}
 if truthy(&guard)&&!truthy(&call(&guard,"ifCurrent",&[&existing])?){wait(Ok(completion)).await?;return Ok(JsValue::NULL);}
 let before=read(&options,"readingPlacesBefore")?;
 let patch=if truthy(&before){
  let patch=fields(&[&patch])?;
  let edits=fields(&[&read(&existing,places::JOURNAL)?])?;
  let edits_at=crate::host::num(&read(&existing,places::EDIT_CLOCK)?).max(0.0)+1.0;
  let mut staged=false;
  for field in ["bookmarks","quotes"]{
   let after=read(&patch,field)?;
   if Array::is_array(&after){
    let local=places::apply_local(field,&read(&before,field)?,&after,&read(&existing,field)?)?;
    set(&patch,field,&local.values)?;
    if truthy(&read(&existing,"driveFileId")?)&&!local.changes.is_empty(){
     let at=crate::host::num(&now()?).max(edits_at).into();
     set(&edits,field,&places::append_pending(&read(&edits,field)?,local.changes,&at))?;
     set(&patch,places::EDIT_CLOCK,&at)?;
     staged=true;
    }
   }
  }
  if staged{set(&patch,places::JOURNAL,&edits)?;}
  patch
 }else{patch};
 let record=fields(&[&existing,&patch,&object(&[("id",id)])])?;request(&env,method(&store,"put",&[&record])).await?;wait(Ok(completion)).await?;Ok(record)
})}
#[wasm_bindgen]
pub fn library_set_cover(database:JsValue,env:JsValue,id:JsValue,cover:JsValue)->Promise{cloud_host::start(async move{
 let store=store_at(&db(&database).await?,BOOKS,"readwrite")?;let completion=complete(&env,&read(&store,"transaction")?)?;
 let existing=request(&env,method(&store,"get",&[&id])).await?;if !truthy(&existing){return Ok(JsValue::NULL);}
 let record=fields(&[&existing,&object(&[("cover",cover),("coverUpdatedAt",now()?)])])?;request(&env,method(&store,"put",&[&record])).await?;wait(Ok(completion)).await?;Ok(record)
})}

use wasm_bindgen::JsCast;
use js_sys::{Function,Reflect,Symbol};
use crate::host::boxed;
// Direct browser primitives avoid allocating property-name strings and
// looking up globals for every leaf in a complete library refresh.
#[wasm_bindgen]
extern "C" {
 #[wasm_bindgen(js_namespace=Object,js_name=is,catch)]fn same_identity(a:&JsValue,b:&JsValue)->Result<bool,JsValue>;
 #[wasm_bindgen(js_namespace=Object,js_name=keys,catch)]fn object_keys(value:&JsValue)->Result<Array,JsValue>;
 #[wasm_bindgen(js_namespace=Object,js_name=getPrototypeOf,catch)]fn prototype_of(value:&JsValue)->Result<JsValue,JsValue>;
 #[wasm_bindgen(js_namespace=Array,js_name=isArray,catch)]fn array_value(value:&JsValue)->Result<bool,JsValue>;
 #[wasm_bindgen(js_namespace=["Object","prototype","toString"],js_name=call,catch)]fn object_tag(value:&JsValue)->Result<JsValue,JsValue>;
}
fn blob_tag(value:&JsValue)->R<bool>{
 let result=object_tag(value)?;Ok(result==s("[object Blob]")||result==s("[object File]"))
}
fn date_instance(value:&JsValue,check:&Function)->R<bool>{Ok(truthy(&check.call1(&JsValue::UNDEFINED,value)?))}
struct CompareFrame{a:JsValue,b:JsValue,keys:Array,index:u32}
fn same_value(mut a:JsValue,mut b:JsValue,date:&Function)->R<bool>{
 let mut stack:Vec<CompareFrame>=Vec::new();
 'compare:loop{
  if !same_identity(&a,&b)?{
   if !truthy(&a)||!truthy(&b)||!a.is_object()||!b.is_object(){return Ok(false);}
   if blob_tag(&a)?||blob_tag(&b)?{
    if !(blob_tag(&a)?&&blob_tag(&b)?&&read(&a,"type")?==read(&b,"type")?&&read(&a,"size")?==read(&b,"size")?&&read(&a,"lastModified")?==read(&b,"lastModified")?){return Ok(false);}
   }else if date_instance(&a,date)?||date_instance(&b,date)?{
    if !(date_instance(&a,date)?&&date_instance(&b,date)?&&method(&a,"getTime",&[])?==method(&b,"getTime",&[])?){return Ok(false);}
   }else{
    let plain=if array_value(&a)?{array_value(&b)?}else{
     prototype_of(&a)?==read(&read(&global(),"Object")?,"prototype")?
      &&prototype_of(&b)?==read(&read(&global(),"Object")?,"prototype")?
    };
    if !plain{return Ok(false);}
    let keys=object_keys(&a)?;
    if keys.length()!=object_keys(&b)?.length(){return Ok(false);}
    // Clone cycles made the original recursive comparator exhaust its JS stack.
    // Detect the same unsupported pair without risking the smaller WASM stack.
    if stack.iter().any(|frame|frame.a==a&&frame.b==b){return Err(js_sys::RangeError::new("Maximum call stack size exceeded").into());}
    stack.push(CompareFrame{a,b,keys,index:0});
   }
  }
  loop{
   let Some(frame)=stack.last_mut()else{return Ok(true);};
   if frame.index>=frame.keys.length(){stack.pop();continue;}
   let key=frame.keys.get(frame.index);frame.index+=1;
   if !Reflect::has(&frame.b,&key)?{return Ok(false);}
   a=Reflect::get(&frame.a,&key)?;b=Reflect::get(&frame.b,&key)?;continue 'compare;
  }
 }
}
#[wasm_bindgen]
pub fn library_record_equal(next:JsValue,record:JsValue,index:JsValue,date:Function)->R<bool>{same_value(record,Reflect::get(&boxed(&next),&index)?,&date)}
#[wasm_bindgen]
pub fn library_same_records(previous:JsValue,next:JsValue,env:JsValue)->R<JsValue>{
 if read(&previous,"length")?!=read(&next,"length")?{return Ok(JsValue::FALSE);}
 let function=read(&previous,"every")?;let compare=callback(&env,"recordComparator",&[&next])?;
 function.dyn_ref::<Function>().ok_or_else(||js_sys::TypeError::new("every is not a function"))?.call1(&previous,&compare)
}
pub(crate) fn to_numeric(value:JsValue)->R<JsValue>{
 let mut primitive=value;
 if primitive.is_object()||primitive.is_function(){
  let hint=s("number");let key:JsValue=Symbol::to_primitive().into();let exotic=Reflect::get(&primitive,&key)?;
  if !absent(&exotic){
   let value=exotic.dyn_ref::<Function>().ok_or_else(||js_sys::TypeError::new("Symbol.toPrimitive is not a function"))?.call1(&primitive,&hint)?;
   if value.is_object()||value.is_function(){return Err(js_sys::TypeError::new("Cannot convert object to primitive value").into());}primitive=value;
  }else{
   let object=primitive.clone();let mut result=None;
   for key in ["valueOf","toString"]{
    let value=read(&object,key)?;
    if let Some(function)=value.dyn_ref::<Function>(){
     let value=function.call0(&object)?;if !value.is_object()&&!value.is_function(){result=Some(value);break;}
    }
   }
   primitive=result.ok_or_else(||js_sys::TypeError::new("Cannot convert object to primitive value"))?;
  }
 }
 if primitive.is_bigint(){Ok(primitive)}else{call(&read(&global(),"Number")?,"Number",&[&primitive])}
}
#[wasm_bindgen]
pub fn library_recent_order(a:JsValue,b:JsValue)->R<JsValue>{
 let right=read(&b,"lastOpenedAt")?;let left=read(&a,"lastOpenedAt")?;
 let right=to_numeric(right)?;let left=to_numeric(left)?;
 match(right.is_bigint(),left.is_bigint()){
  (true,true)=>Ok((right.unchecked_into::<js_sys::BigInt>()-left.unchecked_into::<js_sys::BigInt>()).into()),
  (false,false)=>Ok(JsValue::from_f64(crate::host::num(&right)-crate::host::num(&left))),
  _=>Err(js_sys::TypeError::new("Cannot mix BigInt and other types, use explicit conversions").into())
 }
}
#[wasm_bindgen]
pub fn library_recent_first(records:JsValue,env:JsValue)->R<JsValue>{
 let function=read(&records,"sort")?;let compare=callback(&env,"recentComparator",&[])?;
 function.dyn_ref::<Function>().ok_or_else(||js_sys::TypeError::new("sort is not a function"))?.call1(&records,&compare)
}
/// Every removal mark (`removed-books`), as stored.
#[wasm_bindgen]
pub fn library_list_removed(database:JsValue,env:JsValue)->Promise{cloud_host::start(async move{
 let store=store_at(&db(&database).await?,REMOVED,"readonly")?;
 request(&env,method(&store,"getAll",&[])).await
})}
/// Deletes one book record (its removal marks stay).
#[wasm_bindgen]
pub fn library_remove(database:JsValue,env:JsValue,id:JsValue)->Promise{cloud_host::start(async move{
 let store=store_at(&db(&database).await?,BOOKS,"readwrite")?;
 request(&env,method(&store,"delete",&[&id])).await?;Ok(JsValue::UNDEFINED)
})}
/// Empties the books and their removal marks in one transaction, resolved once it has committed.
#[wasm_bindgen]
pub fn library_clear(database:JsValue,env:JsValue)->Promise{cloud_host::start(async move{
 let transaction=transaction(&db(&database).await?)?;let completion=complete(&env,&transaction)?;
 method(&method(&transaction,"objectStore",&[&s(BOOKS)])?,"clear",&[])?;
 method(&method(&transaction,"objectStore",&[&s(REMOVED)])?,"clear",&[])?;
 wait(Ok(completion)).await?;Ok(JsValue::UNDEFINED)
})}

// ---- IndexedDB request and transaction promises ----
use std::cell::{Cell,RefCell};
use wasm_bindgen::closure::Closure;
type Handler=Closure<dyn FnMut(JsValue)>;
thread_local!{
 static HANDLERS:RefCell<Vec<(u64,Handler)>>=const{RefCell::new(Vec::new())};
 static NEXT:Cell<u64>=const{Cell::new(0)};
 static IGNORE:Handler=Closure::new(|_:JsValue|{});
}
/// Event handlers live here until their request or transaction settles; a handler may release
/// itself (wasm-bindgen defers dropping the running closure).
pub(crate) fn handler(body:impl FnMut(JsValue)+'static)->(u64,JsValue){
 let key=NEXT.with(|next|{next.set(next.get()+1);next.get()});
 let closure:Handler=Closure::wrap(Box::new(body) as Box<dyn FnMut(JsValue)>);let function=closure.as_ref().clone();
 HANDLERS.with(|live|live.borrow_mut().push((key,closure)));(key,function)
}
pub(crate) fn release_now(keys:&[u64]){
 let found:Vec<(u64,Handler)>=HANDLERS.with(|live|{let mut live=live.borrow_mut();let mut found=Vec::new();let mut index=0;
  while index<live.len(){if keys.contains(&live[index].0){found.push(live.remove(index));}else{index+=1;}}found});drop(found);
}
fn settle_with(target:&JsValue,key:&str,done:&Function){
 match read(target,key){Ok(value)=>{let _=done.call1(&JsValue::UNDEFINED,&value);}Err(error)=>wasm_bindgen::throw_val(error)}
}
/// `new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result);
/// request.onerror = () => reject(request.error) })`.
pub fn idb_request(request:&JsValue)->R<Promise>{
 Ok(Promise::new(&mut|resolve:Function,reject:Function|{
  let keys=Rc::new(Cell::new([0u64;2]));
  let (target,ks)=(request.clone(),keys.clone());
  let (ok,success)=handler(move|_|{release_now(&ks.get());settle_with(&target,"result",&resolve);});
  let (target,ks,fail)=(request.clone(),keys.clone(),reject.clone());
  let (err,failure)=handler(move|_|{release_now(&ks.get());settle_with(&target,"error",&fail);});
  keys.set([ok,err]);
  if let Err(error)=crate::host::set(request,"onsuccess",&success).and_then(|_|crate::host::set(request,"onerror",&failure)){
   release_now(&[ok,err]);let _=reject.call1(&JsValue::UNDEFINED,&error);
  }
 }))
}
/// The completion of a readwrite transaction: resolves on `complete`, rejects with its error on
/// `error` or `abort` (a generic error when an abort has none). Its rejection is also observed
/// here, so a failed request that rejects first leaves no unhandled second rejection.
pub fn idb_committed(transaction:&JsValue)->R<Promise>{
 let completion=Promise::new(&mut|resolve:Function,reject:Function|{
  let keys=Rc::new(Cell::new([0u64;3]));
  let ks=keys.clone();
  let (done,complete)=handler(move|_|{release_now(&ks.get());let _=resolve.call0(&JsValue::UNDEFINED);});
  let (target,ks,fail)=(transaction.clone(),keys.clone(),reject.clone());
  let (aborted,abort)=handler(move|_|{release_now(&ks.get());
   match read(&target,"error"){
    Ok(error)=>{let error=if truthy(&error){error}else{js_sys::Error::new("No se pudo guardar la biblioteca.").into()};let _=fail.call1(&JsValue::UNDEFINED,&error);}
    Err(error)=>wasm_bindgen::throw_val(error)
   }
  });
  let (target,fail)=(transaction.clone(),reject.clone());
  let (failed,error)=handler(move|_|settle_with(&target,"error",&fail));
  keys.set([done,aborted,failed]);
  let set=|key:&str,value:&JsValue|crate::host::set(transaction,key,value);
  if let Err(problem)=set("oncomplete",&complete).and_then(|_|set("onabort",&abort)).and_then(|_|set("onerror",&error)){
   release_now(&[done,aborted,failed]);let _=reject.call1(&JsValue::UNDEFINED,&problem);
  }
 });
 IGNORE.with(|ignore|{let _=completion.catch(ignore);});
 Ok(completion)
}
use std::rc::Rc;
