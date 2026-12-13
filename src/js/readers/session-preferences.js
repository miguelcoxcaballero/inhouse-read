import { normalizeReadingPreferences } from './reading-preferences.js'

// Resolve only the initial paper colour. The shell already resolves the
// system preference and any explicit app override onto the root element.
// Never write an inferred preference to local storage or cloud settings.
export function sessionPreferences(saved) {
  if (saved?.theme == null && globalThis.document?.documentElement?.dataset.theme === 'dark') {
    return normalizeReadingPreferences({ ...saved, theme:'night' })
  }
  return normalizeReadingPreferences(saved)
}
