import { useEffect, useState } from 'react'
import { Paperclip } from 'lucide-react'
import { toast } from 'sonner'
import { supabase, traduzirErro } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { valorPorKm, descreverRegraKm, TAMANHO_MAX_ANEXO } from '../lib/regras'
import { brl, hoje } from '../lib/formato'
import type { Categoria, Despesa } from '../lib/tipos'
import { Campo, Modal } from './ui'

interface Props {
  aberto: boolean
  onFechar: () => void
  onSalvo: () => void
  prestacaoId: string
  categorias: Categoria[]
  editando?: Despesa | null
}

const VAZIO = { categoria_id: '', data: '', descritivo: '', valor: '', nf_numero: '', planilha_nome: '', planilha_linha: '', num_pessoas: '', origem: '', destino: '', km: '' }

/** Reduz fotos grandes antes de enviar (economiza dados no celular) */
async function comprimirImagem(arquivo: File): Promise<File> {
  if (!arquivo.type.startsWith('image/') || arquivo.type === 'image/gif' || arquivo.size < 600 * 1024) return arquivo
  try {
    const bmp = await createImageBitmap(arquivo)
    const escala = Math.min(1, 1800 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * escala); c.height = Math.round(bmp.height * escala)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82))
    if (!blob || blob.size >= arquivo.size) return arquivo
    return new File([blob], arquivo.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch { return arquivo }
}

const num = (s: string) => parseFloat(String(s).replace(',', '.'))

