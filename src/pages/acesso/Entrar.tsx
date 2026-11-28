import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { supabase, traduzirErro } from '../../lib/supabase'
import { LogoProduto } from '../../components/Marca'
import { Campo } from '../../components/ui'

export function CaixaAcesso({ titulo, sub, children }: { titulo: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-teal-50 via-white to-slate-100 px-4 py-10">
      <div className="mb-6"><LogoProduto /></div>
      <div className="cartao w-full max-w-sm p-6">
        <h1 className="text-xl font-bold">{titulo}</h1>
        {sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}
        <div className="mt-5">{children}</div>
      </div>
    </div>
  )
}

export default function Entrar() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function entrar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha })
    setEnviando(false)
    if (error) toast.error(traduzirErro(error.message))
  }

  return (
    <CaixaAcesso titulo="Entrar" sub="Prestação de contas de eventos, do adiantamento à aprovação.">
      <form onSubmit={entrar} className="space-y-4">
        <Campo rotulo="E-mail"><input className="campo" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
        <Campo rotulo="Senha"><input className="campo" type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} /></Campo>
        <button className="btn-primario w-full" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
      </form>
      <div className="mt-4 flex justify-between text-sm">
        <Link to="/esqueci-senha" className="text-slate-500 hover:text-marca">Esqueci a senha</Link>
        <Link to="/criar-conta" className="font-medium text-marca">Criar conta da empresa</Link>
      </div>
      <p className="mt-4 text-xs text-slate-400">Produtores: sua conta é criada pela sua empresa.</p>
    </CaixaAcesso>
  )
}
