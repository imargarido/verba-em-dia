import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { supabase, traduzirErro } from '../../lib/supabase'
import { Campo } from '../../components/ui'
import { CaixaAcesso } from './Entrar'

export default function CriarConta() {
  const [f, setF] = useState({ empresa: '', nome: '', telefone: '', email: '', senha: '' })
  const [enviando, setEnviando] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  async function criar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    const { data, error } = await supabase.auth.signUp({
      email: f.email.trim(), password: f.senha,
      options: {
        data: { nome_empresa: f.empresa.trim(), nome: f.nome.trim(), telefone: f.telefone.trim() },
        emailRedirectTo: window.location.origin,
      },
    })
    setEnviando(false)
    if (error) return toast.error(traduzirErro(error.message))
    if (!data.session) setConfirmar(true) // projeto exige confirmação de e-mail
  }

  if (confirmar)
    return (
      <CaixaAcesso titulo="Confirme seu e-mail" sub={`Enviamos um link para ${f.email}. Clique nele para ativar a conta da ${f.empresa}.`}>
        <Link to="/entrar" className="btn-secundario w-full">Voltar para o login</Link>
      </CaixaAcesso>
    )

  return (
    <CaixaAcesso titulo="Criar conta da empresa" sub="Você será o administrador. Depois cadastra gestores e produtores.">
      <form onSubmit={criar} className="space-y-3">
        <Campo rotulo="Nome da empresa *"><input className="campo" required value={f.empresa} onChange={set('empresa')} /></Campo>
        <Campo rotulo="Seu nome *"><input className="campo" required value={f.nome} onChange={set('nome')} /></Campo>
        <Campo rotulo="Telefone"><input className="campo" type="tel" value={f.telefone} onChange={set('telefone')} /></Campo>
        <Campo rotulo="E-mail *"><input className="campo" type="email" required value={f.email} onChange={set('email')} /></Campo>
        <Campo rotulo="Senha *" dica="Mínimo de 6 caracteres"><input className="campo" type="password" minLength={6} required value={f.senha} onChange={set('senha')} /></Campo>
        <button className="btn-primario w-full" disabled={enviando}>{enviando ? 'Criando…' : 'Criar conta'}</button>
      </form>
      <p className="mt-4 text-center text-sm"><Link to="/entrar" className="text-slate-500 hover:text-marca">Já tenho conta</Link></p>
    </CaixaAcesso>
  )
}
