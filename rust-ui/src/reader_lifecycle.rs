//! Book preparation and reader lifecycle. Effects before the first await stay
//! synchronous; browser records, engines and book bytes retain their identity.
use wasm_bindgen::{prelude::*,JsCast};
use wasm_bindgen_futures::{future_to_promise,JsFuture};
use js_sys::{Array,Function,JsString,Promise};
use web_sys::{Element,HtmlElement,FocusOptions};
use crate::reader_actions::{get,set,call,one,invoke};
#[wasm_bindgen]
extern "C"{
 #[wasm_bindgen(catch,js_name=String)]fn string(value:&JsValue)->Result<JsString,JsValue>;
 #[wasm_bindgen(catch,js_namespace=Object,js_name=assign)]fn assign(target:&JsValue,source:&JsValue)->Result<JsValue,JsValue>;
}
fn absent(value:&JsValue)->bool{value.is_null()||value.is_undefined()}
fn optional(host:&JsValue,name:&str)->Result<(),JsValue>{
 if absent(host){return Ok(());}let method=get(host,name)?;
 if !absent(&method){method.dyn_into::<Function>().map_err(|_|JsValue::from(js_sys::TypeError::new("Reader method is not callable")))?.call0(host)?;}Ok(())
}
fn describe(host:&JsValue,record:&JsValue,mini:bool)->Result<(),JsValue>{
 let values=crate::reader_labels::reader_description(record)?;
 values.push(&mini.into());invoke(&get(host,"view")?,"setDocumentInfo",&values)?;Ok(())
}
fn observed_places(bookmarks:&JsValue,quotes:&JsValue)->JsValue{
 crate::cloud_host::object(&[("bookmarks",Array::from(bookmarks).into()),("quotes",Array::from(quotes).into())])
}
#[wasm_bindgen]
pub fn reader_refresh_names(host:JsValue,id:JsValue,fields:JsValue)->Result<(),JsValue>{
 let book=get(&host,"book")?;
 if !book.is_truthy()||string(&get(&book,"id")?)?!=string(&id)?{return Ok(());}
 assign(&get(&host,"book")?,&fields)?;
 describe(&host,&get(&host,"book")?,true)
}
#[wasm_bindgen]
pub fn reader_open(host:JsValue,record:JsValue,clean_places:Function,clean_quotes:Function)->Result<Promise,JsValue>{
 call(&host,"cancelNavigation")?;set(&host,"book",&record)?;
 set(&host,"history",&clean_places.call1(&JsValue::UNDEFINED,&get(&record,"readingHistory")?)?)?;
 set(&host,"bookmarks",&clean_places.call2(&JsValue::UNDEFINED,&get(&record,"bookmarks")?,&100.into())?)?;
 set(&host,"quotes",&clean_quotes.call1(&JsValue::UNDEFINED,&get(&record,"quotes")?)?)?;
 let observed=observed_places(&get(&host,"bookmarks")?,&get(&host,"quotes")?);
 set(&host,"placeWrites",&crate::cloud_host::object(&[("observed",observed)]))?;
 describe(&host,&record,false)?;
 let format=get(&get(&host,"reader")?,"format")?;
 let pdf=!absent(&format)&&get(&format,"engine")?==JsValue::from_str("pdf");
 let count=get(&get(&host,"reader")?,"pageCount")?;let count=if count.is_truthy(){count}else{1.into()};
 invoke(&get(&host,"view")?,"configureFormat",&Array::of2(&pdf.into(),&count))?;
 // Plain reading must not load a neural model or synthesize a preview.
 // Opening the audio panel / pressing Play owns voice preparation instead.
 call(&host,"renderPlaces")?;call(&host,"renderToc")?;
 let pending=Promise::resolve(&call(&host,"applyPreferences")?);
 Ok(future_to_promise(async move{
  JsFuture::from(pending).await?;call(&host,"relocate")?;
  let quotes:Array=get(&host,"quotes")?.unchecked_into();for quote in quotes.iter(){one(&get(&host,"reader")?,"addQuoteAnnotation",&quote)?;}
  Ok(JsValue::UNDEFINED)
 }))
}

