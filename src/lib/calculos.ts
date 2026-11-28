import type { Adiantamento, Categoria, Despesa, Empresa, Job, Perfil, Prestacao } from './tipos'

export interface PacotePrestacao {
  empresa: Empresa
  job: Job
  produtor: Perfil
  prest: Prestacao
  adiant: Adiantamento | null
  despesas: Despesa[]
  categorias: Categoria[]
}

export function agruparPorCategoria(p: Pick<PacotePrestacao, 'despesas' | 'categorias'>) {
  const usadas = p.categorias.filter((c) => p.despesas.some((d) => d.categoria_id === c.id))
  // categorias desativadas que ainda têm despesas
  return usadas.map((c) => {
    const itens = p.despesas.filter((d) => d.categoria_id === c.id)
    return { categoria: c, itens, subtotal: itens.reduce((s, d) => s + Number(d.valor), 0) }
  })
}

export function totais(p: Pick<PacotePrestacao, 'despesas' | 'adiant'>) {
  const total = p.despesas.reduce((s, d) => s + Number(d.valor), 0)
  const adiantamento = Number(p.adiant?.valor || 0)
  const saldo = total - adiantamento
  return { total, adiantamento, saldo, rotuloSaldo: saldo > 0 ? 'Saldo a reembolsar ao produtor' : saldo < 0 ? 'Saldo a devolver pelo produtor' : 'Saldo' }
}

