// Formato do estado da mesa e a mesa inicial de exemplo.
// O estado é um objeto JSON simples: o mestre guarda, salva e distribui pros jogadores.
import { PLAIN } from './openings'
import { DEFAULT_SYSTEM, isSystemId, type SystemId } from '../system'
import type { AssetRef, TableAsset, TableState, Token, TokenInit, TokenKind } from './types'

export const STATE_VERSION = 1
export const MAX_PEOPLE = 10
export const COLORS = ['#b8473b', '#3f6fc2', '#3d8a5a', '#c9a03a', '#7d4bb0', '#6b7a3a', '#2f2a26', '#d07a3a']

let uid = 0
export const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${(uid++).toString(36)}`

export function defaultState(system: SystemId = DEFAULT_SYSTEM): TableState {
  const tokens: (Omit<Token, 'y' | 'img' | 'kind'> & { kind?: TokenKind })[] = [
    { id: 't1', name: 'Aria', color: '#b8473b', x: -2.5, z: 5.5, hp: 34, hpMax: 34, mp: 6, mpMax: 10 },
    { id: 't2', name: 'Thalos', color: '#3f6fc2', x: -0.5, z: 6.5, hp: 18, hpMax: 22, mp: 28, mpMax: 30 },
    { id: 't3', name: 'Kira', color: '#3d8a5a', x: 1.5, z: 5.5, hp: 25, hpMax: 26, mp: 12, mpMax: 12 },
    { id: 't4', name: 'Bram', color: '#c9a03a', x: 3.5, z: 6.5, hp: 30, hpMax: 30, mp: 20, mpMax: 24 },
    { id: 't5', kind: 'enemy', name: 'Goblin', color: '#6b7a3a', x: 7.5, z: -5.5, hp: 7, hpMax: 12, mp: 0, mpMax: 4 },
    { id: 't6', kind: 'enemy', name: 'Chefe Goblin', color: '#2f2a26', x: 9.5, z: -7.5, hp: 28, hpMax: 28, mp: 8, mpMax: 8 },
  ]
  const assets: (Omit<TableAsset, 'y' | 'rot' | 'scale'> & { rot?: number })[] = [
    { id: 'a1', kind: 'barrel', name: 'Barril', x: -10.5, z: -10.5 },
    { id: 'a2', kind: 'barrel', name: 'Barril', x: -9.5, z: -10.5 },
    { id: 'a3', kind: 'crate', name: 'Caixa', x: -10.5, z: -9.5 },
    { id: 'a4', kind: 'table', name: 'Mesa', x: -3, z: 2 },
    { id: 'a5', kind: 'chest', name: 'Baú', x: 9.5, z: -9.5, rot: Math.PI },
  ]
  return {
    v: STATE_VERSION,
    rev: 0,
    system,
    map: { kind: 'placeholder', scale: 1 },
    log: [], // chat: rolagens agora, mensagens no futuro
    tokens: tokens.map(t => ({ kind: 'player', ...t, y: 0, img: null })),
    assets: assets.map(a => ({ y: 0, rot: 0, scale: 1, ...a })),
    sheets: {},
    strokes: [],
    areas: [],
    walls: [],
    openings: [],
    floors: [],
    fog: { on: false, open: [] },
    music: null,
    combat: null,
  }
}

// valores que o formulário de "+ Token" já vem preenchido
export function tokenDefaults(index: number, kind: TokenInit['kind'] = 'player'): TokenInit {
  return { kind, name: `${kind === 'enemy' ? 'Inimigo' : 'Personagem'} ${index}`, color: COLORS[index % COLORS.length], hpMax: 20, mpMax: 10, img: null }
}

export function newToken(id: string, init: TokenInit): Token {
  const hpMax = clampInt(init.hpMax, 1, 9999), mpMax = clampInt(init.mpMax, 1, 9999)
  const hp = clampInt(init.hp ?? hpMax, 0, hpMax), mp = clampInt(init.mp ?? mpMax, 0, mpMax)
  return { ...init, id, name: init.name.trim().slice(0, 40) || 'Sem nome', hpMax, mpMax, hp, mp, x: 0.5, y: 0, z: 0.5 }
}

const clampInt = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo)))

// mesa salva antes do B-01: token sem tipo conta como jogador
// mesa salva antes do B-02: sem sistema vira o padrão (Tower Uno), sem fichas
export function normalizeState(s: TableState): TableState {
  return {
    ...s,
    system: isSystemId(s.system) ? s.system : DEFAULT_SYSTEM,
    sheets: s.sheets && typeof s.sheets === 'object' ? s.sheets : {},
    strokes: Array.isArray(s.strokes) ? s.strokes.map(st => (typeof st.by === 'string' ? st : { ...st, by: '' })) : [], // mesa salva antes do B-28
    areas: Array.isArray(s.areas) ? s.areas : [],
    walls: Array.isArray(s.walls) ? s.walls : [], // mesa salva antes do B-35
    openings: Array.isArray(s.openings) ? s.openings.map(o => ({ ...PLAIN, ...o })) : [], // mesa salva antes das portas e janelas, ou das variações (B-55)
    floors: Array.isArray(s.floors) ? s.floors : [], // mesa salva antes do B-54
    fog: s.fog ?? { on: false, open: [] }, // mesa salva antes do B-30
    music: s.music ?? null, // mesa salva antes do B-04
    combat: s.combat ?? null, // mesa salva antes do B-16
    tokens: s.tokens.map(t => (t.kind === 'player' || t.kind === 'enemy' ? t : { ...t, kind: 'player' })),
  }
}

export function newAsset(id: string, kind: TableAsset['kind'], name: string, src?: AssetRef): TableAsset {
  return { id, kind, name, src, x: 1.5, y: 0, z: 1.5, rot: 0, scale: 1 }
}
