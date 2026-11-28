import { supabase, ok } from './supabase'
import type { Adiantamento, Categoria, Despesa, Job, Perfil, Prestacao } from './tipos'

export async function listarCategorias(todas = false): Promise<Categoria[]> {
  let q = supabase.from('categorias').select('*').order('ordem')
  if (!todas) q = q.eq('ativo', true)
  return ok(await q) as Categoria[]
}

export async function listarPerfis(): Promise<Perfil[]> {
  return ok(await supabase.from('perfis').select('*').order('nome')) as Perfil[]
}

export async function carregarPrestacao(id: string) {
  const prest = ok(await supabase.from('prestacoes').select('*').eq('id', id).single()) as Prestacao
  const [job, despesas, adiant, produtor] = await Promise.all([
    supabase.from('jobs').select('*, clientes(nome)').eq('id', prest.job_id).single().then(ok) as Promise<Job>,
    supabase.from('despesas').select('*').eq('prestacao_id', id).order('data').order('criado_em').then(ok) as Promise<Despesa[]>,
    prest.adiantamento_id
      ? (supabase.from('adiantamentos').select('*').eq('id', prest.adiantamento_id).single().then(ok) as Promise<Adiantamento>)
      : Promise.resolve(null),
    supabase.from('perfis').select('*').eq('id', prest.produtor_id).single().then(ok) as Promise<Perfil>,
  ])
  return { prest, job, despesas, adiant, produtor }
}

/** Gera links temporários para os comprovantes */
export async function linksAnexos(despesas: Despesa[]): Promise<Record<string, string>> {
  const comAnexo = despesas.filter((d) => d.anexo_path)
  if (!comAnexo.length) return {}
  const { data } = await supabase.storage.from('comprovantes').createSignedUrls(comAnexo.map((d) => d.anexo_path!), 3600)
  const mapa: Record<string, string> = {}
  comAnexo.forEach((d, i) => { const u = data?.[i]?.signedUrl; if (u) mapa[d.id] = u })
  return mapa
}

/** Dispara e-mail de aviso (não bloqueia se o e-mail não estiver configurado) */
export async function notificar(prestacao_id: string, evento: 'enviada' | 'aprovada' | 'reprovada') {
  try { await supabase.functions.invoke('notificar', { body: { prestacao_id, evento } }) } catch { /* silencioso */ }
}
