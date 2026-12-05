// Ficha nova (a partir do sistema da mesa) e item em branco de cada lista.
import type { SystemDef } from '../system'
import type { ListKey, Sheet, SheetLists } from './types'

export function newSheet(sys: SystemDef): Sheet {
  return {
    title: '',
    alignment: '',
    level: 1,
    xp: 0,
    attrs: sys.attrs.map((a, i) => ({ id: `at${i}`, name: a.name, value: a.value })),
    nums: sys.nums.map((n, i) => ({ id: `nu${i}`, name: n.name, value: n.value })),
    bars: sys.bars.map((b, i) => ({ id: `ba${i}`, ...b })),
    weapons: [],
    skills: [],
    items: [],
    coins: sys.coins.map((name, i) => ({ id: `co${i}`, name, value: 0 })),
    notes: '',
  }
}

// item novo, em branco, de cada lista
export function blankItem<K extends ListKey>(list: K, id: string): SheetLists[K] {
  const make: { [L in ListKey]: () => SheetLists[L] } = {
    attrs: () => ({ id, name: 'Novo atributo', value: 0 }),
    nums: () => ({ id, name: 'Novo número', value: 0 }),
    bars: () => ({ id, name: 'Nova barra', cur: 10, max: 10, color: '#c9a03a' }),
    weapons: () => ({ id, name: 'Nova arma', damageType: '', attack: '', damage: '', desc: '' }),
    skills: () => ({ id, name: 'Nova habilidade', level: 1, attack: '', damage: '', desc: '', costOn: false, cost: '', rechargeOn: false, recharge: '', usesOn: false, uses: '' }),
    items: () => ({ id, name: 'Novo item', qty: 1, desc: '' }),
    coins: () => ({ id, name: 'Moeda', value: 0 }),
  }
  return make[list]()
}

// cores que a barra extra pode ter
export const BAR_COLORS = ['#8f8f8f', '#c9a03a', '#3d8a5a', '#8a6fd1', '#2a8fa8', '#d07a3a']
