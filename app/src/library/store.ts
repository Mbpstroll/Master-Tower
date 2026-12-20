// Onde a biblioteca do mestre fica guardada: hoje o navegador dele (localStorage 'mesa-library').
// No programa do mestre (B-05) só este arquivo muda (pasta local). O resto do app só usa loadLibrary/saveLibrary.
import { z } from 'zod'
import { FullSheetSchema } from '../sheet/validate'
import { isAssetId } from '../table/validate'
import { MAX_EACH, type LibraryEntry } from './library'

const KEY = 'mesa-library' // está na lista PREFS (ui/storage.ts)
const Num = z.number().finite()
const EntrySchema = z.object({
  id: z.string().max(64), kind: z.enum(['character', 'enemy']), system: z.enum(['dnd5e', 'coc7', 'free']),
  name: z.string().max(40), color: z.string().regex(/^#[0-9a-f]{6}$/i), img: z.string().refine(isAssetId).nullable(),
  hp: Num, hpMax: Num, mp: Num, mpMax: Num, sheet: FullSheetSchema.optional(), savedAt: Num,
})

// lê e confere cada item: item estragado sai sozinho, o resto continua
export function parseLibrary(raw: unknown): LibraryEntry[] {
  if (!Array.isArray(raw)) return []
  const out: LibraryEntry[] = []
  for (const it of raw.slice(0, MAX_EACH * 2)) { const r = EntrySchema.safeParse(it); if (r.success) out.push(r.data as LibraryEntry) }
  return out
}

export function loadLibrary(): LibraryEntry[] {
  try { return parseLibrary(JSON.parse(localStorage.getItem(KEY) ?? '[]')) } catch { return [] }
}

// false = não deu pra guardar (navegador cheio ou sem storage): a tela avisa, pra ninguém achar que salvou
export function saveLibrary(list: LibraryEntry[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(list)); return true } catch { return false }
}
