import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Briefcase, ClipboardCheck, Wallet, CheckCircle2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { brl, data } from '../../lib/formato'
import { Carregando, SeloStatus, Titulo, Vazio } from '../../components/ui'
import type { StatusPrestacao } from '../../lib/tipos'

interface Pendente { id: string; status: StatusPrestacao; data_envio: string | null; jobs: { numero: string; nome: string } | null; perfis: { nome: string } | null }

export default function Inicio() {
  const { perfil, empresa } = useAuth()
  const [dados, setDados] = useState<{ jobs: number; pendentes: Pendente[]; adiantado: number; aprovadas: number } | null>(null)

  useEffect(() => {
    (async () => {
      const [jobs, pend, adi, apr] = await Promise.all([
        supabase.from('jobs').select('id', { count: 'exact', head: true }).eq('status', 'ativo'),
        supabase.from('prestacoes').select('id, status, data_envio, jobs(numero, nome), perfis!prestacoes_produtor_id_fkey(nome)')
          .in('status', ['enviada', 'em_analise']).order('data_envio'),
        supabase.from('adiantamentos').select('valor, jobs!inner(status)').eq('jobs.status', 'ativo'),
        supabase.from('prestacoes').select('id', { count: 'exact', head: true }).eq('status', 'aprovada'),
      ])
      setDados({
        jobs: jobs.count || 0,
        pendentes: (pend.data || []) as unknown as Pendente[],
        adiantado: (adi.data || []).reduce((s, a) => s + Number(a.valor), 0),
        aprovadas: apr.count || 0,
      })
    })()
  }, [])

  if (!dados) return <Carregando />
  const cards = [
    { rotulo: 'Jobs ativos', valor: String(dados.jobs), icone: Briefcase, para: '/jobs' },
    { rotulo: 'Aguardando validação', valor: String(dados.pendentes.length), icone: ClipboardCheck, para: '/validacoes' },
    { rotulo: 'Adiantado em jobs ativos', valor: brl(dados.adiantado), icone: Wallet, para: '/relatorios' },
    { rotulo: 'Prestações aprovadas', valor: String(dados.aprovadas), icone: CheckCircle2, para: '/relatorios' },
  ]
  return (
    <div>
      <Titulo sub={empresa?.nome}>Olá, {perfil?.nome.split(' ')[0]}</Titulo>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.rotulo} to={c.para} className="cartao p-4 transition hover:shadow-md">
            <c.icone className="h-5 w-5 text-marca" />
            <p className="mt-3 text-2xl font-bold">{c.valor}</p>
            <p className="text-sm text-slate-500">{c.rotulo}</p>
          </Link>
        ))}
      </div>
      <h2 className="mb-3 mt-8 text-lg font-semibold">Para validar</h2>
      <div className="cartao divide-y divide-slate-100">
        {dados.pendentes.length === 0 && <Vazio>Nenhuma prestação aguardando validação.</Vazio>}
        {dados.pendentes.map((p) => (
          <Link key={p.id} to={`/validacoes/${p.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
            <div>
              <p className="font-medium">{p.perfis?.nome}</p>
              <p className="text-sm text-slate-500">#{p.jobs?.numero} · {p.jobs?.nome} · enviada em {data(p.data_envio)}</p>
            </div>
            <SeloStatus status={p.status} />
          </Link>
        ))}
      </div>
    </div>
  )
}
