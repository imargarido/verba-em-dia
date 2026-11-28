import { useEffect, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { supabase, traduzirErro } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { Campo, Carregando } from '../../components/ui'
import { CaixaAcesso } from './Entrar'

/** Usuário logado sem empresa: conclui o cadastro (criado no "Criar conta") */
export default function SemEmpresa() {
  const { sessao, recarregar, sair } = useAuth()
  const meta = (sessao?.user.user_metadata || {}) as { nome_empresa?: string; nome?: string; telefone?: string }
  const [empresa, setEmpresa] = useState(meta.nome_empresa || '')
  const [nome, setNome] = useState(meta.nome || '')
  const [auto, setAuto] = useState(Boolean(meta.nome_empresa && meta.nome))
  const tentou = useRef(false)

  async function criar(nomeEmpresa: string, nomeUsuario: string) {
    const { error } = await supabase.rpc('criar_empresa', { p_nome_empresa: nomeEmpresa, p_nome_usuario: nomeUsuario, p_telefone: meta.telefone || null })
    if (error) { toast.error(traduzirErro(error.message)); setAuto(false); return }
    await recarregar()
  }

  useEffect(() => {
    if (auto && !tentou.current) { tentou.current = true; criar(meta.nome_empresa!, meta.nome!) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto])

  if (auto) return <Carregando tela />

  const enviar = (e: FormEvent) => { e.preventDefault(); criar(empresa.trim(), nome.trim()) }
  return (
    <CaixaAcesso titulo="Concluir cadastro" sub="Sua conta ainda não está ligada a uma empresa. Se você é produtor, peça à sua empresa para cadastrar seu e-mail.">
      <form onSubmit={enviar} className="space-y-3">
        <Campo rotulo="Nome da empresa *"><input className="campo" required value={empresa} onChange={(e) => setEmpresa(e.target.value)} /></Campo>
        <Campo rotulo="Seu nome *"><input className="campo" required value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>
        <button className="btn-primario w-full">Criar minha empresa</button>
      </form>
      <button className="btn-fantasma mt-3 w-full" onClick={sair}>Sair</button>
    </CaixaAcesso>
  )
}
