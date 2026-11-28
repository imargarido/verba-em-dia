import { useAuth } from '../lib/auth'

export function LogoProduto({ claro = false }: { claro?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 font-bold tracking-tight">
      <svg viewBox="0 0 64 64" className="h-7 w-7" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#0f766e" /><path d="M18 33l9 9 19-20" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span className={claro ? 'text-white' : 'text-slate-900'}>Verba em Dia</span>
    </span>
  )
}

/** Logo da empresa cliente (se houver) ou o nome dela */
export function LogoEmpresa() {
  const { empresa } = useAuth()
  if (!empresa) return <LogoProduto />
  return (
    <span className="inline-flex items-center gap-2">
      {empresa.logo_url
        ? <img src={empresa.logo_url} alt={empresa.nome} className="h-8 max-w-[140px] object-contain" />
        : <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-marca text-sm font-bold text-white">{empresa.nome.slice(0, 1).toUpperCase()}</span>}
      <span className="hidden font-semibold text-slate-800 sm:inline">{empresa.nome}</span>
    </span>
  )
}
