import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { listarPerfis } from '../../lib/dados'
import type { Papel, Perfil } from '../../lib/tipos'
import { NOME_PAPEL } from '../../lib/tipos'
import { Campo, Carregando, Modal, Titulo, Vazio } from '../../components/ui'
import { confirmar } from '../../components/Confirmar'

interface FormUsuario { id?: string; nome: string; email: string; telefone: string; papel: Papel; senha: string }
const VAZIO: FormUsuario = { nome: '', email: '', telefone: '', papel: 'produtor', senha: '' }

async function chamar(corpo: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('gerenciar-usuario', { body: corpo })
  if (error) {
    let msg = error.message
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error } catch { /* ignora */ }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data
}

export default function Equipe() {
  const { perfil } = useAuth()
  const admin = perfil?.papel === 'admin'
  const [usuarios, setUsuarios] = useState<Perfil[] | null>(null)
  const [aba, setAba] = useState<Papel>('produtor')
  const [f, setF] = useState<FormUsuario | null>(null)
  const [salvando, setSalvando] = useState(false)

  const carregar = () => listarPerfis().then(setUsuarios)
  useEffect(() => { carregar() }, [])

  async function salvar() {
    if (!f) return
    if (!f.nome.trim() || (!f.id && (!f.email.trim() || f.senha.length < 6))) return toast.error('Preencha nome, e-mail e senha (mínimo 6 caracteres)')
    if (f.id && f.senha && f.senha.length < 6) return toast.error('A nova senha precisa ter pelo menos 6 caracteres')
    setSalvando(true)
    try {
      if (f.id) await chamar({ acao: 'atualizar', user_id: f.id, nome: f.nome.trim(), telefone: f.telefone.trim() || null, papel: f.papel, senha: f.senha || undefined })
      else await chamar({ acao: 'criar', nome: f.nome.trim(), email: f.email.trim().toLowerCase(), telefone: f.telefone.trim() || null, papel: f.papel, senha: f.senha })
      toast.success(f.id ? 'Dados atualizados' : `${NOME_PAPEL[f.papel]} cadastrado(a). Passe o e-mail e a senha para a pessoa.`)
      setF(null); carregar()
    } catch (e) { toast.error((e as Error).message) } finally { setSalvando(false) }
  }

  async function alternarAtivo(u: Perfil) {
    if (u.ativo && !(await confirmar(`Desativar ${u.nome}? A pessoa não conseguirá mais entrar. O histórico é mantido.`, { botao: 'Desativar', perigo: true }))) return
    try { await chamar({ acao: u.ativo ? 'desativar' : 'reativar', user_id: u.id }); toast.success(u.ativo ? 'Usuário desativado' : 'Usuário reativado'); carregar() }
    catch (e) { toast.error((e as Error).message) }
  }

  if (!usuarios) return <Carregando />
  const abas: Papel[] = admin ? ['produtor', 'gestor', 'admin'] : ['produtor']
  const lista = usuarios.filter((u) => u.papel === aba)
  const podeEditar = (u: Perfil) => admin || u.papel === 'produtor'

  return (
    <div>
      <Titulo
        sub={admin ? 'Administradores fazem tudo. Gestores cuidam de jobs, validações, relatórios e produtores.' : 'Cadastre e gerencie os produtores.'}
        acao={<button className="btn-primario" onClick={() => setF({ ...VAZIO, papel: aba })}><Plus className="h-4 w-4" /> Novo {NOME_PAPEL[aba].toLowerCase()}</button>}>
        Equipe
      </Titulo>
      {abas.length > 1 && (
        <div className="mb-4 flex gap-1 rounded-lg bg-slate-100 p-1">
          {abas.map((a) => (
            <button key={a} onClick={() => setAba(a)} className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium ${aba === a ? 'bg-white shadow-sm' : 'text-slate-600'}`}>
              {a === 'produtor' ? 'Produtores' : a === 'gestor' ? 'Gestores' : 'Administradores'} ({usuarios.filter((u) => u.papel === a).length})
            </button>
          ))}
        </div>
      )}
      <div className="cartao divide-y divide-slate-100">
        {lista.length === 0 && <Vazio>Ninguém cadastrado aqui ainda.</Vazio>}
        {lista.map((u) => (
          <div key={u.id} className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${u.ativo ? '' : 'opacity-60'}`}>
            <div>
              <p className="font-medium">{u.nome} {!u.ativo && <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-xs">Desativado</span>}</p>
              <p className="text-sm text-slate-500">{u.email}{u.telefone ? ' · ' + u.telefone : ''}</p>
            </div>
            {podeEditar(u) && u.id !== perfil?.id && (
              <div className="flex gap-2">
                <button className="btn-secundario btn-pequeno" onClick={() => setF({ id: u.id, nome: u.nome, email: u.email, telefone: u.telefone || '', papel: u.papel, senha: '' })}>Editar</button>
                <button className="btn-fantasma btn-pequeno" onClick={() => alternarAtivo(u)}>{u.ativo ? 'Desativar' : 'Reativar'}</button>
              </div>
            )}
          </div>
        ))}
      </div>

      <Modal aberto={!!f} titulo={f?.id ? 'Editar usuário' : `Novo ${NOME_PAPEL[f?.papel || 'produtor'].toLowerCase()}`} onFechar={() => setF(null)}>
        {f && (
          <div className="space-y-3">
            <Campo rotulo="Nome *"><input className="campo" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></Campo>
            <Campo rotulo="E-mail *"><input className="campo" type="email" disabled={!!f.id} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Campo>
            <Campo rotulo="Telefone"><input className="campo" type="tel" value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} /></Campo>
            {admin && (
              <Campo rotulo="Perfil *">
                <select className="campo" value={f.papel} onChange={(e) => setF({ ...f, papel: e.target.value as Papel })}>
                  <option value="produtor">Produtor(a)</option><option value="gestor">Gestor</option><option value="admin">Administrador</option>
                </select>
              </Campo>
            )}
            <Campo rotulo={f.id ? 'Nova senha (deixe vazio para manter)' : 'Senha inicial *'} dica="Mínimo de 6 caracteres. A pessoa pode trocar depois em Meus dados.">
              <input className="campo" type="text" autoComplete="new-password" value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} />
            </Campo>
            <button className="btn-primario w-full" disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : f.id ? 'Salvar' : 'Cadastrar'}</button>
          </div>
        )}
      </Modal>
    </div>
  )
}
