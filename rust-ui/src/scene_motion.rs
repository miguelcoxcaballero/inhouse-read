//! The scene's pixel/physical-coordinate bridge. Transport and interpolation
//! remain in their existing room controllers; this arena owns only presentation.
use wasm_bindgen::prelude::*;
use js_sys::Array;
use crate::room_motion::{RustRoomMotion,RustRoomTransition};

#[wasm_bindgen]
pub struct RustSceneMotionFrame {
 keys:Vec<Option<String>>, ids:Vec<u32>, shelves:Vec<f64>, rows:Vec<f64>,
 input:Box<[f64;10]>, output:Box<[f64;25]>,
 frame_now:u64, frame_arranging:bool, remote_active:bool, transition_active:bool,
 pub(super) parallel_moves:bool,
}
#[wasm_bindgen]
impl RustSceneMotionFrame {
 #[wasm_bindgen(constructor)]
 pub fn new()->Self{Self{keys:Vec::new(),ids:Vec::new(),shelves:Vec::new(),rows:Vec::new(),input:Box::new([0.0;10]),output:Box::new([0.0;25]),frame_now:u64::MAX,frame_arranging:false,remote_active:false,transition_active:false,parallel_moves:false}}
 #[wasm_bindgen(js_name=setParallelMoves)]
 pub fn set_parallel_moves(&mut self,enabled:bool){self.parallel_moves=enabled;self.frame_now=u64::MAX;}
 pub fn register(&mut self,keys:&Array,shelves:&[f64]){
  self.keys=keys.iter().map(|key|key.as_string().filter(|key|!key.is_empty())).collect();
  self.shelves.clear();self.shelves.extend_from_slice(shelves);
 }
 /// The host's number for each registered key (0 for an entry without one): the same key has
 /// the same number in every layout, so what the scene remembers per key survives a reorder.
 pub fn identify(&mut self,ids:&[u32]){self.ids.clear();self.ids.extend_from_slice(ids);}
 pub fn resize_rows(&mut self,count:usize){self.rows.resize(count*3,0.0);}
 // The bays and the two numbers a layout fixes, told once per layout instead of written through
 // views in every frame (scene-motion-frame.js `prepare`, 1.8.1): `packed` is the host's shelves,
 // seven numbers each (bookshelf-scene.js `packRows`), of which a bay keeps `left || 0` and
 // `bottom || 0`; then the cabinet's width and the pixels per metre.
 pub fn bays(&mut self,packed:&[f64],width:f64,ppm:f64){
  let or_zero=|value:f64|if value.is_nan()||value==0.0{0.0}else{value};
  self.rows.clear();
  for row in packed.chunks_exact(7){self.rows.extend_from_slice(&[1.0,or_zero(row[2]),or_zero(row[1])]);}
  self.input[8]=width;self.input[9]=ppm;
 }
 pub fn memory(&self)->JsValue{wasm_bindgen::memory()}
 pub fn input_ptr(&self)->usize{self.input.as_ptr() as usize}
 pub fn output_ptr(&self)->usize{self.output.as_ptr() as usize}
 pub fn rows_ptr(&self)->usize{self.rows.as_ptr() as usize}
 /// Input: pixel position, quaternion, scale, cabinet width and pixels/metre.
 /// Output: nine local physical fields, eight remote pixel fields and eight
 /// checkpoint pixel fields. Flags preserve the host's original update order.
 pub fn sample(&mut self,index:usize,motion:&RustRoomMotion,transition:&mut RustRoomTransition,now:f64,arranging:bool)->u32{
  let mut pose=[0.0;8];pose.copy_from_slice(&self.input[..8]);
  let mut output=*self.output;
  let flags=self.sample_pose(index,pose,motion,transition,now,arranging,&mut output);
  *self.output=output;flags
 }
}
impl RustSceneMotionFrame {
 /// One entry's sample from its pose `[x, y, z, quaternion, scale]` in pixels, into `output`
 /// (only the slots its flags name are written). The whole-scene frame calls this per entry
 /// in the same order the host called `sample`.
 #[allow(clippy::too_many_arguments)]
 pub(super) fn sample_pose(&mut self,index:usize,mut pose:[f64;8],motion:&RustRoomMotion,transition:&mut RustRoomTransition,now:f64,arranging:bool,output:&mut [f64;25])->u32{
  let Some(key)=self.keys.get(index).and_then(|key|key.as_ref())else{return 0;};
  if index==0||self.frame_now!=now.to_bits()||!self.parallel_moves&&self.frame_arranging!=arranging{
   self.frame_now=now.to_bits();self.frame_arranging=arranging;
   self.remote_active=(self.parallel_moves||!arranging)&&(now.is_nan()||motion.active(now));
   self.transition_active=transition.moving(now);
  }
  let shelf=self.shelves.get(index).copied().unwrap_or(0.0);
  let (width,ppm)=(self.input[8],self.input[9]);
  let mut flags=0;
  if let Some(bay)=self.row(shelf).or_else(||self.row(0.0)){
   output[0]=shelf;
   output[1]=(pose[0]+width/2.0-bay[0])/ppm;
   output[2]=(pose[1]+bay[1])/ppm;output[3]=pose[2]/ppm;
   output[4..9].copy_from_slice(&pose[3..8]);flags|=1;
   let mut remote=[0.0;9];
   if !arranging&&self.remote_active&&motion.pose(key,now,&mut remote){
    if let Some(bay)=self.row(remote[0]){
     pose[0]=bay[0]-width/2.0+remote[1]*ppm;
     pose[1]=-bay[1]+remote[2]*ppm;pose[2]=remote[3]*ppm;
     pose[3..8].copy_from_slice(&remote[4..9]);
     output[9..17].copy_from_slice(&pose);flags|=2;
    }
   }
  }
  let target=[(pose[0]+width/2.0)/ppm,pose[1]/ppm,pose[2]/ppm,pose[3],pose[4],pose[5],pose[6],pose[7]];
  let mut bridge=[0.0;8];
  if self.transition_active&&transition.pose(key,&target,now,&mut bridge){
   output[17]=bridge[0]*ppm-width/2.0;output[18]=bridge[1]*ppm;output[19]=bridge[2]*ppm;
   output[20..25].copy_from_slice(&bridge[3..8]);flags|=4;
  }
  flags
 }
}
impl RustSceneMotionFrame {
 /// The number of the key registered for this entry, 0 without one.
 pub(super) fn id(&self,index:usize)->u32{self.ids.get(index).copied().unwrap_or(0)}
 fn row(&self,index:f64)->Option<[f64;2]>{
  if !index.is_finite()||index<0.0||index.fract()!=0.0{return None;}
  let at=(index as usize).checked_mul(3)?;
  let row=self.rows.get(at..at.checked_add(3)?)?;
  if row[0]==0.0{None}else{Some([row[1],row[2]])}
 }
}
