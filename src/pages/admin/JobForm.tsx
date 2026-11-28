import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { supabase, ok, traduzirErro } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { listarPerfis } from '../../lib/dados'
import { brl, data } from '../../lib/formato'
import type { Adiantamento, Cliente, Job, Perfil } from '../../lib/tipos'
import { Campo, Carregando, Modal, Titulo } from '../../components/ui'
import { confirmar } from '../../components/Confirmar'

const VAZIO = { numero: '', nome: '', cliente_id: '', data_inicio: '', data_fim: '', centro_custo: '' }

export default function JobForm() {
  const { id } = useParams()
  const novo = !id
  const nav = useNavigate()
  const { empresa } = useAuth()
  const [f, setF] = useState(VAZIO)
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [produtores, setProdutores] = useState<Perfil[]>([])
  const [selecionados, setSelecionados] = useState<string[]>([])
  const [adiantamentos, setAdiantamentos] = useState<Adiantamento[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [modalCliente, setModalCliente] = useState(false)
  const [novoCliente, setNovoCliente] = useState('')
  const [modalAdi, setModalAdi] = useState<string | null>(null)
  const [adi, setAdi] = useState({ valor: '', data: '', descricao: '' })

  async function carregar() {
    const [cls, perfis] = await Promise.all([
      supabase.from('clientes').select('*').order('nome').then(ok) as Promise<Cliente[]>,
      listarPerfis(),
    ])
    setClientes(cls)
    setProdutores(perfis.filter((p) => p.papel === 'produtor' && p.ativo))
    if (id) {
      const [job, jp, ads] = await Promise.all([
        supabase.from('jobs').select('*').eq('id', id).single().then(ok) as Promise<Job>,
        supabase.from('job_produtores').select('produtor_id').eq('job_id', id).then(ok) as Promise<{ produtor_id: string }[]>,
        supabase.from('adiantamentos').select('*').eq('job_id', id).order('criado_em').then(ok) as Promise<Adiantamento[]>,
      ])
      setF({ numero: job.numero, nome: job.nome, cliente_id: job.cliente_id || '', data_inicio: job.data_inicio || '', data_fim: job.data_fim || '', centro_custo: job.centro_custo || '' })
      setSelecionados(jp.map((x) => x.produtor_id))
      setAdiantamentos(ads)
      // produtores inativos que já estão no job continuam aparecendo
      const inativos = perfis.filter((p) => jp.some((x) => x.produtor_id === p.id) && !p.ativo)
      if (inativos.length) setProdutores((ps) => [...ps, ...inativos])
    }
    setCarregando(false)
  }
  useEffect(() => { carregar() /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id])

  const set = (k: keyof typeof VAZIO) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })

  async function salvar() {
    if (!f.numero.trim() || !f.nome.trim() || !f.cliente_id) return toast.error('Preencha nº, nome e cliente')
    if (f.data_inicio && f.data_fim && f.data_fim < f.data_inicio) return toast.error('A data de fim é anterior à de início')
    setSalvando(true)
    try {
      const corpo = {
        numero: f.numero.trim(), nome: f.nome.trim(), cliente_id: f.cliente_id,
        data_inicio: f.data_inicio || null, data_fim: f.data_fim || null, centro_custo: f.centro_custo.trim() || null,
      }
      let jobId = id
      if (novo) {
        const { data: u } = await supabase.auth.getUser()
        const j = ok(await supabase.from('jobs').insert({ ...corpo, empresa_id: empresa!.id, criado_por: u.user?.id }).select().single()) as Job
        jobId = j.id
      } else ok(await supabase.from('jobs').update(corpo).eq('id', id!))
      // sincroniza produtores
      const atuais = (ok(await supabase.from('job_produtores').select('produtor_id').eq('job_id', jobId!)) as { produtor_id: string }[]).map((x) => x.produtor_id)
      const remover = atuais.filter((p) => !selecionados.includes(p))
      const incluir = selecionados.filter((p) => !atuais.includes(p))
      if (remover.length) ok(await supabase.from('job_produtores').delete().eq('job_id', jobId!).in('produtor_id', remover))
      if (incluir.length) ok(await supabase.from('job_produtores').insert(incluir.map((p) => ({ job_id: jobId, produtor_id: p, empresa_id: empresa!.id }))))
      toast.success(novo ? 'Job criado. Agora cadastre os adiantamentos, se houver.' : 'Job atualizado')
      if (novo) nav(`/jobs/${jobId}`, { replace: true })
    } catch (e) {
      toast.error((e as Error).message)
    } finally { setSalvando(false) }
  }

  async function criarCliente() {
    if (!novoCliente.trim()) return
    try {
      const c = ok(await supabase.from('clientes').insert({ nome: novoCliente.trim(), empresa_id: empresa!.id }).select().single()) as Cliente
      setClientes([...clientes, c].sort((a, b) => a.nome.localeCompare(b.nome)))
      setF({ ...f, cliente_id: c.id }); setNovoCliente(''); setModalCliente(false)
      toast.success('Cliente cadastrado')
    } catch (e) { toast.error((e as Error).message) }
  }

  async function salvarAdiantamento() {
    const valor = parseFloat(adi.valor.replace(',', '.'))
    if (!(valor > 0)) return toast.error('Informe um valor válido')
    const { data: novoAdi, error } = await supabase.from('adiantamentos').insert({
      empresa_id: empresa!.id, job_id: id, produtor_id: modalAdi, valor, data: adi.data || null, descricao: adi.descricao.trim() || null,
    }).select().single()
    if (error) return toast.error(traduzirErro(error.message))
    setAdiantamentos([...adiantamentos, novoAdi as Adiantamento])
    setModalAdi(null); setAdi({ valor: '', data: '', descricao: '' })
    toast.success('Adiantamento cadastrado')
  }

  async function excluirAdiantamento(a: Adiantamento) {
    if (!(await confirmar(`Excluir o adiantamento de ${brl(a.valor)}? A prestação de contas ligada a ele, com todas as despesas, também será excluída.`, { botao: 'Excluir', perigo: true }))) return
    const { error } = await supabase.from('adiantamentos').delete().eq('id', a.id)
    if (error) return toast.error(error.message)
    setAdiantamentos(adiantamentos.filter((x) => x.id !== a.id))
  }

  if (carregando) return <Carregando />
  const marcados = produtores.filter((p) => selecionados.includes(p.id))
  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/jobs" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Jobs</Link>
      <Titulo>{novo ? 'Novo job' : `Job #${f.numero}`}</Titulo>

      <div className="cartao space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo rotulo="Nº do job *"><input className="campo" placeholder="Ex: 2026-001" value={f.numero} onChange={set('numero')} /></Campo>
          <div className="sm:col-span-2"><Campo rotulo="Nome do job *"><input className="campo" placeholder="Nome do evento" value={f.nome} onChange={set('nome')} /></Campo></div>
        </div>
        <div>
          <span className="rotulo">Cliente *</span>
          <div className="flex gap-2">
            <select className="campo" value={f.cliente_id} onChange={set('cliente_id')}>
              <option value="">Selecione</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
            <button type="button" className="btn-secundario shrink-0" onClick={() => setModalCliente(true)}><Plus className="h-4 w-4" /> Novo</button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo rotulo="Data de início"><input type="date" className="campo" value={f.data_inicio} onChange={set('data_inicio')} /></Campo>
          <Campo rotulo="Data de fim"><input type="date" className="campo" value={f.data_fim} onChange={set('data_fim')} /></Campo>
          <Campo rotulo="Centro de custo"><input className="campo" placeholder="Opcional" value={f.centro_custo} onChange={set('centro_custo')} /></Campo>
        </div>
        <div>
          <span className="rotulo">Produtores do job</span>
          {produtores.length === 0
            ? <p className="text-sm text-slate-500">Nenhum produtor cadastrado. Cadastre em <Link to="/equipe" className="text-marca underline">Equipe</Link>.</p>
            : (
              <div className="grid gap-1 sm:grid-cols-2">
                {produtores.map((p) => (
                  <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50">
                    <input type="checkbox" className="h-4 w-4 accent-[var(--cor-marca)]" checked={selecionados.includes(p.id)}
                      onChange={(e) => setSelecionados(e.target.checked ? [...selecionados, p.id] : selecionados.filter((x) => x !== p.id))} />
                    <span className="text-sm">{p.nome}{!p.ativo && ' (desativado)'}</span>
                  </label>
                ))}
              </div>
            )}
        </div>
        <button className="btn-primario w-full sm:w-auto" disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : novo ? 'Criar job' : 'Salvar alterações'}</button>
      </div>

      {!novo && (
        <div className="mt-6">
          <h2 className="text-lg font-semibold">Adiantamentos</h2>
          <p className="mb-3 text-sm text-slate-500">Até {empresa?.max_adiantamentos} por produtor. Cada adiantamento gera uma prestação de contas separada. Salve o job antes de incluir produtores novos aqui.</p>
          <div className="space-y-3">
            {marcados.length === 0 && <p className="text-sm text-slate-500">Inclua produtores no job e salve.</p>}
            {marcados.map((p) => {
              const doProdutor = adiantamentos.filter((a) => a.produtor_id === p.id)
              return (
                <div key={p.id} className="cartao p-4">
                  <div className="flex items-center justify-between">
                    <p className="font-medium">{p.nome}</p>
                    <button className="btn-secundario btn-pequeno" disabled={doProdutor.length >= (empresa?.max_adiantamentos || 6)} onClick={() => setModalAdi(p.id)}>
                      <Plus className="h-3.5 w-3.5" /> Adiantamento
                    </button>
                  </div>
                  {doProdutor.length === 0
                    ? <p className="mt-2 text-sm text-slate-500">Sem adiantamento: o produtor presta contas de um valor a reembolsar.</p>
                    : (
                      <ul className="mt-2 divide-y divide-slate-100">
                        {doProdutor.map((a, i) => (
                          <li key={a.id} className="flex items-center justify-between py-2 text-sm">
                            <span><strong>{i + 1}.</strong> {brl(a.valor)} {a.data && <span className="text-slate-500">· {data(a.data)}</span>} {a.descricao && <span className="text-slate-500">· {a.descricao}</span>}</span>
                            <button className="btn-fantasma btn-pequeno text-red-600" onClick={() => excluirAdiantamento(a)} title="Excluir"><Trash2 className="h-4 w-4" /></button>
                          </li>
                        ))}
                      </ul>
                    )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      <Modal aberto={modalCliente} titulo="Novo cliente" onFechar={() => setModalCliente(false)}>
        <Campo rotulo="Nome do cliente"><input className="campo" autoFocus value={novoCliente} onChange={(e) => setNovoCliente(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && criarCliente()} /></Campo>
        <button className="btn-primario mt-4 w-full" onClick={criarCliente}>Cadastrar</button>
      </Modal>

      <Modal aberto={!!modalAdi} titulo="Novo adiantamento" onFechar={() => setModalAdi(null)}>
        <div className="space-y-3">
          <Campo rotulo="Valor (R$) *"><input className="campo" inputMode="decimal" autoFocus value={adi.valor} onChange={(e) => setAdi({ ...adi, valor: e.target.value })} /></Campo>
          <Campo rotulo="Data"><input type="date" className="campo" value={adi.data} onChange={(e) => setAdi({ ...adi, data: e.target.value })} /></Campo>
          <Campo rotulo="Descrição"><input className="campo" placeholder="Ex: pré-evento" value={adi.descricao} onChange={(e) => setAdi({ ...adi, descricao: e.target.value })} /></Campo>
          <button className="btn-primario w-full" onClick={salvarAdiantamento}>Cadastrar</button>
        </div>
      </Modal>
    </div>
  )
}
