// Envia avisos por e-mail (Resend) quando uma prestação é enviada, aprovada ou reprovada.
// Sem RESEND_API_KEY configurada, não faz nada (o app continua funcionando).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { cors, json } from '../_shared/cors.ts'

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const chave = Deno.env.get('RESEND_API_KEY')
    if (!chave) return json({ ok: true, enviado: false, motivo: 'e-mail não configurado' })
    const remetente = Deno.env.get('EMAIL_REMETENTE') || 'Verba em Dia <onboarding@resend.dev>'
    const appUrl = Deno.env.get('APP_URL') || ''

    const servico = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
    const token = (req.headers.get('Authorization') || '').replace('Bearer ', '')
    const { data: u } = await servico.auth.getUser(token)
    if (!u?.user) return json({ error: 'Não autenticado' }, 401)

    const { prestacao_id, evento } = await req.json()
    const { data: p } = await servico.from('prestacoes').select('*, jobs(numero, nome), despesas(valor)').eq('id', prestacao_id).single()
    if (!p) return json({ error: 'Prestação não encontrada' })
    const { data: quem } = await servico.from('perfis').select('*').eq('id', u.user.id).single()
    // só quem participa da prestação (produtor dela ou gestor da empresa) pode disparar
    if (!quem || quem.empresa_id !== p.empresa_id || (quem.papel === 'produtor' && quem.id !== p.produtor_id)) return json({ error: 'Sem permissão' }, 403)
    // o evento precisa bater com o status atual (evita avisos falsos)
    if (evento !== p.status) return json({ ok: true, enviado: false })

    const { data: empresa } = await servico.from('empresas').select('nome').eq('id', p.empresa_id).single()
    const { data: produtor } = await servico.from('perfis').select('nome, email').eq('id', p.produtor_id).single()
    const total = (p.despesas || []).reduce((s: number, d: { valor: number }) => s + Number(d.valor), 0)
    const job = `#${p.jobs?.numero} – ${p.jobs?.nome}`

    let para: string[] = []
    let assunto = ''
    let corpo = ''
    if (evento === 'enviada') {
      const { data: gestores } = await servico.from('perfis').select('email').eq('empresa_id', p.empresa_id).in('papel', ['admin', 'gestor']).eq('ativo', true)
      para = (gestores || []).map((g: { email: string }) => g.email)
      assunto = `Prestação para validar: ${produtor?.nome} · ${job}`
      corpo = `<p><strong>${esc(produtor?.nome || '')}</strong> enviou a prestação de contas do job <strong>${esc(job)}</strong>, no total de <strong>${brl(total)}</strong>.</p>
        ${appUrl ? `<p><a href="${appUrl}/validacoes/${p.id}">Abrir para validar</a></p>` : ''}`
    } else if (evento === 'aprovada') {
      para = [produtor!.email]
      assunto = `Prestação aprovada · ${job}`
      corpo = `<p>Olá, ${esc(produtor?.nome || '')}. Sua prestação de contas do job <strong>${esc(job)}</strong> (${brl(total)}) foi <strong>aprovada</strong>.</p>`
    } else if (evento === 'reprovada') {
      para = [produtor!.email]
      assunto = `Prestação precisa de ajustes · ${job}`
      corpo = `<p>Olá, ${esc(produtor?.nome || '')}. Sua prestação de contas do job <strong>${esc(job)}</strong> foi <strong>reprovada</strong>.</p>
        <p><strong>Motivo:</strong> ${esc(p.motivo_reprovacao || '')}</p>
        <p>Corrija e reenvie${appUrl ? `: <a href="${appUrl}/prestacao/${p.id}">abrir prestação</a>` : ''}.</p>`
    } else return json({ error: 'Evento inválido' })

    if (!para.length) return json({ ok: true, enviado: false })
    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#0f172a">${corpo}
      <p style="color:#64748b;font-size:12px;margin-top:24px">${esc(empresa?.nome || '')} · enviado pelo Verba em Dia</p></div>`
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: remetente, to: para, subject: assunto, html }),
    })
    return json({ ok: r.ok, enviado: r.ok })
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
