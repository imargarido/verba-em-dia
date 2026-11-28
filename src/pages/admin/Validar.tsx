import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, RotateCcw, X } from 'lucide-react'
import { toast } from 'sonner'
import { supabase, traduzirErro } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { listarPerfis, notificar } from '../../lib/dados'
import { data } from '../../lib/formato'
import type { Despesa } from '../../lib/tipos'
import { BotoesExportar, CabecalhoPrestacao, DetalhesDespesa, ResumoValores, categoriasDaPrestacao, usePrestacao } from '../../components/PrestacaoComum'
import { Carregando, Modal, Vazio } from '../../components/ui'
import { confirmar } from '../../components/Confirmar'

interface Evento { id: number; acao: string; detalhe: string | null; criado_em: string; perfis: { nome: string } | null }
const NOME_ACAO: Record<string, string> = { enviada: 'Enviada pelo produtor', aprovada: 'Aprovada', reprovada: 'Reprovada', reaberta: 'Reaberta' }

export default function Validar() {
  const { id } = useParams()
  const { perfil } = useAuth()
  const { pacote: p, links, erro, recarregar } = usePrestacao(id)
  const [imagem, setImagem] = useState<string | null>(null)
  const [reprovar, setReprovar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [eventos, setEventos] = useState<Evento[]>([])
  const iniciou = useRef(false)

  async function carregarEventos() {
    const [{ data: ev }, perfis] = await Promise.all([
      supabase.from('prestacao_eventos').select('id, acao, detalhe, criado_em, usuario_id').eq('prestacao_id', id!).order('criado_em'),
      listarPerfis(),
    ])
    setEventos((ev || []).map((e) => ({ ...e, perfis: perfis.find((x) => x.id === e.usuario_id) || null })) as Evento[])
  }
  useEffect(() => { carregarEventos() /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id])

  // Ao abrir uma prestação enviada, ela passa para "em análise"
  useEffect(() => {
    if (p?.prest.status === 'enviada' && !iniciou.current) {
      iniciou.current = true
      supabase.rpc('iniciar_analise', { p_id: p.prest.id }).then(() => recarregar())
    }
  }, [p, recarregar])

  if (erro) return <Vazio>Não foi possível abrir esta prestação.</Vazio>
  if (!p) return <Carregando />

  const emValidacao = p.prest.status === 'enviada' || p.prest.status === 'em_analise'
  const todosValidados = p.despesas.length > 0 && p.despesas.every((d) => d.status_item === 'validado')
  const cats = categoriasDaPrestacao(p.categorias, p.despesas)

  async function alternar(d: Despesa) {
    const status_item = d.status_item === 'validado' ? 'pendente' : 'validado'
    const { error } = await supabase.from('despesas').update({ status_item }).eq('id', d.id)
    if (error) return toast.error(traduzirErro(error.message))
    recarregar()
  }
  async function validarTodos() {
    const { error } = await supabase.from('despesas').update({ status_item: 'validado' }).eq('prestacao_id', p!.prest.id)
    if (error) return toast.error(traduzirErro(error.message))
    recarregar()
  }
  async function comentar(d: Despesa, texto: string) {
    if ((d.comentario_gestor || '') === texto.trim()) return
    const { error } = await supabase.from('despesas').update({ comentario_gestor: texto.trim() || null }).eq('id', d.id)
    if (error) return toast.error(traduzirErro(error.message))
    toast.success('Comentário salvo')
  }
  async function aprovar() {
    if (!(await confirmar('Aprovar esta prestação de contas?', { botao: 'Aprovar' }))) return
    const { error } = await supabase.rpc('aprovar_prestacao', { p_id: p!.prest.id })
    if (error) return toast.error(traduzirErro(error.message))
    notificar(p!.prest.id, 'aprovada')
    toast.success('Prestação aprovada!'); recarregar(); carregarEventos()
  }
  async function confirmarReprovacao() {
    if (!motivo.trim()) return toast.error('Informe o motivo')
    const { error } = await supabase.rpc('reprovar_prestacao', { p_id: p!.prest.id, p_motivo: motivo.trim() })
    if (error) return toast.error(traduzirErro(error.message))
    notificar(p!.prest.id, 'reprovada')
    toast.success('Prestação reprovada. O produtor poderá corrigir e reenviar.')
    setReprovar(false); setMotivo(''); recarregar(); carregarEventos()
  }
  async function reabrir() {
    if (!(await confirmar('Reabrir esta prestação? Ela volta para rascunho e o produtor poderá editar.', { botao: 'Reabrir' }))) return
    const { error } = await supabase.rpc('reabrir_prestacao', { p_id: p!.prest.id })
    if (error) return toast.error(traduzirErro(error.message))
    toast.success('Prestação reaberta'); recarregar(); carregarEventos()
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/validacoes" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Validações</Link>
      <CabecalhoPrestacao p={p} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BotoesExportar p={p} />
        {emValidacao && !todosValidados && p.despesas.length > 0 && (
          <button className="btn-fantasma btn-pequeno" onClick={validarTodos}><Check className="h-4 w-4" /> Marcar todas como conferidas</button>
        )}
      </div>

      {p.despesas.length === 0 && <div className="cartao"><Vazio>O produtor ainda não lançou despesas.</Vazio></div>}
      {cats.map((c) => {
        const itens = p.despesas.filter((d) => d.categoria_id === c.id)
        if (!itens.length) return null
        return (
          <div key={c.id} className="cartao">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
              <h2 className="font-semibold">{c.nome}</h2>
              <span className="text-sm text-slate-500">{itens.filter((d) => d.status_item === 'validado').length}/{itens.length} conferidas</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {itens.map((d) => (
                <li key={d.id} className="space-y-2 px-4 py-3">
                  <label className="flex cursor-pointer items-start gap-2">
                    <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--cor-marca)]" disabled={!emValidacao}
                      checked={d.status_item === 'validado'} onChange={() => alternar(d)} />
                    <span className="font-medium">{d.descritivo}</span>
                  </label>
                  <DetalhesDespesa d={d} link={links[d.id]} onVerImagem={setImagem} />
                  {emValidacao
                    ? <input className="campo text-sm" placeholder="Comentário para o produtor (opcional)" defaultValue={d.comentario_gestor || ''} onBlur={(e) => comentar(d, e.target.value)} />
                    : d.comentario_gestor && <p className="text-sm text-blue-900">Comentário: {d.comentario_gestor}</p>}
                </li>
              ))}
            </ul>
          </div>
        )
      })}

      <ResumoValores p={p} />

      {emValidacao && (
        <div className="cartao space-y-2 p-4">
          {!todosValidados && <p className="text-sm text-slate-500">Confira todos os itens para liberar a aprovação.</p>}
          <div className="flex gap-2">
            <button className="btn-perigo flex-1" onClick={() => setReprovar(true)}><X className="h-4 w-4" /> Reprovar</button>
            <button className="btn-primario flex-1" disabled={!todosValidados} onClick={aprovar}><Check className="h-4 w-4" /> Aprovar</button>
          </div>
        </div>
      )}
      {p.prest.status === 'aprovada' && perfil?.papel === 'admin' && (
        <button className="btn-secundario" onClick={reabrir}><RotateCcw className="h-4 w-4" /> Reabrir prestação</button>
      )}

      {eventos.length > 0 && (
        <div className="cartao p-4">
          <h2 className="mb-2 font-semibold">Histórico</h2>
          <ul className="space-y-1 text-sm">
            {eventos.map((e) => (
              <li key={e.id} className="text-slate-600">
                <span className="text-slate-400">{data(e.criado_em)} {new Date(e.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                {' · '}{NOME_ACAO[e.acao] || e.acao}{e.perfis ? ` por ${e.perfis.nome}` : ''}{e.detalhe ? `: ${e.detalhe}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}

      <Modal aberto={reprovar} titulo="Reprovar prestação" onFechar={() => setReprovar(false)}>
        <p className="mb-2 text-sm text-slate-600">Explique ao produtor o que precisa ser corrigido:</p>
        <textarea className="campo min-h-28" autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        <button className="btn-perigo mt-3 w-full" onClick={confirmarReprovacao}>Confirmar reprovação</button>
      </Modal>
      <Modal aberto={!!imagem} titulo="Comprovante" onFechar={() => setImagem(null)} largura="max-w-3xl">
        {imagem && <img src={imagem} alt="Comprovante" className="w-full rounded-lg" />}
      </Modal>
    </div>
  )
}
