import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, configurado } from './supabase'
import type { Empresa, Perfil } from './tipos'

interface AuthCtx {
  carregando: boolean
  sessao: Session | null
  perfil: Perfil | null
  empresa: Empresa | null
  donoPlataforma: boolean
  recarregar: () => Promise<void>
  sair: () => Promise<void>
}

const Ctx = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [carregando, setCarregando] = useState(true)
  const [sessao, setSessao] = useState<Session | null>(null)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [empresa, setEmpresa] = useState<Empresa | null>(null)
  const [donoPlataforma, setDono] = useState(false)

  const carregarDados = useCallback(async (s: Session | null) => {
    if (!s) { setPerfil(null); setEmpresa(null); setDono(false); return }
    const uid = s.user.id
    const [{ data: p }, { data: d }] = await Promise.all([
      supabase.from('perfis').select('*').eq('id', uid).maybeSingle(),
      supabase.from('plataforma_admins').select('user_id').eq('user_id', uid).maybeSingle(),
    ])
    setPerfil(p as Perfil | null)
    setDono(Boolean(d))
    if (p) {
      const { data: e } = await supabase.from('empresas').select('*').eq('id', p.empresa_id).maybeSingle()
      setEmpresa(e as Empresa | null)
    } else setEmpresa(null)
  }, [])

  useEffect(() => {
    if (!configurado) { setCarregando(false); return }
    supabase.auth.getSession().then(async ({ data }) => {
      setSessao(data.session)
      await carregarDados(data.session)
      setCarregando(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((evento, s) => {
      setSessao(s)
      if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT' || evento === 'USER_UPDATED') {
        // fora do callback para evitar travar o cliente do Supabase
        setTimeout(() => { carregarDados(s) }, 0)
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [carregarDados])

  // Aplica a cor da empresa em todo o app
  useEffect(() => {
    const cor = /^#[0-9a-f]{6}$/i.test(empresa?.cor_primaria || '') ? empresa!.cor_primaria : '#8db5f2'
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16))
    const raiz = document.documentElement.style
    raiz.setProperty('--cor-marca', cor)
    raiz.setProperty('--cor-sobre-marca', 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#0b0b0d' : '#ffffff')
  }, [empresa?.cor_primaria])

  const recarregar = useCallback(async () => { await carregarDados(sessao) }, [carregarDados, sessao])
  const sair = useCallback(async () => { await supabase.auth.signOut() }, [])

  return (
    <Ctx.Provider value={{ carregando, sessao, perfil, empresa, donoPlataforma, recarregar, sair }}>
      {children}
    </Ctx.Provider>
  )
}

export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth fora do AuthProvider')
  return c
}

export const ehGestor = (p: Perfil | null) => p?.papel === 'admin' || p?.papel === 'gestor'
