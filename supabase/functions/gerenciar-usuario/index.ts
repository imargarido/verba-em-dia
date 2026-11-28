// Cria, edita, desativa e reativa usuários de uma empresa.
// Admin: qualquer papel. Gestor: só produtores. Sempre dentro da própria empresa.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { cors, json } from '../_shared/cors.ts'

const PAPEIS = ['admin', 'gestor', 'produtor']

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const servico = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
    const token = (req.headers.get('Authorization') || '').replace('Bearer ', '')
    const { data: u } = await servico.auth.getUser(token)
    if (!u?.user) return json({ error: 'Não autenticado' }, 401)

    const { data: eu } = await servico.from('perfis').select('*').eq('id', u.user.id).single()
    if (!eu || !eu.ativo || !['admin', 'gestor'].includes(eu.papel)) return json({ error: 'Sem permissão' }, 403)
    const souAdmin = eu.papel === 'admin'

    const b = await req.json()
    const acao = String(b.acao || '')

    if (acao === 'criar') {
      const papel = String(b.papel || 'produtor')
      if (!PAPEIS.includes(papel)) return json({ error: 'Perfil inválido' })
      if (!souAdmin && papel !== 'produtor') return json({ error: 'Gestores só cadastram produtores' })
      const email = String(b.email || '').trim().toLowerCase()
      const nome = String(b.nome || '').trim()
      if (!email || !nome || String(b.senha || '').length < 6) return json({ error: 'Preencha nome, e-mail e senha (mínimo 6 caracteres)' })
      const { data: criado, error } = await servico.auth.admin.createUser({
        email, password: String(b.senha), email_confirm: true, user_metadata: { nome },
      })
      if (error) {
        const msg = /already|registered|exists/i.test(error.message) ? 'Este e-mail já está cadastrado no Verba em Dia.' : error.message
        return json({ error: msg })
      }
      const { error: e2 } = await servico.from('perfis').insert({
        id: criado.user.id, empresa_id: eu.empresa_id, nome, email, telefone: b.telefone || null, papel,
      })
      if (e2) { await servico.auth.admin.deleteUser(criado.user.id); return json({ error: e2.message }) }
      return json({ ok: true, id: criado.user.id })
    }

    // Demais ações agem sobre um usuário existente da mesma empresa
    const { data: alvo } = await servico.from('perfis').select('*').eq('id', b.user_id).single()
    if (!alvo || alvo.empresa_id !== eu.empresa_id) return json({ error: 'Usuário não encontrado' })
    if (!souAdmin && alvo.papel !== 'produtor') return json({ error: 'Sem permissão para este usuário' })
    if (alvo.id === eu.id && acao !== 'atualizar') return json({ error: 'Você não pode desativar a si mesmo' })

    if (acao === 'atualizar') {
      const mudanca: Record<string, unknown> = {}
      if (b.nome) mudanca.nome = String(b.nome).trim()
      if (b.telefone !== undefined) mudanca.telefone = b.telefone || null
      if (b.papel && b.papel !== alvo.papel) {
        if (!souAdmin || !PAPEIS.includes(b.papel)) return json({ error: 'Sem permissão para mudar o perfil' })
        if (alvo.id === eu.id) return json({ error: 'Você não pode mudar o próprio perfil' })
        mudanca.papel = b.papel
      }
      if (Object.keys(mudanca).length) {
        const { error } = await servico.from('perfis').update(mudanca).eq('id', alvo.id)
        if (error) return json({ error: error.message })
      }
      if (b.senha) {
        if (String(b.senha).length < 6) return json({ error: 'A senha precisa ter pelo menos 6 caracteres' })
        const { error } = await servico.auth.admin.updateUserById(alvo.id, { password: String(b.senha) })
        if (error) return json({ error: error.message })
      }
      return json({ ok: true })
    }

    if (acao === 'desativar' || acao === 'reativar') {
      const ativo = acao === 'reativar'
      await servico.from('perfis').update({ ativo }).eq('id', alvo.id)
      // bloqueia/desbloqueia o login
      await servico.auth.admin.updateUserById(alvo.id, { ban_duration: ativo ? 'none' : '876000h' })
      return json({ ok: true })
    }

    return json({ error: 'Ação inválida' })
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
