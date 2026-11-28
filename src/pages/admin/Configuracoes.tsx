import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { supabase, traduzirErro } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { listarCategorias } from '../../lib/dados'
import { brl } from '../../lib/formato'
import { valorPorKm } from '../../lib/regras'
import type { Categoria, TipoCategoria } from '../../lib/tipos'
import { NOME_TIPO } from '../../lib/tipos'
import { Campo, Carregando, Titulo } from '../../components/ui'

const n = (s: string) => (s.trim() === '' ? null : parseFloat(s.replace(',', '.')))

export default function Configuracoes() {
  const { empresa, recarregar } = useAuth()
  const [f, setF] = useState<Record<string, string | boolean>>({})
  const [cats, setCats] = useState<Categoria[] | null>(null)
  const [novaCat, setNovaCat] = useState({ nome: '', tipo: 'valor' as TipoCategoria })
  const [enviandoLogo, setEnviandoLogo] = useState(false)

  useEffect(() => {
    if (!empresa) return
    setF({
      nome: empresa.nome, documento: empresa.documento || '', cor_primaria: empresa.cor_primaria,
      com_limite: empresa.limite_pessoa_alimentacao != null, limite: empresa.limite_pessoa_alimentacao != null ? String(empresa.limite_pessoa_alimentacao) : '40',
      modo_km: empresa.valor_fixo_km ? 'fixo' : 'consumo', consumo: String(empresa.consumo_litros_km), preco: String(empresa.preco_litro),
      fixo: empresa.valor_fixo_km ? String(empresa.valor_fixo_km) : '', max: String(empresa.max_adiantamentos), exigir: empresa.exigir_comprovante,
    })
  }, [empresa])
  const carregarCats = () => listarCategorias(true).then(setCats)
  useEffect(() => { carregarCats() }, [])

  if (!empresa || !cats || !f.nome && f.nome !== '') return <Carregando />
  const s = (k: string) => String(f[k] ?? '')
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })

  async function salvar() {
    const corpo = {
      nome: s('nome').trim(), documento: s('documento').trim() || null, cor_primaria: s('cor_primaria'),
      limite_pessoa_alimentacao: f.com_limite ? n(s('limite')) : null,
      consumo_litros_km: n(s('consumo')) ?? 0.29, preco_litro: n(s('preco')) ?? 0,
      valor_fixo_km: f.modo_km === 'fixo' ? n(s('fixo')) : null,
      max_adiantamentos: Math.max(1, parseInt(s('max')) || 1), exigir_comprovante: Boolean(f.exigir),
    }
    if (!corpo.nome) return toast.error('Informe o nome da empresa')
    if (f.modo_km === 'fixo' && !(corpo.valor_fixo_km! > 0)) return toast.error('Informe o valor por km')
    const { error } = await supabase.from('empresas').update(corpo).eq('id', empresa!.id)
    if (error) return toast.error(traduzirErro(error.message))
    await recarregar(); toast.success('Configurações salvas')
  }

  async function enviarLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const a = e.target.files?.[0]
    if (!a) return
    if (a.size > 2 * 1024 * 1024) return toast.error('Use uma imagem de até 2 MB')
    setEnviandoLogo(true)
    const caminho = `${empresa!.id}/logo-${Date.now()}.${a.name.split('.').pop()}`
    const { error } = await supabase.storage.from('logos').upload(caminho, a, { contentType: a.type })
    if (error) { setEnviandoLogo(false); return toast.error(error.message) }
    const url = supabase.storage.from('logos').getPublicUrl(caminho).data.publicUrl
    await supabase.from('empresas').update({ logo_url: url }).eq('id', empresa!.id)
    setEnviandoLogo(false); await recarregar(); toast.success('Logo atualizada')
  }

  async function atualizarCat(c: Categoria, mudanca: Partial<Categoria>) {
    const { error } = await supabase.from('categorias').update(mudanca).eq('id', c.id)
    if (error) return toast.error(traduzirErro(error.message))
    carregarCats()
  }
  async function mover(i: number, dir: -1 | 1) {
    const a = cats![i], b = cats![i + dir]
    if (!b) return
    await Promise.all([
      supabase.from('categorias').update({ ordem: b.ordem }).eq('id', a.id),
      supabase.from('categorias').update({ ordem: a.ordem === b.ordem ? a.ordem + dir : a.ordem }).eq('id', b.id),
    ])
    carregarCats()
  }
  async function criarCat() {
    if (!novaCat.nome.trim()) return
    const ordem = Math.max(0, ...cats!.map((c) => c.ordem)) + 1
    const { error } = await supabase.from('categorias').insert({ empresa_id: empresa!.id, nome: novaCat.nome.trim(), tipo: novaCat.tipo, ordem })
    if (error) return toast.error(traduzirErro(error.message))
    setNovaCat({ nome: '', tipo: 'valor' }); carregarCats(); toast.success('Categoria criada')
  }

  const exemploKm = valorPorKm({ valor_fixo_km: f.modo_km === 'fixo' ? n(s('fixo')) : null, consumo_litros_km: n(s('consumo')) || 0, preco_litro: n(s('preco')) || 0 })

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Titulo sub="Marca, regras de reembolso e categorias de despesa da sua empresa.">Configurações</Titulo>

      <section className="cartao space-y-4 p-5">
        <h2 className="font-semibold">Empresa e marca</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Nome da empresa"><input className="campo" value={s('nome')} onChange={set('nome')} /></Campo>
          <Campo rotulo="CNPJ"><input className="campo" placeholder="Opcional" value={s('documento')} onChange={set('documento')} /></Campo>
        </div>
        <div className="flex flex-wrap items-end gap-6">
          <div>
            <span className="rotulo">Logo (aparece no app e no PDF)</span>
            <div className="flex items-center gap-3">
              {empresa.logo_url ? <img src={empresa.logo_url} alt="Logo" className="h-12 max-w-[160px] rounded border object-contain p-1" /> : <span className="text-sm text-slate-500">Sem logo</span>}
              <label className="btn-secundario btn-pequeno cursor-pointer"><Upload className="h-4 w-4" />{enviandoLogo ? 'Enviando…' : 'Enviar'}
                <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="hidden" onChange={enviarLogo} />
              </label>
            </div>
          </div>
          <Campo rotulo="Cor principal">
            <div className="flex items-center gap-2">
              <input type="color" className="h-9 w-14 cursor-pointer rounded border" value={s('cor_primaria')} onChange={set('cor_primaria')} />
              <input className="campo w-28" value={s('cor_primaria')} onChange={set('cor_primaria')} />
            </div>
          </Campo>
        </div>
      </section>

      <section className="cartao space-y-4 p-5">
        <h2 className="font-semibold">Regras de reembolso</h2>
        <div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" className="h-4 w-4" checked={Boolean(f.com_limite)} onChange={(e) => setF({ ...f, com_limite: e.target.checked })} />
            Limite por pessoa em alimentação (acima dele, exige justificativa)
          </label>
          {f.com_limite && <input className="campo mt-2 w-40" inputMode="decimal" value={s('limite')} onChange={set('limite')} />}
        </div>
        <div>
          <span className="rotulo">Reembolso de quilometragem</span>
          <select className="campo w-auto" value={s('modo_km')} onChange={set('modo_km')}>
            <option value="consumo">Consumo × preço do combustível</option>
            <option value="fixo">Valor fixo por km</option>
          </select>
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            {f.modo_km === 'fixo'
              ? <Campo rotulo="R$ por km"><input className="campo" inputMode="decimal" value={s('fixo')} onChange={set('fixo')} /></Campo>
              : <>
                <Campo rotulo="Consumo (litro por km)" dica="Ex.: 0,10 = 10 km/litro"><input className="campo" inputMode="decimal" value={s('consumo')} onChange={set('consumo')} /></Campo>
                <Campo rotulo="Preço do litro (R$)"><input className="campo" inputMode="decimal" value={s('preco')} onChange={set('preco')} /></Campo>
              </>}
          </div>
          <p className="mt-1 text-sm text-slate-500">Resultado: {brl(exemploKm)} por km · 100 km = {brl(exemploKm * 100)}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Máximo de adiantamentos por produtor no job"><input className="campo" inputMode="numeric" value={s('max')} onChange={set('max')} /></Campo>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="h-4 w-4" checked={Boolean(f.exigir)} onChange={(e) => setF({ ...f, exigir: e.target.checked })} />
          Exigir justificativa quando a despesa não tiver comprovante
        </label>
        <button className="btn-primario" onClick={salvar}>Salvar configurações</button>
      </section>

      <section className="cartao p-5">
        <h2 className="font-semibold">Categorias de despesa</h2>
        <p className="mb-3 text-sm text-slate-500">Categorias desativadas somem para novos lançamentos, mas continuam nos relatórios.</p>
        <ul className="divide-y divide-slate-100">
          {cats.map((c, i) => (
            <li key={c.id} className={`flex flex-wrap items-center gap-2 py-2 ${c.ativo ? '' : 'opacity-50'}`}>
              <div className="flex flex-col">
                <button className="text-slate-400 hover:text-slate-700 disabled:opacity-20" disabled={i === 0} onClick={() => mover(i, -1)}><ArrowUp className="h-3.5 w-3.5" /></button>
                <button className="text-slate-400 hover:text-slate-700 disabled:opacity-20" disabled={i === cats.length - 1} onClick={() => mover(i, 1)}><ArrowDown className="h-3.5 w-3.5" /></button>
              </div>
              <input className="campo min-w-[140px] flex-1" defaultValue={c.nome} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== c.nome && atualizarCat(c, { nome: e.target.value.trim() })} />
              <select className="campo w-auto text-xs" value={c.tipo} onChange={(e) => atualizarCat(c, { tipo: e.target.value as TipoCategoria })}>
                {Object.entries(NOME_TIPO).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
              </select>
              <button className="btn-fantasma btn-pequeno" onClick={() => atualizarCat(c, { ativo: !c.ativo })}>{c.ativo ? 'Desativar' : 'Ativar'}</button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <input className="campo min-w-[140px] flex-1" placeholder="Nova categoria (ex.: Hospedagem)" value={novaCat.nome} onChange={(e) => setNovaCat({ ...novaCat, nome: e.target.value })} />
          <select className="campo w-auto text-xs" value={novaCat.tipo} onChange={(e) => setNovaCat({ ...novaCat, tipo: e.target.value as TipoCategoria })}>
            {Object.entries(NOME_TIPO).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </select>
          <button className="btn-secundario" onClick={criarCat}><Plus className="h-4 w-4" /> Adicionar</button>
        </div>
      </section>
    </div>
  )
}
