import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, MessageSquare, Pencil, Plus, Send, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { supabase, traduzirErro } from '../../lib/supabase'
import { notificar } from '../../lib/dados'
import type { Despesa } from '../../lib/tipos'
import { DespesaForm } from '../../components/DespesaForm'
import { BotoesExportar, CabecalhoPrestacao, DetalhesDespesa, ResumoValores, categoriasDaPrestacao, usePrestacao } from '../../components/PrestacaoComum'
import { Carregando, Modal, Vazio } from '../../components/ui'
import { confirmar } from '../../components/Confirmar'

export default function PrestacaoProdutor() {
  const { id } = useParams()
  const { pacote: p, links, erro, recarregar } = usePrestacao(id)
  const [form, setForm] = useState(false)
  const [editando, setEditando] = useState<Despesa | null>(null)
  const [imagem, setImagem] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  if (erro) return <Vazio>Não foi possível abrir esta prestação.</Vazio>
  if (!p) return <Carregando />

  const editavel = p.prest.status === 'rascunho' || p.prest.status === 'reprovada'
  const ativas = p.categorias.filter((c) => c.ativo)
  const cats = categoriasDaPrestacao(p.categorias, p.despesas)

  async function excluir(d: Despesa) {
    if (!(await confirmar(`Excluir "${d.descritivo}"?`, { botao: 'Excluir', perigo: true }))) return
    const { error } = await supabase.from('despesas').delete().eq('id', d.id)
    if (error) return toast.error(traduzirErro(error.message))
    if (d.anexo_path) await supabase.storage.from('comprovantes').remove([d.anexo_path])
    toast.success('Despesa removida'); recarregar()
  }

  async function enviar() {
    if (!p) return
    if (!p.despesas.length) return toast.error('Adicione pelo menos uma despesa')
    if (!(await confirmar('Enviar a prestação para validação? Depois de enviada, você só poderá editar se ela for reprovada.', { botao: 'Enviar' }))) return
    setEnviando(true)
    const { error } = await supabase.rpc('enviar_prestacao', { p_id: p.prest.id })
    setEnviando(false)
    if (error) return toast.error(traduzirErro(error.message))
    notificar(p.prest.id, 'enviada')
    toast.success('Prestação enviada! Você será avisado por e-mail quando for validada.')
    recarregar()
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Meus jobs</Link>
      <CabecalhoPrestacao p={p} />

      {editavel && (
        <button className="btn-primario w-full py-3" onClick={() => { setEditando(null); setForm(true) }}>
          <Plus className="h-5 w-5" /> Adicionar despesa
        </button>
      )}

      {p.despesas.length === 0 && <div className="cartao"><Vazio>Nenhuma despesa lançada ainda.</Vazio></div>}
      {cats.map((c) => {
        const itens = p.despesas.filter((d) => d.categoria_id === c.id)
        if (!itens.length) return null
        return (
          <div key={c.id} className="cartao">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
              <h2 className="font-semibold">{c.nome}</h2>
              <span className="text-sm text-slate-500">{itens.length} item(ns)</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {itens.map((d) => (
                <li key={d.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">{d.descritivo}</p>
                    {editavel && (
                      <div className="flex shrink-0">
                        <button className="btn-fantasma btn-pequeno" onClick={() => { setEditando(d); setForm(true) }} title="Editar"><Pencil className="h-4 w-4" /></button>
                        <button className="btn-fantasma btn-pequeno text-red-600" onClick={() => excluir(d)} title="Excluir"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    )}
                  </div>
                  <DetalhesDespesa d={d} link={links[d.id]} onVerImagem={setImagem} />
                  {d.comentario_gestor && (
                    <p className="mt-2 flex gap-1.5 rounded-lg bg-blue-50 p-2 text-sm text-blue-900"><MessageSquare className="mt-0.5 h-4 w-4 shrink-0" />{d.comentario_gestor}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )
      })}

      <ResumoValores p={p} />
      <BotoesExportar p={p} />

      {editavel && (
        <div className="sticky bottom-4">
          <button className="btn-primario w-full py-3 shadow-lg" disabled={enviando || !p.despesas.length} onClick={enviar}>
            <Send className="h-4 w-4" /> {p.prest.status === 'reprovada' ? 'Reenviar para validação' : 'Enviar para validação'}
          </button>
        </div>
      )}
      {!editavel && p.prest.status !== 'aprovada' && (
        <p className="text-center text-sm text-slate-500">Prestação enviada. Aguarde a validação do gestor.</p>
      )}

      <DespesaForm aberto={form} onFechar={() => setForm(false)} onSalvo={recarregar} prestacaoId={p.prest.id} categorias={editando ? cats : ativas} editando={editando} />
      <Modal aberto={!!imagem} titulo="Comprovante" onFechar={() => setImagem(null)} largura="max-w-3xl">
        {imagem && <img src={imagem} alt="Comprovante" className="w-full rounded-lg" />}
      </Modal>
    </div>
  )
}