export function DespesaForm({ aberto, onFechar, onSalvo, prestacaoId, categorias, editando }: Props) {
  const { empresa, perfil } = useAuth()
  const [f, setF] = useState(VAZIO)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [removerAnexo, setRemoverAnexo] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [pedirJustLimite, setPedirJustLimite] = useState(false)
  const [pedirJustAnexo, setPedirJustAnexo] = useState(false)
  const [justLimite, setJustLimite] = useState('')
  const [justAnexo, setJustAnexo] = useState('')

  useEffect(() => {
    if (!aberto) return
    setArquivo(null); setRemoverAnexo(false)
    if (editando) {
      setF({
        categoria_id: editando.categoria_id, data: editando.data, descritivo: editando.descritivo, valor: String(editando.valor),
        nf_numero: editando.nf_numero || '', planilha_nome: editando.planilha_nome || '', planilha_linha: editando.planilha_linha || '',
        num_pessoas: editando.num_pessoas ? String(editando.num_pessoas) : '', origem: editando.origem || '', destino: editando.destino || '',
        km: editando.km ? String(editando.km) : '',
      })
      setJustLimite(editando.justificativa || ''); setJustAnexo(editando.justificativa_sem_anexo || '')
    } else {
      setF({ ...VAZIO, data: hoje(), categoria_id: categorias[0]?.id || '' })
      setJustLimite(''); setJustAnexo('')
    }
  }, [aberto, editando, categorias])

  const cat = categorias.find((c) => c.id === f.categoria_id)
  const tipo = cat?.tipo || 'valor'
  const fatorKm = empresa ? valorPorKm(empresa) : 0
  const valorCalculado = tipo === 'km' ? (num(f.km) || 0) * fatorKm : num(f.valor) || 0
  const limite = empresa?.limite_pessoa_alimentacao != null ? Number(empresa.limite_pessoa_alimentacao) : null
  const temAnexo = Boolean(arquivo) || (Boolean(editando?.anexo_path) && !removerAnexo)
  const set = (k: keyof typeof VAZIO) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })

  function escolherArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const a = e.target.files?.[0]
    if (!a) return
    if (a.size > TAMANHO_MAX_ANEXO) { toast.error('Arquivo muito grande (máximo 10 MB)'); e.target.value = ''; return }
    setArquivo(a)
  }

  /** Validação em etapas: dados → limite por pessoa → comprovante → salvar */
  function validar(etapa: 'inicio' | 'limite' | 'anexo' = 'inicio') {
    if (!f.categoria_id) return toast.error('Escolha a categoria')
    if (!f.data || !f.descritivo.trim()) return toast.error('Preencha data e descritivo')
    if (tipo === 'km') {
      if (!f.origem.trim() || !f.destino.trim() || !(num(f.km) > 0)) return toast.error('Preencha origem, destino e km')
    } else if (!(valorCalculado > 0)) return toast.error('Informe um valor válido')
    if (tipo === 'alimentacao') {
      const pessoas = parseInt(f.num_pessoas)
      if (!(pessoas > 0)) return toast.error('Informe o número de pessoas')
      if (etapa === 'inicio' && limite != null && valorCalculado / pessoas > limite) { setPedirJustLimite(true); return }
    }
    if (etapa !== 'anexo' && !temAnexo && empresa?.exigir_comprovante) { setPedirJustAnexo(true); return }
    salvar()
  }

  async function salvar() {
    setSalvando(true)
    try {
      let anexo: Partial<Despesa> = {}
      if (arquivo) {
        const final = await comprimirImagem(arquivo)
        const nomeSeguro = final.name.normalize('NFD').replace(/[^\w.-]+/g, '_')
        const caminho = `${empresa!.id}/${perfil!.id}/${Date.now()}_${nomeSeguro}`
        const { error } = await supabase.storage.from('comprovantes').upload(caminho, final, { contentType: final.type })
        if (error) throw new Error('Erro ao enviar o comprovante: ' + error.message)
        anexo = { anexo_path: caminho, anexo_nome: final.name, anexo_tipo: final.type, justificativa_sem_anexo: null }
        if (editando?.anexo_path) await supabase.storage.from('comprovantes').remove([editando.anexo_path])
      } else if (removerAnexo && editando?.anexo_path) {
        await supabase.storage.from('comprovantes').remove([editando.anexo_path])
        anexo = { anexo_path: null, anexo_nome: null, anexo_tipo: null }
      }
      const pessoas = tipo === 'alimentacao' ? parseInt(f.num_pessoas) : null
      const acimaLimite = pessoas && limite != null && valorCalculado / pessoas > limite
      const corpo = {
        categoria_id: f.categoria_id, data: f.data, descritivo: f.descritivo.trim(),
        valor: Math.round(valorCalculado * 100) / 100,
        nf_numero: f.nf_numero.trim() || null, planilha_nome: f.planilha_nome.trim() || null, planilha_linha: f.planilha_linha.trim() || null,
        num_pessoas: pessoas, justificativa: acimaLimite ? justLimite.trim() : null,
        origem: tipo === 'km' ? f.origem.trim() : null, destino: tipo === 'km' ? f.destino.trim() : null,
        km: tipo === 'km' ? num(f.km) : null,
        fator_km: tipo === 'km' ? (empresa!.valor_fixo_km ? null : empresa!.consumo_litros_km) : null,
        preco_litro: tipo === 'km' ? (empresa!.valor_fixo_km ? null : empresa!.preco_litro) : null,
        justificativa_sem_anexo: temAnexo ? null : justAnexo.trim() || null,
        ...anexo,
      }
      const res = editando
        ? await supabase.from('despesas').update(corpo).eq('id', editando.id)
        : await supabase.from('despesas').insert({ ...corpo, empresa_id: empresa!.id, prestacao_id: prestacaoId })
      if (res.error) throw new Error(traduzirErro(res.error.message))
      toast.success(editando ? 'Despesa atualizada' : 'Despesa adicionada')
      setPedirJustAnexo(false); setPedirJustLimite(false)
      onSalvo(); onFechar()
    } catch (e) {
      toast.error((e as Error).message)
    } finally { setSalvando(false) }
  }

  return (
    <>
      <Modal aberto={aberto && !pedirJustAnexo && !pedirJustLimite} titulo={editando ? 'Editar despesa' : 'Nova despesa'} onFechar={onFechar}>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {categorias.map((c) => (
              <button key={c.id} type="button" onClick={() => setF({ ...f, categoria_id: c.id })}
                className={`rounded-full border px-3 py-1.5 text-sm ${f.categoria_id === c.id ? 'border-marca bg-marca text-sobre-marca' : 'border-slate-300 bg-white text-slate-700'}`}>
                {c.nome}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Data *"><input type="date" className="campo" value={f.data} onChange={set('data')} /></Campo>
            {tipo === 'km'
              ? <Campo rotulo="Km percorridos *"><input className="campo" inputMode="decimal" value={f.km} onChange={set('km')} /></Campo>
              : <Campo rotulo="Valor (R$) *"><input className="campo" inputMode="decimal" value={f.valor} onChange={set('valor')} /></Campo>}
          </div>
          {tipo === 'km' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Campo rotulo="Origem *"><input className="campo" value={f.origem} onChange={set('origem')} /></Campo>
                <Campo rotulo="Destino *"><input className="campo" value={f.destino} onChange={set('destino')} /></Campo>
              </div>
              <p className="rounded-lg bg-slate-50 p-2 text-sm text-slate-600">Valor calculado: <strong>{brl(valorCalculado)}</strong> <span className="text-xs">({empresa && descreverRegraKm(empresa)})</span></p>
            </>
          )}
          {tipo === 'alimentacao' && (
            <Campo rotulo="Nº de pessoas *" dica={limite != null ? `Limite de ${brl(limite)} por pessoa` : undefined}>
              <input className="campo" inputMode="numeric" value={f.num_pessoas} onChange={set('num_pessoas')} />
            </Campo>
          )}
          <Campo rotulo="Descritivo *"><input className="campo" placeholder="Descrição da despesa" value={f.descritivo} onChange={set('descritivo')} /></Campo>
          <div className="grid grid-cols-3 gap-3">
            <Campo rotulo="Nº NF/recibo"><input className="campo" value={f.nf_numero} onChange={set('nf_numero')} /></Campo>
            <Campo rotulo="Planilha"><input className="campo" placeholder="Opcional" value={f.planilha_nome} onChange={set('planilha_nome')} /></Campo>
            <Campo rotulo="Linha"><input className="campo" placeholder="Opcional" value={f.planilha_linha} onChange={set('planilha_linha')} /></Campo>
          </div>
          <div>
            <span className="rotulo">Comprovante (foto ou PDF, até 10 MB)</span>
            {editando?.anexo_path && !removerAnexo && !arquivo && (
              <p className="mb-2 flex items-center justify-between rounded-lg bg-slate-50 p-2 text-sm">
                <span className="flex items-center gap-1 truncate"><Paperclip className="h-4 w-4" />{editando.anexo_nome}</span>
                <button type="button" className="text-xs text-red-600" onClick={() => setRemoverAnexo(true)}>Remover</button>
              </p>
            )}
            <input type="file" accept="image/*,application/pdf" onChange={escolherArquivo}
              className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium" />
          </div>
          <div className="flex gap-2 pt-2">
            <button className="btn-secundario flex-1" onClick={onFechar}>Cancelar</button>
            <button className="btn-primario flex-1" disabled={salvando} onClick={() => validar()}>{salvando ? 'Salvando…' : 'Salvar'}</button>
          </div>
        </div>
      </Modal>

      <Modal aberto={pedirJustLimite} titulo="Justificativa obrigatória" onFechar={() => setPedirJustLimite(false)}>
        <p className="mb-3 text-sm text-slate-600">O valor por pessoa ({brl(valorCalculado / (parseInt(f.num_pessoas) || 1))}) passa do limite de {brl(limite)}. Explique o motivo:</p>
        <textarea className="campo min-h-24" autoFocus value={justLimite} onChange={(e) => setJustLimite(e.target.value)} />
        <button className="btn-primario mt-3 w-full" onClick={() => {
          if (!justLimite.trim()) return toast.error('A justificativa é obrigatória')
          setPedirJustLimite(false); validar('limite')
        }}>Confirmar</button>
      </Modal>

      <Modal aberto={pedirJustAnexo} titulo="Comprovante não anexado" onFechar={() => setPedirJustAnexo(false)}>
        <p className="mb-3 text-sm text-slate-600">Nenhuma nota fiscal, recibo ou comprovante foi anexado. Informe o motivo:</p>
        <textarea className="campo min-h-24" autoFocus value={justAnexo} onChange={(e) => setJustAnexo(e.target.value)} />
        <button className="btn-primario mt-3 w-full" disabled={salvando} onClick={() => {
          if (!justAnexo.trim()) return toast.error('A justificativa é obrigatória')
          salvar()
        }}>{salvando ? 'Salvando…' : 'Confirmar'}</button>
      </Modal>
    </>
  )
}
