import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { supabase, traduzirErro } from '../../lib/supabase'
import { Campo } from '../../components/ui'
import { CaixaAcesso } from './Entrar'

export function EsqueciSenha() {
  const [email, setEmail] = useState('')
  const [enviado, setEnviado] = useState(false)
  async function enviar(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/nova-senha` })
    if (error) return toast.error(traduzirErro(error.message))
    setEnviado(true)
  }
  return (
    <CaixaAcesso titulo="Recuperar senha" sub={enviado ? 'Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha.' : 'Informe seu e-mail.'}>
      {!enviado && (
        <form onSubmit={enviar} className="space-y-4">
          <Campo rotulo="E-mail"><input className="campo" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
          <button className="btn-primario w-full">Enviar link</button>
        </form>
      )}
      <p className="mt-4 text-center text-sm"><Link to="/entrar" className="text-slate-500 hover:text-marca">Voltar</Link></p>
    </CaixaAcesso>
  )
}

export function NovaSenha() {
  const [senha, setSenha] = useState('')
  const nav = useNavigate()
  async function salvar(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.auth.updateUser({ password: senha })
    if (error) return toast.error(traduzirErro(error.message))
    toast.success('Senha alterada')
    nav('/')
  }
  return (
    <CaixaAcesso titulo="Nova senha">
      <form onSubmit={salvar} className="space-y-4">
        <Campo rotulo="Nova senha" dica="Mínimo de 6 caracteres"><input className="campo" type="password" minLength={6} required value={senha} onChange={(e) => setSenha(e.target.value)} /></Campo>
        <button className="btn-primario w-full">Salvar</button>
      </form>
    </CaixaAcesso>
  )
}
