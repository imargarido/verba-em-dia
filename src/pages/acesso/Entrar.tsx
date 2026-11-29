import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { supabase, traduzirErro, modoDemo } from '../../lib/supabase'
import { CONTAS_DEMO, SENHA_DEMO } from '../../lib/demo/exemplos'
import { restaurarExemplos } from '../../lib/demo/cliente'
import { LogoProduto } from '../../components/Marca'
import { Campo } from '../../components/ui'
import { confirmar } from '../../components/Confirmar'

export function CaixaAcesso({ titulo, sub, children }: { titulo: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,#1f2a3d_0%,#0b0b0d_60%)] px-4 py-10">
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

  async function entrar(e: FormEvent | null, contaDemo?: string) {
    e?.preventDefault()
    setEnviando(true)
    const { error } = await supabase.auth.signInWithPassword(contaDemo ? { email: contaDemo, password: SENHA_DEMO } : { email: email.trim(), password: senha })
    setEnviando(false)
    if (error) toast.error(traduzirErro(error.message))
  }

  return (
    <CaixaAcesso titulo="Entrar" sub="Prestação de contas de eventos, do adiantamento à aprovação.">
      {modoDemo && (
        <div className="mb-5 space-y-2">
          <p className="rounded-lg border border-marca/30 bg-marca/10 p-2 text-xs text-slate-700">Versão de teste: os dados ficam só neste navegador. Escolha um perfil para entrar:</p>
          {CONTAS_DEMO.map((c) => (
            <button key={c.email} type="button" disabled={enviando} onClick={() => entrar(null, c.email)} className="w-full rounded-lg border border-slate-200 p-3 text-left hover:border-marca hover:bg-marca/5">
              <p className="text-sm font-semibold">{c.papel} <span className="font-normal text-slate-500">· {c.nome}</span></p>
              <p className="text-xs text-slate-500">{c.descricao}</p>
            </button>
          ))}
          <p className="pt-2 text-center text-xs text-slate-400">ou entre com e-mail e senha (todas as contas de teste usam a senha {SENHA_DEMO})</p>
        </div>
      )}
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
      {modoDemo && <button type="button" className="mt-3 text-xs text-slate-400 underline" onClick={async () => (await confirmar('Apagar tudo o que foi feito e voltar aos dados de exemplo?', { botao: 'Restaurar', perigo: true })) && restaurarExemplos()}>Restaurar dados de exemplo</button>}
    </CaixaAcesso>
  )
}
