import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import { supabase, ok } from '../../lib/supabase'
import { brl, data } from '../../lib/formato'
import type { StatusPrestacao } from '../../lib/tipos'
import { Carregando, SeloStatus, Titulo, Vazio } from '../../components/ui'

interface Linha {
  id: string; status: StatusPrestacao; data_envio: string | null
  jobs: { numero: string; nome: string; status: string; clientes: { nome: string } | null } | null
  perfis: { nome: string } | null
  adiantamentos: { valor: number; descricao: string | null } | null
  despesas: { valor: number }[]
}

const FILTROS: { v: string; rotulo: string; status: StatusPrestacao[] }[] = [
  { v: 'pendentes', rotulo: 'Aguardando validação', status: ['enviada', 'em_analise'] },
  { v: 'rascunho', rotulo: 'Em preenchimento', status: ['rascunho'] },
  { v: 'reprovada', rotulo: 'Reprovadas', status: ['reprovada'] },
  { v: 'aprovada', rotulo: 'Aprovadas', status: ['aprovada'] },
  { v: 'todas', rotulo: 'Todas', status: ['rascunho', 'enviada', 'em_analise', 'aprovada', 'reprovada'] },
]

export default function Validacoes() {
  const [linhas, setLinhas] = useState<Linha[] | null>(null)
  const [filtro, setFiltro] = useState('pendentes')
  const [busca, setBusca] = useState('')

  useEffect(() => {
    supabase.from('prestacoes')
      .select('id, status, data_envio, jobs(numero, nome, status, clientes(nome)), perfis!prestacoes_produtor_id_fkey(nome), adiantamentos(valor, descricao), despesas(valor)')
      .order('data_envio', { ascending: true, nullsFirst: false })
      .then((r) => setLinhas(ok(r) as unknown as Linha[]))
  }, [])

  const lista = useMemo(() => {
    const st = FILTROS.find((f) => f.v === filtro)!.status
    return (linhas || []).filter((l) => st.includes(l.status) &&
      `${l.jobs?.numero} ${l.jobs?.nome} ${l.perfis?.nome} ${l.jobs?.clientes?.nome}`.toLowerCase().includes(busca.toLowerCase()))
  }, [linhas, filtro, busca])

  if (!linhas) return <Carregando />
  return (
    <div>
      <Titulo>Validações</Titulo>
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input className="campo pl-9" placeholder="Buscar por job, produtor ou cliente" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <select className="campo w-auto" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
          {FILTROS.map((f) => <option key={f.v} value={f.v}>{f.rotulo}</option>)}
        </select>
      </div>
      <div className="cartao divide-y divide-slate-100">
        {lista.length === 0 && <Vazio>Nenhuma prestação neste filtro.</Vazio>}
        {lista.map((l) => {
          const total = l.despesas.reduce((s, d) => s + Number(d.valor), 0)
          return (
            <Link key={l.id} to={`/validacoes/${l.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
              <div className="min-w-0">
                <p className="font-medium">{l.perfis?.nome}</p>
                <p className="text-sm text-slate-500">
                  #{l.jobs?.numero} · {l.jobs?.nome}{l.jobs?.clientes?.nome ? ' · ' + l.jobs.clientes.nome : ''}
                  {l.adiantamentos ? ` · adiant. ${brl(l.adiantamentos.valor)}` : ' · sem adiantamento'}
                </p>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <span className="text-right"><strong>{brl(total)}</strong><br /><span className="text-xs text-slate-500">{l.despesas.length} despesa(s){l.data_envio ? ' · ' + data(l.data_envio) : ''}</span></span>
                <SeloStatus status={l.status} />
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
