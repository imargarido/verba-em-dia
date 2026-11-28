import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { toast } from 'sonner'
import { supabase, ok, traduzirErro } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { brl, data, periodo } from '../../lib/formato'
import type { Adiantamento, Job, Prestacao } from '../../lib/tipos'
import { Carregando, SeloStatus, Titulo, Vazio } from '../../components/ui'

export default function MeusJobs() {
  const { perfil } = useAuth()
  const nav = useNavigate()
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [prests, setPrests] = useState<Prestacao[]>([])
  const [adis, setAdis] = useState<Adiantamento[]>([])

  useEffect(() => {
    (async () => {
      const [j, p, a] = await Promise.all([
        supabase.from('jobs').select('*, clientes(nome)').order('data_inicio', { ascending: false }).then(ok) as Promise<Job[]>,
        supabase.from('prestacoes').select('*').eq('produtor_id', perfil!.id).then(ok) as Promise<Prestacao[]>,
        supabase.from('adiantamentos').select('*').eq('produtor_id', perfil!.id).order('criado_em').then(ok) as Promise<Adiantamento[]>,
      ])
      setJobs(j); setPrests(p); setAdis(a)
    })()
  }, [perfil])

  async function abrirSemAdiantamento(job: Job) {
    const { data: id, error } = await supabase.rpc('obter_prestacao_sem_adiantamento', { p_job: job.id })
    if (error) return toast.error(traduzirErro(error.message))
    nav(`/prestacao/${id}`)
  }

  if (!jobs) return <Carregando />
  return (
    <div className="mx-auto max-w-2xl">
      <Titulo sub={`Olá, ${perfil?.nome.split(' ')[0]}`}>Meus jobs</Titulo>
      {jobs.length === 0 && <div className="cartao"><Vazio>Você ainda não foi incluído em nenhum job.</Vazio></div>}
      <div className="space-y-3">
        {jobs.map((j) => {
          const adisJob = adis.filter((a) => a.job_id === j.id)
          const prestsJob = prests.filter((p) => p.job_id === j.id)
          const semAdi = prestsJob.find((p) => !p.adiantamento_id)
          return (
            <div key={j.id} className="cartao p-4">
              <p className="font-semibold"><span className="text-slate-500">#{j.numero}</span> {j.nome}</p>
              <p className="text-sm text-slate-500">{j.clientes?.nome}{j.data_inicio ? ' · ' + periodo(j.data_inicio, j.data_fim) : ''}</p>
              {j.status === 'encerrado' && <p className="mt-1 text-xs text-amber-700">Job encerrado: conclua sua prestação de contas.</p>}
              <div className="mt-3 space-y-2">
                {adisJob.map((a, i) => {
                  const p = prestsJob.find((x) => x.adiantamento_id === a.id)
                  return (
                    <button key={a.id} onClick={() => p && nav(`/prestacao/${p.id}`)} className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-left hover:bg-slate-50">
                      <div>
                        <p className="text-sm font-medium">Adiantamento {adisJob.length > 1 ? i + 1 : ''}: {brl(a.valor)}</p>
                        <p className="text-xs text-slate-500">{[data(a.data), a.descricao].filter(Boolean).join(' · ')}</p>
                      </div>
                      <span className="flex items-center gap-1">{p && <SeloStatus status={p.status} />}<ChevronRight className="h-4 w-4 text-slate-400" /></span>
                    </button>
                  )
                })}
                {(adisJob.length === 0 || semAdi) && (
                  <button onClick={() => (semAdi ? nav(`/prestacao/${semAdi.id}`) : abrirSemAdiantamento(j))} className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-left hover:bg-slate-50">
                    <div>
                      <p className="text-sm font-medium">{adisJob.length ? 'Despesas sem adiantamento' : 'Prestação de contas'}</p>
                      <p className="text-xs text-slate-500">Sem adiantamento: valores a reembolsar</p>
                    </div>
                    <span className="flex items-center gap-1">{semAdi && <SeloStatus status={semAdi.status} />}<ChevronRight className="h-4 w-4 text-slate-400" /></span>
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
