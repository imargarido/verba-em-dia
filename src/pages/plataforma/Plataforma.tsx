import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { supabase, ok } from '../../lib/supabase'
import { data } from '../../lib/formato'
import type { Empresa, Perfil } from '../../lib/tipos'
import { Carregando, Titulo, Vazio } from '../../components/ui'

/** Painel do dono do produto: todas as empresas clientes */
export default function Plataforma() {
  const [empresas, setEmpresas] = useState<Empresa[] | null>(null)
  const [perfis, setPerfis] = useState<Perfil[]>([])

  async function carregar() {
    const [e, p] = await Promise.all([
      supabase.from('empresas').select('*').order('criado_em', { ascending: false }).then(ok) as Promise<Empresa[]>,
      supabase.from('perfis').select('*').then(ok) as Promise<Perfil[]>,
    ])
    setEmpresas(e); setPerfis(p)
  }
  useEffect(() => { carregar() }, [])

  async function atualizar(e: Empresa, mudanca: Partial<Empresa>) {
    const { error } = await supabase.from('empresas').update(mudanca).eq('id', e.id)
    if (error) return toast.error(error.message)
    toast.success('Empresa atualizada'); carregar()
  }

  if (!empresas) return <Carregando />
  return (
    <div>
      <Titulo sub={`${empresas.length} empresa(s) · ${perfis.length} usuário(s)`}>Plataforma</Titulo>
      <div className="cartao divide-y divide-slate-100">
        {empresas.length === 0 && <Vazio>Nenhuma empresa cadastrada.</Vazio>}
        {empresas.map((e) => {
          const us = perfis.filter((p) => p.empresa_id === e.id)
          const admin = us.find((p) => p.papel === 'admin')
          return (
            <div key={e.id} className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${e.ativo ? '' : 'opacity-60'}`}>
              <div>
                <p className="font-medium">{e.nome}</p>
                <p className="text-sm text-slate-500">
                  Desde {data(e.criado_em)} · {us.filter((p) => p.papel === 'produtor').length} produtor(es) · {us.filter((p) => p.papel !== 'produtor').length} gestor(es)
                  {admin ? ` · ${admin.nome} (${admin.email})` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select className="campo w-auto text-xs" value={e.plano} onChange={(ev) => atualizar(e, { plano: ev.target.value })}>
                  <option value="teste">Teste</option><option value="basico">Básico</option><option value="profissional">Profissional</option><option value="cortesia">Cortesia</option>
                </select>
                <button className="btn-secundario btn-pequeno" onClick={() => atualizar(e, { ativo: !e.ativo })}>{e.ativo ? 'Suspender' : 'Reativar'}</button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
