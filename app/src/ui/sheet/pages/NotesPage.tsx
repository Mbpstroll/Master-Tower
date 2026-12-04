// Página "Anotações": um campo de texto livre.
import TextField from '../fields/TextField'
import { LEN } from '../../../sheet/limits'
import type { PageProps } from '../types'

export default function NotesPage({ sheet, op }: PageProps) {
  return (
    <div className="sheet-page notes">
      <TextField multiline rows={18} className="notes" value={sheet.notes} max={LEN.notes} label="Anotações"
        placeholder="História, contatos, pistas, o que quiser lembrar…" onCommit={v => op({ op: 'text', field: 'notes', value: v })} />
      <p className="sheet-hint">{sheet.notes.length}/{LEN.notes} caracteres</p>
    </div>
  )
}
