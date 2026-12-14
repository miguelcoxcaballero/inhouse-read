// Call only after the initial canvas text construction/paint: measureText
// can initiate font loading even if the FontFaceSet was loaded beforehand.
// Unknown status retains the original readiness callback, including its errors.
export function refreshCanvasFontsAfterPaint(callback, fonts = globalThis.document?.fonts) {
  if (fonts?.status === 'loaded') return;
  return fonts?.ready.then(callback);
}

// FontFaceSet.status can stay "loading" until the browser completes layout,
// even when every face used by the first paint has already loaded. Compare
// identities and states across the paint, including loads started by measureText.
export function paintWithCanvasFonts(paint, settled, fonts = globalThis.document?.fonts) {
  const before = fonts?.[Symbol.iterator] && typeof fonts.size === 'number'
    ? new Map(Array.from(fonts, face => [face, face.status])) : null;
  paint();
  return refreshCanvasFontsAfterPaint(() => {
    if (before && before.size === fonts.size) {
      let unchanged = true;
      for (const face of fonts) {
        if (!face.status || face.status === 'loading' || before.get(face) !== face.status) {
          unchanged = false;
          break;
        }
      }
      if (unchanged) return settled(false);
    }
    return settled(true);
  }, fonts);
}
