const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const brl = (v: number | null | undefined) => moeda.format(Number(v || 0))

export function data(d: string | null | undefined): string {
  if (!d) return ''
  const [a, m, dia] = d.slice(0, 10).split('-')
  return `${dia}/${m}/${a}`
}
export const periodo = (i: string | null, f: string | null) => (i || f ? `${data(i)} a ${data(f)}` : '')
export const hoje = () => new Date().toISOString().slice(0, 10)
export const soma = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + Number(f(x) || 0), 0)
