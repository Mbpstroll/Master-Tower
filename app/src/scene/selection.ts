// Seleção na mesa (B-24): tipos e ajudantes usados pela cena e pela tela da mesa.
import type { RefObject } from 'react'
import type { Pos } from '../table/types'

// item selecionado na mesa
export type Selection = { type: 'token' | 'asset'; id: string } | null
export type Picked = NonNullable<Selection>
// chave de um item na seleção e nas posições ao vivo: 't:<id>' ou 'a:<id>'
export const selKey = (s: Picked) => `${s.type === 'token' ? 't' : 'a'}:${s.id}`
// item sendo arrastado (um só ou o grupo selecionado)
export interface Moving { k: 't' | 'a'; id: string; pos: Pos }
// o que a tela precisa da câmera pra saber onde cada item aparece (caixa de seleção)
export type ProjectRef = RefObject<((p: Pos) => { x: number; y: number } | null) | null>

// Marca que o botão foi apertado em cima de um item da mesa. A cena 3D trata o clique antes da tela
// (screens/Table.tsx), que lê essa marca pra não começar a caixa de seleção em cima de um token.
export const pointerHit = { current: false }

// ponto do chão (mapa ou plano zero) sob um ponto da tela (px, relativo ao canvas): régua e ping
// planeY: ignora o mapa e usa o plano nessa altura (a ferramenta Construir, pra não parar num pilar no caminho)
export type GroundPickRef = RefObject<((x: number, y: number, planeY?: number) => Pos | null) | null>
