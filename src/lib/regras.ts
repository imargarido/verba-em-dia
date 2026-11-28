import type { Empresa } from './tipos'

/** Valor por km conforme a regra da empresa */
export function valorPorKm(e: Pick<Empresa, 'valor_fixo_km' | 'consumo_litros_km' | 'preco_litro'>): number {
  if (e.valor_fixo_km != null && Number(e.valor_fixo_km) > 0) return Number(e.valor_fixo_km)
  return Number(e.consumo_litros_km) * Number(e.preco_litro)
}

export function descreverRegraKm(e: Pick<Empresa, 'valor_fixo_km' | 'consumo_litros_km' | 'preco_litro'>): string {
  if (e.valor_fixo_km != null && Number(e.valor_fixo_km) > 0)
    return `R$ ${Number(e.valor_fixo_km).toFixed(2).replace('.', ',')} por km`
  return `${String(e.consumo_litros_km).replace('.', ',')} litro/km × R$ ${Number(e.preco_litro).toFixed(2).replace('.', ',')}/litro`
}

export const TAMANHO_MAX_ANEXO = 10 * 1024 * 1024
