import { useCallback, useEffect, useState } from 'react'
import { FileSpreadsheet, FileText, FolderDown } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../lib/auth'
import { baixar } from '../lib/baixar'
import { carregarPrestacao, listarCategorias, linksAnexos } from '../lib/dados'
import { totais, type PacotePrestacao } from '../lib/calculos'
const exp = () => import('../lib/exportar')
import { brl, data, periodo } from '../lib/formato'
import type { Categoria, Despesa } from '../lib/tipos'
import { SeloStatus } from './ui'

/** Carrega tudo de uma prestação (job, produtor, despesas, links dos anexos) */
export function usePrestacao(id: string | undefined) {
  const { empresa } = useAuth()
  const [pacote, setPacote] = useState<PacotePrestacao | null>(null)
  const [links, setLinks] = useState<Record<string, string>>({})
  const [erro, setErro] = useState<string | null>(null)

  const recarregar = useCallback(async () => {
    if (!id || !empresa) return
    try {
      const [base, categorias] = await Promise.all([carregarPrestacao(id), listarCategorias(true)])
      setPacote({ ...base, empresa, categorias })
      setLinks(await linksAnexos(base.despesas))
    } catch (e) { setErro((e as Error).message) }
  }, [id, empresa])

  useEffect(() => { recarregar() }, [recarregar])
  return { pacote, links, erro, recarregar }
}

export function CabecalhoPrestacao({ p }: { p: PacotePrestacao }) {
  return (
    <div className="cartao p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold">#{p.job.numero} – {p.job.nome}</h1>
          <p className="text-sm text-slate-500">
            {[p.job.clientes?.nome, periodo(p.job.data_inicio, p.job.data_fim), p.produtor.nome].filter(Boolean).join(' · ')}
          </p>
        </div>
        <SeloStatus status={p.prest.status} />
      </div>
      {p.adiant && (
        <p className="mt-3 rounded-lg bg-slate-50 p-2 text-sm">
          Adiantamento: <strong>{brl(p.adiant.valor)}</strong>
          {p.adiant.data && <span className="text-slate-500"> · {data(p.adiant.data)}</span>}
          {p.adiant.descricao && <span className="text-slate-500"> · {p.adiant.descricao}</span>}
        </p>
      )}
      {p.prest.status === 'reprovada' && p.prest.motivo_reprovacao && (
        <p className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-red-800"><strong>Motivo da reprovação:</strong> {p.prest.motivo_reprovacao}</p>
      )}
    </div>
  )
}

export function ResumoValores({ p }: { p: PacotePrestacao }) {
  const t = totais(p)
  const porCat = p.categorias
    .map((c) => ({ c, v: p.despesas.filter((d) => d.categoria_id === c.id).reduce((s, d) => s + Number(d.valor), 0) }))
    .filter((x) => x.v > 0)
  return (
    <div className="cartao p-4 text-sm">
      {porCat.map(({ c, v }) => (
        <div key={c.id} className="flex justify-between py-0.5 text-slate-600"><span>{c.nome}</span><span>{brl(v)}</span></div>
      ))}
      <div className="mt-2 flex justify-between border-t border-slate-100 pt-2 font-medium"><span>Total de despesas</span><span>{brl(t.total)}</span></div>
      <div className="flex justify-between text-slate-600"><span>Adiantamento</span><span>− {brl(t.adiantamento)}</span></div>
      <div className={`mt-1 flex justify-between text-base font-bold ${t.saldo > 0 ? 'text-emerald-700' : t.saldo < 0 ? 'text-red-700' : ''}`}>
        <span>{t.rotuloSaldo}</span><span>{brl(Math.abs(t.saldo))}</span>
      </div>
    </div>
  )
}

export function BotoesExportar({ p }: { p: PacotePrestacao }) {
  const [ocupado, setOcupado] = useState(false)
  const rodar = async (f: () => Promise<unknown>) => {
    setOcupado(true)
    try { await f() } catch (e) { toast.error('Não foi possível gerar o arquivo: ' + (e as Error).message) } finally { setOcupado(false) }
  }
  const temAnexo = p.despesas.some((d) => d.anexo_path)
  return (
    <div className="flex flex-wrap gap-2">
      <button className="btn-secundario btn-pequeno" disabled={ocupado} onClick={() => rodar(async () => (await exp()).exportarPDF(p))}><FileText className="h-4 w-4" /> PDF</button>
      <button className="btn-secundario btn-pequeno" disabled={ocupado} onClick={() => rodar(async () => (await exp()).exportarExcel(p))}><FileSpreadsheet className="h-4 w-4" /> Excel</button>
      {temAnexo && (
        <button className="btn-secundario btn-pequeno" disabled={ocupado} onClick={() => rodar(async () => {
          const n = await (await exp()).exportarZip(p)
          if (n) toast.success(`${n} comprovante(s) baixado(s)`); else toast.error('Não foi possível baixar os comprovantes')
        })}><FolderDown className="h-4 w-4" /> Comprovantes (ZIP)</button>
      )}
    </div>
  )
}

export function DetalhesDespesa({ d, link, onVerImagem }: { d: Despesa; link?: string; onVerImagem?: (url: string) => void }) {
  const imagem = link && d.anexo_tipo?.startsWith('image/')
  return (
    <div className="flex gap-3">
      {imagem
        ? <button onClick={() => onVerImagem?.(link!)} className="shrink-0"><img src={link} alt="Comprovante" className="h-16 w-16 rounded-lg border object-cover" /></button>
        : null}
      <div className="min-w-0 text-sm">
        <p className="text-slate-500">
          {data(d.data)} · <strong className="text-slate-900">{brl(d.valor)}</strong>
          {d.nf_numero && ` · NF ${d.nf_numero}`}
          {(d.planilha_nome || d.planilha_linha) && ` · ${[d.planilha_nome, d.planilha_linha].filter(Boolean).join(' / ')}`}
        </p>
        {d.km != null && <p className="text-slate-500">{d.origem} → {d.destino} · {d.km} km</p>}
        {d.num_pessoas != null && <p className="text-slate-500">{d.num_pessoas} pessoa(s) · {brl(Number(d.valor) / d.num_pessoas)}/pessoa</p>}
        {d.justificativa && <p className="text-amber-700">Justificativa: {d.justificativa}</p>}
        {d.justificativa_sem_anexo && <p className="text-amber-700">Sem comprovante: {d.justificativa_sem_anexo}</p>}
        {link && !imagem && (
          <button className="text-marca underline" onClick={async () => {
            try { await baixar(await (await fetch(link)).blob(), d.anexo_nome || 'comprovante.pdf') } catch (e) { toast.error((e as Error).message) }
          }}>{d.anexo_nome || 'Baixar comprovante'}</button>
        )}
      </div>
    </div>
  )
}

export function categoriasDaPrestacao(categorias: Categoria[], despesas: Despesa[]) {
  return categorias.filter((c) => c.ativo || despesas.some((d) => d.categoria_id === c.id))
}
