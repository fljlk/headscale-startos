import { LangDict } from './default'

// Translations keyed by the indices in default.ts. A locale missing here falls
// back to English (setupI18n). es_ES, de_DE, pl_PL and fr_FR are added once the
// strings are final.
export default {} satisfies Record<string, LangDict>