pub fn reader_refresh_places(host:JsValue,id:JsValue,load_latest:Function)->Promise{
 crate::eager::eager(async move{
  let book=get(&host,"book")?;
  let state=get(&host,"placeWrites")?;
  if !book.is_truthy()||get(&book,"id")?!=id||!state.is_truthy(){return Ok(JsValue::UNDEFINED);}
  let request:JsValue=js_sys::Object::new().into();
  set(&state,"refresh",&request)?;
  let pending=get(&state,"pending")?;
  crate::eager::settled(pending.clone()).await?;
  let current=||->Result<bool,JsValue>{
   Ok(get(&host,"book")?==book&&get(&host,"placeWrites")?==state&&get(&state,"refresh")?==request&&get(&state,"pending")?==pending)
  };
  if !current()?{return Ok(JsValue::UNDEFINED);}
  let record=crate::eager::settled(load_latest.call1(&JsValue::UNDEFINED,&id)?).await?;
  if !record.is_truthy()||!current()?{return Ok(JsValue::UNDEFINED);}
  let bookmarks=crate::record_normalization::record_clean_places(get(&record,"bookmarks")?,100.into(),false)?;
  let quotes=crate::record_normalization::record_clean_places(get(&record,"quotes")?,200.into(),true)?;
  let (shown_marks,shown_quotes)=(get(&host,"bookmarks")?,get(&host,"quotes")?);
  let json=crate::cloud_host::json;
  if json(&bookmarks)?==json(&shown_marks)?&&json(&quotes)?==json(&shown_quotes)?{return Ok(JsValue::UNDEFINED);}
  let reader=get(&host,"reader")?;
  let shown=crate::reading_place_delta::items("quotes",&shown_quotes);
  let fresh=crate::reading_place_delta::items("quotes",&quotes);
  for (id,quote) in &shown{
   if fresh.get(id).is_none_or(|next|json(quote).ok()!=json(next).ok()){one(&reader,"removeQuoteAnnotation",quote)?;}
  }
  for (id,quote) in &fresh{
   if shown.get(id).is_none_or(|prior|json(quote).ok()!=json(prior).ok()){one(&reader,"addQuoteAnnotation",quote)?;}
  }
  set(&host,"bookmarks",&bookmarks)?;
  set(&host,"quotes",&quotes)?;
  set(&state,"observed",&observed_places(&bookmarks,&quotes))?;
  call(&host,"renderPlaces")?;
  Ok(JsValue::UNDEFINED)
 })
}
#[wasm_bindgen]
pub fn reader_close_voice(host:JsValue,engine:Function)->Result<(),JsValue>{
 optional(&get(&host,"neuralPicker")?,"cancelWarm")?;call(&get(&host,"voice")?,"stop")?;
 let _=engine.call0(&JsValue::UNDEFINED).and_then(|engine|optional(&engine,"release"));Ok(())
}
#[wasm_bindgen]
pub fn reader_reset(host:JsValue)->Result<(),JsValue>{
 optional(&get(&host,"neuralPicker")?,"cancelWarm")?;call(&host,"cancelNavigation")?;
 call(&get(&host,"voice")?,"stop")?;set(&host,"keepSearchHits",&JsValue::FALSE)?;call(&host,"endSearch")?;
 call(&get(&host,"panel")?,"close")?;set(&host,"book",&JsValue::NULL)?;
 set(&host,"placeWrites",&JsValue::NULL)?;
 set(&get(&host,"returnButton")?,"hidden",&JsValue::TRUE)?;call(&host,"syncReturnLayout")?;
 let screen:Element=get(&host,"screen")?.dyn_into()?;screen.class_list().remove_1("reader-kids-mode")?;
 let panel:Element=get(&host,"panel")?.dyn_into()?;let kids=panel.query_selector("[data-kids]")?.ok_or_else(||JsValue::from_str("Missing kids control"))?;
 kids.set_attribute("aria-pressed","false")?;kids.set_attribute("aria-label","Activar modo infantil")?;Ok(())
}
#[wasm_bindgen]
pub fn reader_show(host:JsValue,tab:JsValue)->Result<(),JsValue>{
 let screen:Element=get(&host,"screen")?.dyn_into()?;
 if screen.get_attribute("aria-busy").as_deref()==Some("true"){return Ok(());}
 one(&host,"showTab",&tab)?;
 if tab==JsValue::from_str("audio"){call(&host,"populateVoices")?;call(&get(&host,"neuralPicker")?,"refresh")?;}
 let panel=get(&host,"panel")?;if !get(&panel,"open")?.is_truthy(){call(&panel,"showModal")?;}
 call(&host,"updateMiniPlayer")?;call(&host,"resizePanel")?;
 let panel:Element=get(&host,"panel")?.dyn_into()?;let button=panel.query_selector("[data-close]")?.ok_or_else(||JsValue::from_str("Missing close control"))?;
 let options=FocusOptions::new();options.set_prevent_scroll(true);button.unchecked_ref::<HtmlElement>().focus_with_options(&options)?;Ok(())
}
