//! Per-place clocks carried alongside the legacy array. Only an observed
//! removal generates a tombstone. No quote text or label survives deletion.
use super::{get, json, newer, object, set, Array, BTreeMap, JsValue};
use crate::reading_place_delta::key;

const CLOCKS: &str = "placeClocks";
type Items = BTreeMap<String, Item>;

#[derive(Clone)]
struct Item {
    value: Option<JsValue>,
    stamp: JsValue,
}

pub(super) fn handles(field: &str) -> bool {
    matches!(field, "bookmarks" | "quotes")
}

// Do not collapse ambiguous duplicate identities or rewrite invalid legacy data.
fn decode(field: &str, entry: &JsValue) -> Option<Items> {
    let mut items = Items::new();
    if !entry.is_truthy() { return Some(items); }
    let values = get(entry, "value");
    if !Array::is_array(&values) { return None; }
    for value in Array::from(&values).iter() {
        let id = key(field, &value)?;
        let item = Item { value: Some(value), stamp: entry.clone() };
        if items.insert(id, item).is_some() { return None; }
    }
    let clocks = get(entry, CLOCKS);
    if !Array::is_array(&clocks) { return Some(items); }
    for stamp in Array::from(&clocks).iter() {
        let id = get(&stamp, "key").as_string()?;
        if !get(&stamp, "at").as_f64()?.is_finite() || !get(&stamp,"device").is_string() || newer(&stamp,entry) {
            return None;
        }
        if get(&stamp, "deleted") == JsValue::TRUE {
            if items.insert(id, Item { value: None, stamp }).is_some() { return None; }
        } else {
            items.get_mut(&id)?.stamp = stamp;
        }
    }
    Some(items)
}

fn encode(entry: &JsValue, items: &Items, values: JsValue) -> JsValue {
    let clocks = Array::new();
    for (id, item) in items {
        let stamp = object(&[
            ("key", id.as_str().into()), ("at", get(&item.stamp,"at")),
            ("device",get(&item.stamp,"device")),
        ]);
        if item.value.is_none() { set(&stamp,"deleted",&JsValue::TRUE); }
        clocks.push(&stamp);
    }
    object(&[("value",values), ("at",get(entry,"at")), ("device",get(entry,"device")), (CLOCKS,clocks.into())])
}

pub(super) fn edited(field: &str, old: &JsValue, next: &JsValue) -> Option<JsValue> {
    if !handles(field) || old == next { return None; }
    let mut items = decode(field, next)?;
    for (id, previous) in decode(field, old)? {
        if let Some(item) = items.get_mut(&id) {
            if let Some(value) = previous.value {
                if json(&value).ok()? == json(item.value.as_ref()?).ok()? { item.stamp = previous.stamp; }
            }
        } else {
            let stamp = if previous.value.is_none() { previous.stamp } else { next.clone() };
            items.insert(id, Item { value: None, stamp });
        }
    }
    // Never-used lists have no history. Keep their original wire shape.
    // A real deletion leaves a nonempty map of tombstones even for value=[].
    if items.is_empty() { return None; }
    Some(encode(next, &items, get(next,"value")))
}

pub(super) fn merge(field: &str, a: &JsValue, b: &JsValue) -> Option<JsValue> {
    if !handles(field) || !a.is_truthy() || !b.is_truthy() { return None; }
    // Two old clients have no per-item removal history. Keep their old contract.
    if !Array::is_array(&get(a,CLOCKS)) && !Array::is_array(&get(b,CLOCKS)) { return None; }
    let (lead, other) = if newer(b,a) { (b,a) } else { (a,b) };
    let mut items = decode(field, lead)?;
    let mut changed = false;
    for (id, item) in decode(field, other)? {
        if items.get(&id).is_some_and(|present| !newer(&item.stamp,&present.stamp)) { continue; }
        items.insert(id,item);
        changed = true;
    }
    if !changed { return Some(lead.clone()); }
    Some(encode(lead, &items, visible_values(&items)))
}

fn visible_values(items: &Items) -> JsValue {
    let mut visible: Vec<_> = items.iter().filter(|(_,item)| item.value.is_some()).collect();
    visible.sort_by(|(ka,a),(kb,b)| {
        if newer(&a.stamp,&b.stamp) { std::cmp::Ordering::Less }
        else if newer(&b.stamp,&a.stamp) { std::cmp::Ordering::Greater }
        else { ka.cmp(kb) }
    });
    let values = Array::new();
    for (_,item) in visible { if let Some(value) = &item.value { values.push(value); } }
    values.into()
}

/// A local IDB transaction can finish before its room-capture callback runs.
/// Replay the observed item changes over the incoming registers in that gap.
pub(super) fn journal(field: &str, before: &JsValue, local: &JsValue, rows: &JsValue, device: &JsValue) -> Option<JsValue> {
    if !handles(field) || !Array::is_array(rows) || Array::from(rows).length() == 0 { return None; }
    let mut lead = if before.is_truthy() { before.clone() } else {
        object(&[("value", local.clone()), ("at", 0.into()), ("device", device.clone())])
    };
    let mut items = decode(field, &lead)?;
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
    Some(if changed { encode(&lead, &items, visible_values(&items)) } else { lead })
}
