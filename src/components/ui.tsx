import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { StatusPrestacao, StatusJob } from '../lib/tipos'
import { NOME_STATUS, NOME_STATUS_JOB } from '../lib/tipos'

export function Carregando({ tela = false }: { tela?: boolean }) {
  return (
    <div className={`flex items-center justify-center text-slate-400 ${tela ? 'min-h-screen' : 'py-16'}`}>
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-marca" />
    </div>
  )
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="py-10 text-center text-sm text-slate-500">{children}</p>
}

const COR_STATUS: Record<StatusPrestacao, string> = {
  rascunho: 'bg-slate-100 text-slate-700',
  enviada: 'bg-amber-100 text-amber-800',
  em_analise: 'bg-blue-100 text-blue-800',
  aprovada: 'bg-emerald-100 text-emerald-800',
  reprovada: 'bg-red-100 text-red-800',
}
export function SeloStatus({ status }: { status: StatusPrestacao }) {
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${COR_STATUS[status]}`}>{NOME_STATUS[status]}</span>
}
const COR_JOB: Record<StatusJob, string> = {
  ativo: 'bg-emerald-100 text-emerald-800', encerrado: 'bg-amber-100 text-amber-800', finalizado: 'bg-slate-200 text-slate-700',
}
export function SeloJob({ status }: { status: StatusJob }) {
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${COR_JOB[status]}`}>{NOME_STATUS_JOB[status]}</span>
}

export function Modal({ aberto, titulo, onFechar, children, largura = 'max-w-lg' }: {
  aberto: boolean; titulo: string; onFechar: () => void; children: ReactNode; largura?: string
}) {
  useEffect(() => {
    if (!aberto) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onFechar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [aberto, onFechar])
  if (!aberto) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm p-0 sm:items-center sm:p-4" onClick={onFechar}>
      <div className={`max-h-[92vh] w-full ${largura} overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          <button className="btn-fantasma btn-pequeno" onClick={onFechar} aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Campo({ rotulo, children, dica }: { rotulo: string; children: ReactNode; dica?: string }) {
  return (
    <label className="block">
      <span className="rotulo">{rotulo}</span>
      {children}
      {dica && <span className="mt-1 block text-xs text-slate-500">{dica}</span>}
    </label>
  )
}

export function Titulo({ children, acao, sub }: { children: ReactNode; acao?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{children}</h1>
        {sub && <p className="mt-0.5 text-sm text-slate-500">{sub}</p>}
      </div>
      {acao}
    </div>
  )
}
