import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { useAuth } from '../lib/auth'
import { supabase, traduzirErro } from '../lib/supabase'
import { NOME_PAPEL } from '../lib/tipos'
import { Campo, Titulo } from '../components/ui'

export default function MeusDados() {
  const { perfil, sessao, recarregar } = useAuth()
  const [nome, setNome] = useState(perfil?.nome || '')
  const [telefone, setTelefone] = useState(perfil?.telefone || '')
  const [senha, setSenha] = useState('')

  async function salvar(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.rpc('atualizar_meu_perfil', { p_nome: nome.trim(), p_telefone: telefone.trim() || null })
    if (error) return toast.error(traduzirErro(error.message))
    await recarregar(); toast.success('Dados atualizados')
  }
  async function trocarSenha(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.auth.updateUser({ password: senha })
    if (error) return toast.error(traduzirErro(error.message))
    setSenha(''); toast.success('Senha alterada')
  }

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <Titulo sub={`${sessao?.user.email}${perfil ? ' · ' + NOME_PAPEL[perfil.papel] : ''}`}>Meus dados</Titulo>
      {perfil && (
        <form onSubmit={salvar} className="cartao space-y-4 p-5">
          <Campo rotulo="Nome"><input className="campo" required value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>
          <Campo rotulo="Telefone"><input className="campo" value={telefone} onChange={(e) => setTelefone(e.target.value)} /></Campo>
          <button className="btn-primario">Salvar</button>
        </form>
      )}
      <form onSubmit={trocarSenha} className="cartao space-y-4 p-5">
        <Campo rotulo="Nova senha" dica="Mínimo de 6 caracteres"><input className="campo" type="password" minLength={6} required value={senha} onChange={(e) => setSenha(e.target.value)} /></Campo>
        <button className="btn-secundario">Trocar senha</button>
      </form>
    </div>
  )
}
