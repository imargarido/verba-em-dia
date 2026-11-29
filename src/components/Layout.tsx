import { NavLink, Outlet, Link } from 'react-router-dom'
import { useState } from 'react'
import { LogOut, Menu, User, X } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { LogoEmpresa } from './Marca'
import { modoDemo } from '../lib/supabase'
import { restaurarExemplos } from '../lib/demo/cliente'
import { confirmar } from './Confirmar'

export interface ItemMenu { para: string; rotulo: string; fim?: boolean }

export function Layout({ menu }: { menu: ItemMenu[] }) {
  const { perfil, sair } = useAuth()
  const [aberto, setAberto] = useState(false)
  const link = ({ isActive }: { isActive: boolean }) =>
    `block rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-marca/10 text-marca' : 'text-slate-600 hover:bg-slate-100'}`
  return (
    <div className="min-h-screen">
      {modoDemo && (
        <div className="border-b border-slate-200 bg-slate-100 px-4 py-1.5 text-center text-xs text-slate-600">
          Versão de teste: os dados ficam só neste navegador. Use o botão de sair para trocar de perfil.{' '}
          <button className="underline" onClick={async () => (await confirmar('Apagar tudo o que foi feito e voltar aos dados de exemplo?', { botao: 'Restaurar', perigo: true })) && restaurarExemplos()}>Restaurar exemplos</button>
        </div>
      )}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
          {menu.length > 1 && (
            <button className="btn-fantasma btn-pequeno md:hidden" onClick={() => setAberto(!aberto)} aria-label="Menu">
              {aberto ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          )}
          <Link to="/"><LogoEmpresa /></Link>
          <nav className="ml-4 hidden gap-1 md:flex">
            {menu.length > 1 && menu.map((m) => <NavLink key={m.para} to={m.para} end={m.fim} className={link}>{m.rotulo}</NavLink>)}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <Link to="/meus-dados" className="btn-fantasma btn-pequeno" title="Meus dados">
              <User className="h-4 w-4" /><span className="hidden sm:inline">{perfil?.nome.split(' ')[0]}</span>
            </Link>
            <button className="btn-fantasma btn-pequeno" onClick={sair} title="Sair"><LogOut className="h-4 w-4" /></button>
          </div>
        </div>
        {aberto && (
          <nav className="space-y-1 border-t border-slate-100 px-4 py-2 md:hidden" onClick={() => setAberto(false)}>
            {menu.map((m) => <NavLink key={m.para} to={m.para} end={m.fim} className={link}>{m.rotulo}</NavLink>)}
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 pb-24">
        <Outlet />
      </main>
      <footer className="pb-6 text-center text-xs text-slate-400">Verba em Dia</footer>
    </div>
  )
}
