//! Clocks for items in a shared list or room. Only an observed removal
//! generates a tombstone. A tombstone contains no quote text or physical pose.
use super::{get, json, newer, object, set, Array, BTreeMap, JsValue};
use crate::{reading_place_delta, room_physics_sync::KEY as ROOM};

type Items = BTreeMap<String, Item>;

#[derive(Clone)]
struct Item {
    value: Option<JsValue>,
    stamp: JsValue,
}

struct Decoded {
    items: Items,
    room: Option<Array>,
}

pub(super) fn handles(field: &str) -> bool {
    matches!(field, "bookmarks" | "quotes" | ROOM)
}

fn clocks(field: &str) -> &'static str {
    if field == ROOM { "poseClocks" } else { "placeClocks" }
}

fn room_key(value: &JsValue) -> Option<String> {
    let key = value.as_string()?;
    (!key.is_empty() && (key.is_ascii() || JsValue::from_str(&key) == *value)).then_some(key)
}

fn key(field: &str, value: &JsValue) -> Option<String> {
    if field != ROOM { return reading_place_delta::key(field, value); }
    if !Array::is_array(value) { return None; }
    let row = Array::from(value);
    if ![8, 9].contains(&row.length()) || !(5..8).all(|i| row.get(i).as_f64().is_some_and(f64::is_finite)) { return None; }
    for (column, size) in [(2, 4), (3, 3), (4, 4)] {
        if !Array::is_array(&row.get(column)) { return None; }
        let vector = Array::from(&row.get(column));
        if vector.length() != size || vector.iter().any(|v| !v.as_f64().is_some_and(f64::is_finite)) { return None; }
    }
    room_key(&row.get(0))
}

fn room_value(value: &JsValue) -> Option<Array> {
    let root = js_sys::JSON::parse(&value.as_string()?).ok()?;
    if !Array::is_array(&root) { return None; }
    let root = Array::from(&root);
    if root.length() != 3 || root.get(0).as_f64() != Some(2.0) || !Array::is_array(&root.get(1)) { return None; }
    let layout = Array::from(&root.get(1));
    (layout.length() == 2 && layout.get(0).as_f64() == Some(20261018.0)
        && matches!(layout.get(1).as_f64(), Some(0.0 | 1.0))).then_some(root)
}

fn compatible(a: &Decoded, b: &Decoded) -> bool {
    match (&a.room, &b.room) {
        (Some(a), Some(b)) => Array::from(&a.get(1)).get(1) == Array::from(&b.get(1)).get(1),
        _ => true,
    }
}

fn physical_row(value: &JsValue) -> JsValue {
    let row = Array::from(value);
    let anchor = Array::from(&row.get(2));
    anchor.set(0, 0.into()); anchor.set(1, 0.into());
    row.set(2, anchor.into());
    row.into()
}

// Do not collapse ambiguous duplicate identities or rewrite invalid legacy data.
fn decode(field: &str, entry: &JsValue) -> Option<Decoded> {
    let mut items = Items::new();
    if !entry.is_truthy() { return Some(Decoded { items, room:None }); }
    let values = get(entry, "value");
    let (values, room) = if field == ROOM {
        let room = room_value(&values)?;
        (room.get(2), Some(room))
    } else { (values, None) };
    if !Array::is_array(&values) { return None; }
    if field == ROOM && Array::from(&values).length() > 10000 { return None; }
    for value in Array::from(&values).iter() {
        let id = key(field, &value)?;
        let item = Item { value: Some(value), stamp: entry.clone() };
        if items.insert(id, item).is_some() { return None; }
    }
    let clocks = get(entry, clocks(field));
    if !Array::is_array(&clocks) { return Some(Decoded { items, room }); }
    for stamp in Array::from(&clocks).iter() {
        let value = get(&stamp, "key");
        let id = if field == ROOM { room_key(&value)? } else { value.as_string()? };
        if !get(&stamp, "at").as_f64()?.is_finite() || !get(&stamp,"device").is_string() || newer(&stamp,entry) {
            return None;
        }
        if get(&stamp, "deleted") == JsValue::TRUE {
            if items.insert(id, Item { value: None, stamp }).is_some() { return None; }
        } else {
            items.get_mut(&id)?.stamp = stamp;
        }
    }
    Some(Decoded { items, room })
}

fn encode(field: &str, entry: &JsValue, items: &Items, values: JsValue) -> JsValue {
    let clocks = Array::new();
    for (id, item) in items {
        let stamp = object(&[
            ("key", id.as_str().into()), ("at", get(&item.stamp,"at")),
            ("device",get(&item.stamp,"device")),
        ]);
        if item.value.is_none() { set(&stamp,"deleted",&JsValue::TRUE); }
        clocks.push(&stamp);
    }
    object(&[("value",values), ("at",get(entry,"at")), ("device",get(entry,"device")), (self::clocks(field),clocks.into())])
}

