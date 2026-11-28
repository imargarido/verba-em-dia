import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { supabase, ok } from '../../lib/supabase'
import { periodo } from '../../lib/formato'
import type { Job, StatusJob } from '../../lib/tipos'
import { Carregando, SeloJob, Titulo, Vazio } from '../../components/ui'

type JobLista = Job & { job_produtores: { produtor_id: string }[] }

export default function Jobs() {
  const [jobs, setJobs] = useState<JobLista[] | null>(null)
  const [filtro, setFiltro] = useState<StatusJob | 'todos'>('ativo')
  const [busca, setBusca] = useState('')

  async function carregar() {
    const r = await supabase.from('jobs').select('*, clientes(nome), job_produtores(produtor_id)').order('criado_em', { ascending: false })
    setJobs(ok(r) as JobLista[])
  }
  useEffect(() => { carregar() }, [])

  async function mudarStatus(j: Job, status: StatusJob) {
    const { error } = await supabase.from('jobs').update({ status }).eq('id', j.id)
    if (error) return toast.error(error.message)
    toast.success(status === 'finalizado' ? 'Job finalizado: não aparece mais para os produtores' : status === 'encerrado' ? 'Job encerrado' : 'Job reativado')
    carregar()
  }

  const lista = useMemo(() => (jobs || []).filter((j) =>
    (filtro === 'todos' || j.status === filtro) &&
    `${j.numero} ${j.nome} ${j.clientes?.nome || ''}`.toLowerCase().includes(busca.toLowerCase())), [jobs, filtro, busca])

  if (!jobs) return <Carregando />
  return (
    <div>
      <Titulo acao={<Link to="/jobs/novo" className="btn-primario"><Plus className="h-4 w-4" /> Novo job</Link>}>Jobs</Titulo>
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input className="campo pl-9" placeholder="Buscar por nº, nome ou cliente" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <select className="campo w-auto" value={filtro} onChange={(e) => setFiltro(e.target.value as StatusJob | 'todos')}>
          <option value="ativo">Ativos</option><option value="encerrado">Encerrados</option>
          <option value="finalizado">Finalizados</option><option value="todos">Todos</option>
        </select>
      </div>
      <div className="cartao divide-y divide-slate-100">
        {lista.length === 0 && <Vazio>Nenhum job encontrado.</Vazio>}
        {lista.map((j) => (
          <div key={j.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <Link to={`/jobs/${j.id}`} className="min-w-0 flex-1">
              <p className="font-medium"><span className="text-slate-500">#{j.numero}</span> {j.nome}</p>
              <p className="text-sm text-slate-500">{j.clientes?.nome}{j.data_inicio ? ' · ' + periodo(j.data_inicio, j.data_fim) : ''} · {j.job_produtores.length} produtor(es)</p>
            </Link>
            <div className="flex items-center gap-2">
              <SeloJob status={j.status} />
              <Link to={`/jobs/${j.id}`} className="btn-secundario btn-pequeno">Editar</Link>
              {j.status === 'ativo' && <button className="btn-secundario btn-pequeno" onClick={() => mudarStatus(j, 'encerrado')}>Encerrar</button>}
              {j.status !== 'finalizado' && <button className="btn-secundario btn-pequeno" onClick={() => mudarStatus(j, 'finalizado')}>Finalizar</button>}
              {j.status !== 'ativo' && <button className="btn-fantasma btn-pequeno" onClick={() => mudarStatus(j, 'ativo')}>Reativar</button>}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">Encerrado: o produtor ainda vê o job e pode concluir a prestação. Finalizado: some da tela do produtor.</p>
    </div>
  )
}
