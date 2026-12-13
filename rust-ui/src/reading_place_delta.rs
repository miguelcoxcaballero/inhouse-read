//! Stable identity and local edits for bookmarks and quotes.
use crate::cloud_host::{get, json};
use js_sys::Array;
use std::collections::BTreeMap;
use wasm_bindgen::JsValue;

pub(crate) fn limit(field: &str) -> usize { if field == "quotes" { 200 } else { 100 } }
pub(crate) type Items = BTreeMap<String, JsValue>;

pub(crate) fn key(field: &str, value: &JsValue) -> Option<String> {
    if field == "quotes" {
        let id = get(value, "id").as_string()?;
        return (!id.is_empty()).then(|| format!("q:{id}"));
    }
    let locator = get(value, "locator");
    if locator.is_object() && !locator.is_null() {
        return Some(format!("b:{}", json(&locator).ok()?));
    }
    let fraction = get(value, "fraction").as_f64()?;
    fraction.is_finite().then(|| format!("f:{fraction}"))
}

fn local_key(field: &str, value: &JsValue) -> Option<String> {
    key(field, value).or_else(|| json(value).ok().map(|record| format!("legacy:{record}")))
}

pub(crate) fn items(field: &str, list: &JsValue) -> Items {
    if !Array::is_array(list) { return Items::new(); }
    Array::from(list).iter().filter_map(|value| local_key(field, &value).map(|id| (id, value))).collect()
}

/// Apply only edits made in the open reader to the latest IndexedDB value.
/// A peer may already have added or removed places since the reader opened it.
pub(crate) fn apply_local(field: &str, before: &JsValue, after: &JsValue, latest: &JsValue) -> Result<JsValue, JsValue> {
    let old = items(field, before);
    let next = items(field, after);
    let list = Array::from(after);
    let limit = limit(field);
    let truncated = list.length() as usize >= limit && next.keys().any(|id| !old.contains_key(id));
    let mut changed = Items::new();
    let result = Array::new();
    for item in list.iter() {
        let Some(id) = local_key(field, &item) else { continue; };
        let same = match old.get(&id) { Some(previous) => json(previous)? == json(&item)?, None => false };
        if !same && !changed.contains_key(&id) {
            result.push(&item);
            changed.insert(id, item);
        }
    }
    if Array::is_array(latest) {
        for item in Array::from(latest).iter() {
            if local_key(field, &item).is_some_and(|id| !changed.contains_key(&id)
                && (truncated || !old.contains_key(&id) || next.contains_key(&id))) {
                result.push(&item);
            }
        }
    }
    Ok(result.into())
}