pub(super) fn edited(field: &str, old: &JsValue, next: &JsValue) -> Option<JsValue> {
    if !handles(field) || old == next { return None; }
    let next_items = decode(field, next)?;
    let old_items = decode(field, old)?;
    if !compatible(&next_items, &old_items) { return None; }
    let mut items = next_items.items;
    for (id, previous) in old_items.items {
        if let Some(item) = items.get_mut(&id) {
            if let Some(value) = previous.value {
                let current = item.value.as_ref()?;
                let unchanged = if field == ROOM {
                    json(&physical_row(&value)).ok()? == json(&physical_row(current)).ok()?
                } else { json(&value).ok()? == json(current).ok()? };
                if unchanged { item.stamp = previous.stamp; }
            }
        } else {
            let stamp = if previous.value.is_none() { previous.stamp } else { next.clone() };
            items.insert(id, Item { value: None, stamp });
        }
    }
    // Never-used lists have no history. Keep their original wire shape.
    // A real deletion leaves a nonempty map of tombstones even for value=[].
    if items.is_empty() { return None; }
    Some(encode(field, next, &items, get(next,"value")))
}

pub(super) fn merge(field: &str, a: &JsValue, b: &JsValue) -> Option<JsValue> {
    if !handles(field) || !a.is_truthy() || !b.is_truthy() { return None; }
    // Two old clients have no per-item removal history. Keep their old contract.
    let clocks = clocks(field);
    if !Array::is_array(&get(a,clocks)) && !Array::is_array(&get(b,clocks)) { return None; }
    if a == b { return Some(a.clone()); }
    let (lead, other) = if newer(b,a) { (b,a) } else { (a,b) };
    let leading = decode(field, lead)?;
    let trailing = decode(field, other)?;
    if !compatible(&leading, &trailing) { return None; }
    let mut items = leading.items;
    let mut changed = false;
    for (id, item) in trailing.items {
        if items.get(&id).is_some_and(|present| !newer(&item.stamp,&present.stamp)) { continue; }
        items.insert(id,item);
        changed = true;
    }
    if !changed { return Some(lead.clone()); }
    let values = visible_values(field, &items);
    let values = if let Some(room) = leading.room {
        room.set(2, values.into());
        json(&room.into()).ok()?.into()
    } else { values.into() };
    Some(encode(field, lead, &items, values))
}

fn visible_values(field: &str, items: &Items) -> Array {
    let mut visible: Vec<_> = items.iter().filter(|(_,item)| item.value.is_some()).collect();
    if field == ROOM {
        visible.sort_by(|(a,_),(b,_)|a.encode_utf16().cmp(b.encode_utf16()));
    } else { visible.sort_by(|(ka,a),(kb,b)| {
        if newer(&a.stamp,&b.stamp) { std::cmp::Ordering::Less }
        else if newer(&b.stamp,&a.stamp) { std::cmp::Ordering::Greater }
        else { ka.cmp(kb) }
    }); }
    let values = Array::new();
    for (_,item) in visible { if let Some(value) = &item.value { values.push(value); } }
    values
}

/// A local IDB transaction can finish before its room-capture callback runs.
/// Replay the observed item changes over the incoming registers in that gap.
pub(super) fn journal(field: &str, before: &JsValue, local: &JsValue, rows: &JsValue, device: &JsValue) -> Option<JsValue> {
    if field == ROOM || !handles(field) || !Array::is_array(rows) || Array::from(rows).length() == 0 { return None; }
    let mut lead = if before.is_truthy() { before.clone() } else {
        object(&[("value", local.clone()), ("at", 0.into()), ("device", device.clone())])
    };
    let mut items = decode(field, &lead)?.items;
    let mut changed = false;
    for row in Array::from(rows).iter() {
        let row = Array::from(&row);
        let id = row.get(0).as_string()?;
        let at = row.get(1);
        if !at.as_f64().is_some_and(f64::is_finite) { return None; }
        let value = row.get(2);
        if !value.is_null() && key(field,&value).as_deref() != Some(&id) { return None; }
        let stamp = object(&[("at", at), ("device", device.clone())]);
        if items.get(&id).is_some_and(|present| !newer(&stamp, &present.stamp)) { continue; }
        if newer(&stamp, &lead) { lead = stamp.clone(); }
        items.insert(id, Item { value: (!value.is_null()).then_some(value), stamp });
        changed = true;
    }
    Some(if changed { encode(field, &lead, &items, visible_values(field, &items).into()) } else { lead })
}
