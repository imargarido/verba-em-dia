// Cliente "falso" do Supabase para a versão de teste.
// Implementa só o que o app usa, com os dados guardados no navegador.
import { apagar, gravar, ler, limparTudo } from './armazem'
import { criarBancoExemplo, type BancoDemo, type Linha } from './exemplos'

type Res<T = unknown> = { data: T; error: { message: string } | null; count?: number | null }
const erro = (message: string): Res<null> => ({ data: null, error: { message } })
const novoId = () => (typeof globalThis.crypto?.randomUUID === 'function' ? crypto.randomUUID() : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36))
const agora = () => new Date().toISOString()
const copia = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

// ---------------------------------------------------------------- estado
let banco: BancoDemo
let sessaoUid: string | null = null
const pronto: Promise<void> = (async () => {
  banco = (await ler<BancoDemo>('banco')) || criarBancoExemplo()
  // cor antiga (verde) dos exemplos troca para o novo azul pastel
  for (const e of banco.empresas) if (e.cor_primaria === '#0f766e') e.cor_primaria = '#8db5f2'
  sessaoUid = (await ler<string>('sessao')) || null
  if (sessaoUid && !banco.usuarios.some((u) => u.id === sessaoUid)) sessaoUid = null
})()
let gravacao: ReturnType<typeof setTimeout> | null = null
function salvar() {
  if (gravacao) clearTimeout(gravacao)
  gravacao = setTimeout(() => { gravar('banco', banco) }, 50)
}

const tabela = (t: string) => (banco as unknown as Record<string, Linha[]>)[t]
const meuPerfil = () => banco.perfis.find((p) => p.id === sessaoUid && p.ativo) as Linha | undefined
const souGestor = () => ['admin', 'gestor'].includes(String(meuPerfil()?.papel))
const souAdmin = () => meuPerfil()?.papel === 'admin'
const souDono = () => banco.plataforma_admins.some((p) => p.user_id === sessaoUid)

// ---------------------------------------------------------------- "RLS" simplificado
function visivel(t: string, r: Linha): boolean {
  if (!sessaoUid) return false
  const eu = meuPerfil()
  if (t === 'plataforma_admins') return r.user_id === sessaoUid
  if (t === 'empresas') return souDono() || r.id === eu?.empresa_id
  if (t === 'perfis') return souDono() || r.id === sessaoUid || r.empresa_id === eu?.empresa_id
  if (!eu || r.empresa_id !== eu.empresa_id) return false
  if (souGestor()) return true
  switch (t) {
    case 'categorias': case 'clientes': return true
    case 'jobs': return r.status !== 'finalizado' && banco.job_produtores.some((jp) => jp.job_id === r.id && jp.produtor_id === sessaoUid)
    case 'job_produtores': case 'adiantamentos': case 'prestacoes': return r.produtor_id === sessaoUid
    case 'despesas': case 'prestacao_eventos': return banco.prestacoes.some((p) => p.id === r.prestacao_id && p.produtor_id === sessaoUid)
    default: return false
  }
}

function podeEscrever(t: string, r: Linha, op: 'insert' | 'update' | 'delete'): boolean {
  const eu = meuPerfil()
  if (t === 'empresas') return op === 'update' && (souDono() || (souAdmin() && r.id === eu?.empresa_id))
  if (!eu || r.empresa_id !== eu.empresa_id) return false
  if (t === 'categorias') return souAdmin()
  if (['clientes', 'jobs', 'job_produtores', 'adiantamentos'].includes(t)) return souGestor()
  if (t === 'despesas') {
    if (souGestor() && op === 'update') return true
    const p = banco.prestacoes.find((x) => x.id === r.prestacao_id)
    return Boolean(p && p.produtor_id === sessaoUid && ['rascunho', 'reprovada'].includes(String(p.status)))
  }
  return false
}

// ---------------------------------------------------------------- relações para os "embeds"
type Rel = { tabela: string; tipo: 'um' | 'muitos'; local: string; remoto: string }
const REL: Record<string, Record<string, Rel>> = {
  jobs: {
    clientes: { tabela: 'clientes', tipo: 'um', local: 'cliente_id', remoto: 'id' },
    job_produtores: { tabela: 'job_produtores', tipo: 'muitos', local: 'id', remoto: 'job_id' },
  },
  prestacoes: {
    jobs: { tabela: 'jobs', tipo: 'um', local: 'job_id', remoto: 'id' },
    perfis: { tabela: 'perfis', tipo: 'um', local: 'produtor_id', remoto: 'id' },
    adiantamentos: { tabela: 'adiantamentos', tipo: 'um', local: 'adiantamento_id', remoto: 'id' },
    despesas: { tabela: 'despesas', tipo: 'muitos', local: 'id', remoto: 'prestacao_id' },
  },
  adiantamentos: { jobs: { tabela: 'jobs', tipo: 'um', local: 'job_id', remoto: 'id' } },
}

interface Campo { nome: string; alias?: string; inner?: boolean; filhos?: Campo[] }
function parseSelect(s: string): Campo[] {
  const partes: string[] = []
  let nivel = 0, atual = ''
  for (const ch of s) {
    if (ch === '(') nivel++
    if (ch === ')') nivel--
    if (ch === ',' && nivel === 0) { partes.push(atual); atual = '' } else atual += ch
  }
  if (atual.trim()) partes.push(atual)
  return partes.map((p) => p.trim()).filter(Boolean).map((p) => {
    const m = p.match(/^(?:(\w+):)?(\w+)(?:!(\w+))?(?:\((.*)\))?$/s)
    if (!m) return { nome: p }
    const [, alias, nome, dica, sub] = m
    return { nome, alias, inner: dica === 'inner', filhos: sub !== undefined ? parseSelect(sub) : undefined }
  })
}

function projetar(t: string, r: Linha, campos: Campo[]): Linha | null {
  const out: Linha = {}
  for (const c of campos) {
    if (c.nome === '*') { Object.assign(out, r); continue }
    if (!c.filhos) { out[c.alias || c.nome] = r[c.nome]; continue }
    const rel = REL[t]?.[c.nome]
    if (!rel) continue
    const alvo = tabela(rel.tabela).filter((x) => x[rel.remoto] === r[rel.local] && visivel(rel.tabela, x))
    if (rel.tipo === 'um') {
      const v = alvo[0] ? projetar(rel.tabela, alvo[0], c.filhos) : null
      if (c.inner && !v) return null
      out[c.alias || c.nome] = v
    } else out[c.alias || c.nome] = alvo.map((x) => projetar(rel.tabela, x, c.filhos!)).filter(Boolean)
  }
  return out
}

// ---------------------------------------------------------------- consultas
const DEFAULTS: Record<string, () => Linha> = {
  jobs: () => ({ status: 'ativo', criado_em: agora(), data_inicio: null, data_fim: null, centro_custo: null }),
  clientes: () => ({ criado_em: agora() }),
  categorias: () => ({ ativo: true, ordem: 0, tipo: 'valor' }),
  adiantamentos: () => ({ criado_em: agora(), data: null, descricao: null }),
  despesas: () => ({ status_item: 'pendente', comentario_gestor: null, criado_em: agora() }),
}

class Consulta implements PromiseLike<Res> {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private campos: Campo[] = [{ nome: '*' }]
  private filtros: ((r: Linha) => boolean)[] = []
  private filtrosEmbed: [string, string, unknown][] = []
  private ordens: [string, boolean, boolean][] = []
  private limite: number | null = null
  private modo: 'lista' | 'single' | 'maybe' = 'lista'
  private contar = false
  private soContagem = false
  private dados: Linha | Linha[] | null = null
  private retornar = false
  constructor(private t: string) {}

  select(cols = '*', opts?: { count?: string; head?: boolean }) {
    if (this.op !== 'select') this.retornar = true
    this.campos = parseSelect(cols)
    if (opts?.count) this.contar = true
    if (opts?.head) this.soContagem = true
    return this
  }
  insert(d: Linha | Linha[]) { this.op = 'insert'; this.dados = d; return this }
  update(d: Linha) { this.op = 'update'; this.dados = d; return this }
  delete() { this.op = 'delete'; return this }
  eq(col: string, v: unknown) {
    if (col.includes('.')) { const [rel, c] = col.split('.'); this.filtrosEmbed.push([rel, c, v]) }
    else this.filtros.push((r) => r[col] === v)
    return this
  }
  neq(col: string, v: unknown) { this.filtros.push((r) => r[col] !== v); return this }
  in(col: string, vs: unknown[]) { this.filtros.push((r) => vs.includes(r[col])); return this }
  is(col: string, v: unknown) { this.filtros.push((r) => (r[col] ?? null) === v); return this }
  order(col: string, o?: { ascending?: boolean; nullsFirst?: boolean }) { this.ordens.push([col, o?.ascending !== false, Boolean(o?.nullsFirst)]); return this }
  limit(n: number) { this.limite = n; return this }
  single() { this.modo = 'single'; return this }
  maybeSingle() { this.modo = 'maybe'; return this }

  then<A = Res, B = never>(ok?: ((v: Res) => A | PromiseLike<A>) | null, falha?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return this.executar().then(ok, falha)
  }

  private alvos(): Linha[] {
    return tabela(this.t).filter((r) => visivel(this.t, r) && this.filtros.every((f) => f(r)))
  }

  private finalizar(linhas: Linha[]): Res {
    let out = linhas.map((r) => projetar(this.t, r, this.campos)).filter(Boolean) as Linha[]
    for (const [rel, c, v] of this.filtrosEmbed) out = out.filter((r) => (r[rel] as Linha | null)?.[c] === v)
    for (const [col, asc, nullsFirst] of [...this.ordens].reverse()) {
      out = [...out].sort((a, b) => {
        const x = a[col] as string | number | null, y = b[col] as string | number | null
        if (x == null && y == null) return 0
        if (x == null) return nullsFirst ? -1 : 1
        if (y == null) return nullsFirst ? 1 : -1
        const r = x < y ? -1 : x > y ? 1 : 0
        return asc ? r : -r
      })
    }
    if (this.limite != null) out = out.slice(0, this.limite)
    const count = this.contar ? out.length : null
    if (this.soContagem) return { data: null, error: null, count }
    if (this.modo === 'single') return out.length === 1 ? { data: copia(out[0]), error: null } : erro('Registro não encontrado')
    if (this.modo === 'maybe') return { data: out[0] ? copia(out[0]) : null, error: null }
    return { data: copia(out), error: null, count }
  }

  private async executar(): Promise<Res> {
    await pronto
    if (!sessaoUid) return erro('Não autenticado')
    const t = this.t
    if (!tabela(t)) return erro(`Tabela ${t} inexistente`)

    if (this.op === 'select') return this.finalizar(this.alvos())

    if (this.op === 'insert') {
      const lista = (Array.isArray(this.dados) ? this.dados : [this.dados!]).map((d) => ({ ...(DEFAULTS[t]?.() || {}), id: novoId(), ...d }) as Linha)
      for (const r of lista) {
        if (!podeEscrever(t, r, 'insert')) return erro('new row violates row-level security policy')
        if (t === 'despesas' && !souGestor()) { r.status_item = 'pendente'; r.comentario_gestor = null }
        if (t === 'job_produtores') delete r.id
        if (t === 'adiantamentos') {
          const emp = banco.empresas.find((e) => e.id === r.empresa_id)!
          const qtd = banco.adiantamentos.filter((a) => a.job_id === r.job_id && a.produtor_id === r.produtor_id).length
          if (qtd >= Number(emp.max_adiantamentos)) return erro(`Limite máximo de ${emp.max_adiantamentos} adiantamentos por produtor.`)
        }
      }
      for (const r of lista) {
        tabela(t).push(r)
        if (t === 'adiantamentos') banco.prestacoes.push(novaPrestacao(r.empresa_id as string, r.job_id as string, r.produtor_id as string, r.id as string))
      }
      salvar()
      return this.retornar ? this.finalizar(lista) : { data: null, error: null }
    }

    if (this.op === 'update') {
      const alvos = this.alvos().filter((r) => podeEscrever(t, r, 'update'))
      for (const r of alvos) {
        const mud = { ...(this.dados as Linha) }
        if (t === 'despesas' && !souGestor()) { delete mud.status_item; delete mud.comentario_gestor }
        if (t === 'empresas' && !souDono()) { delete mud.ativo; delete mud.plano }
        Object.assign(r, mud)
      }
      salvar()
      return this.retornar ? this.finalizar(alvos) : { data: null, error: null }
    }

    // delete
    const alvos = this.alvos().filter((r) => podeEscrever(t, r, 'delete'))
    const lista = tabela(t)
    for (const r of alvos) lista.splice(lista.indexOf(r), 1)
    if (t === 'adiantamentos') for (const a of alvos) {
      const ps = banco.prestacoes.filter((p) => p.adiantamento_id === a.id)
      banco.prestacoes = banco.prestacoes.filter((p) => !ps.includes(p))
      banco.despesas = banco.despesas.filter((d) => !ps.some((p) => p.id === d.prestacao_id))
    }
    if (t === 'jobs') for (const j of alvos) {
      banco.job_produtores = banco.job_produtores.filter((x) => x.job_id !== j.id)
      banco.adiantamentos = banco.adiantamentos.filter((x) => x.job_id !== j.id)
      const ps = banco.prestacoes.filter((p) => p.job_id === j.id)
      banco.prestacoes = banco.prestacoes.filter((p) => p.job_id !== j.id)
      banco.despesas = banco.despesas.filter((d) => !ps.some((p) => p.id === d.prestacao_id))
    }
    salvar()
    return { data: null, error: null }
  }
}

function novaPrestacao(empresa_id: string, job_id: string, produtor_id: string, adiantamento_id: string | null): Linha {
  return { id: novoId(), empresa_id, job_id, produtor_id, adiantamento_id, status: 'rascunho', data_envio: null, data_validacao: null, validado_por: null, motivo_reprovacao: null, criado_em: agora() }
}
function evento(p: Linha, acao: string, detalhe: string | null = null) {
  const id = Math.max(0, ...banco.prestacao_eventos.map((e) => Number(e.id))) + 1
  banco.prestacao_eventos.push({ id, empresa_id: p.empresa_id, prestacao_id: p.id, acao, detalhe, usuario_id: sessaoUid, criado_em: agora() })
}

// ---------------------------------------------------------------- funções (RPC)
async function rpc(nome: string, a: Record<string, unknown> = {}): Promise<Res> {
  await pronto
  if (!sessaoUid) return erro('Não autenticado')
  const eu = meuPerfil()
  const minhaPrest = () => banco.prestacoes.find((p) => p.id === a.p_id && p.empresa_id === eu?.empresa_id)
  let res: Res = { data: null, error: null }
  switch (nome) {
    case 'criar_empresa': {
      if (banco.perfis.some((p) => p.id === sessaoUid)) return erro('Este usuário já pertence a uma empresa')
      const id = novoId()
      const email = banco.usuarios.find((u) => u.id === sessaoUid)!.email
      banco.empresas.push({ id, nome: a.p_nome_empresa, documento: null, logo_url: null, cor_primaria: '#8db5f2', limite_pessoa_alimentacao: 40, consumo_litros_km: 0.29, preco_litro: 4.79, valor_fixo_km: null, max_adiantamentos: 6, exigir_comprovante: true, ativo: true, plano: 'teste', criado_em: agora() })
      banco.perfis.push({ id: sessaoUid, empresa_id: id, nome: a.p_nome_usuario, email, telefone: a.p_telefone || null, papel: 'admin', ativo: true, criado_em: agora() })
      ;[['Alimentação', 'alimentacao'], ['Transporte', 'valor'], ['Combustível', 'km'], ['Despesas Gerais', 'valor']].forEach(([n, tp], i) =>
        banco.categorias.push({ id: novoId(), empresa_id: id, nome: n, tipo: tp, ordem: i + 1, ativo: true }))
      res = { data: id, error: null }; break
    }
    case 'obter_prestacao_sem_adiantamento': {
      const job = banco.jobs.find((j) => j.id === a.p_job && banco.job_produtores.some((jp) => jp.job_id === j.id && jp.produtor_id === sessaoUid))
      if (!job) return erro('Job não encontrado')
      let p = banco.prestacoes.find((x) => x.job_id === job.id && x.produtor_id === sessaoUid && !x.adiantamento_id)
      if (!p) { p = novaPrestacao(job.empresa_id as string, job.id as string, sessaoUid, null); banco.prestacoes.push(p) }
      res = { data: p.id, error: null }; break
    }
    case 'enviar_prestacao': {
      const p = banco.prestacoes.find((x) => x.id === a.p_id && x.produtor_id === sessaoUid)
      if (!p) return erro('Prestação não encontrada')
      if (!['rascunho', 'reprovada'].includes(String(p.status))) return erro('Esta prestação já foi enviada')
      if (!banco.despesas.some((d) => d.prestacao_id === p.id)) return erro('Adicione pelo menos uma despesa')
      Object.assign(p, { status: 'enviada', data_envio: agora() }); evento(p, 'enviada'); break
    }
    case 'iniciar_analise': {
      const p = minhaPrest()
      if (souGestor() && p?.status === 'enviada') p.status = 'em_analise'
      break
    }
    case 'aprovar_prestacao': case 'reprovar_prestacao': {
      if (!souGestor()) return erro('Sem permissão')
      const p = minhaPrest()
      if (!p) return erro('Prestação não encontrada')
      if (!['enviada', 'em_analise'].includes(String(p.status))) return erro('Só é possível validar uma prestação enviada')
      if (nome === 'aprovar_prestacao') { Object.assign(p, { status: 'aprovada', data_validacao: agora(), validado_por: sessaoUid, motivo_reprovacao: null }); evento(p, 'aprovada') }
      else {
        if (!String(a.p_motivo || '').trim()) return erro('Informe o motivo')
        Object.assign(p, { status: 'reprovada', data_validacao: agora(), validado_por: sessaoUid, motivo_reprovacao: a.p_motivo }); evento(p, 'reprovada', String(a.p_motivo))
      }
      break
    }
    case 'reabrir_prestacao': {
      if (!souAdmin()) return erro('Sem permissão')
      const p = minhaPrest()
      if (!p) return erro('Prestação não encontrada')
      Object.assign(p, { status: 'rascunho', data_validacao: null, validado_por: null }); evento(p, 'reaberta'); break
    }
    case 'atualizar_meu_perfil': {
      const p = banco.perfis.find((x) => x.id === sessaoUid)
      if (p) Object.assign(p, { nome: a.p_nome, telefone: a.p_telefone }); break
    }
    default: return erro(`Função ${nome} não existe na versão de teste`)
  }
  salvar()
  return res
}

// ---------------------------------------------------------------- funções de servidor
async function invocar(nome: string, { body }: { body: Record<string, unknown> }): Promise<Res> {
  await pronto
  if (nome === 'notificar') return { data: { ok: true, enviado: false }, error: null }
  if (nome !== 'gerenciar-usuario') return erro('Função inexistente')
  const eu = meuPerfil()
  if (!eu || !souGestor()) return { data: { error: 'Sem permissão' }, error: null }
  const r = (error: string) => ({ data: { error }, error: null })
  if (body.acao === 'criar') {
    if (!souAdmin() && body.papel !== 'produtor') return r('Gestores só cadastram produtores')
    const email = String(body.email || '').toLowerCase()
    if (banco.usuarios.some((u) => u.email === email)) return r('Este e-mail já está cadastrado no Verba em Dia.')
    const id = novoId()
    banco.usuarios.push({ id, email, senha: String(body.senha), meta: {} })
    banco.perfis.push({ id, empresa_id: eu.empresa_id, nome: body.nome, email, telefone: body.telefone || null, papel: body.papel, ativo: true, criado_em: agora() })
    salvar(); return { data: { ok: true, id }, error: null }
  }
  const alvo = banco.perfis.find((p) => p.id === body.user_id && p.empresa_id === eu.empresa_id)
  if (!alvo) return r('Usuário não encontrado')
  if (!souAdmin() && alvo.papel !== 'produtor') return r('Sem permissão para este usuário')
  if (body.acao === 'atualizar') {
    if (body.nome) alvo.nome = body.nome
    if (body.telefone !== undefined) alvo.telefone = body.telefone
    if (body.papel && body.papel !== alvo.papel) {
      if (!souAdmin() || alvo.id === sessaoUid) return r('Sem permissão para mudar o perfil')
      alvo.papel = body.papel
    }
    if (body.senha) banco.usuarios.find((u) => u.id === alvo.id)!.senha = String(body.senha)
  } else if (body.acao === 'desativar' || body.acao === 'reativar') {
    if (alvo.id === sessaoUid) return r('Você não pode desativar a si mesmo')
    alvo.ativo = body.acao === 'reativar'
  } else return r('Ação inválida')
  salvar(); return { data: { ok: true }, error: null }
}

// ---------------------------------------------------------------- autenticação
type Ouvinte = (evento: string, sessao: unknown) => void
const ouvintes = new Set<Ouvinte>()
function sessaoDe(uid: string | null) {
  if (!uid) return null
  const u = banco.usuarios.find((x) => x.id === uid)
  if (!u) return null
  return { access_token: 'demo', user: { id: u.id, email: u.email, user_metadata: u.meta } }
}
async function mudarSessao(uid: string | null, ev: string) {
  sessaoUid = uid
  if (uid) await gravar('sessao', uid); else await apagar('sessao')
  const s = sessaoDe(uid)
  ouvintes.forEach((f) => f(ev, s))
  return s
}

const auth = {
  async getSession() { await pronto; return { data: { session: sessaoDe(sessaoUid) }, error: null } },
  async getUser() { await pronto; return { data: { user: sessaoDe(sessaoUid)?.user || null }, error: null } },
  onAuthStateChange(f: Ouvinte) { ouvintes.add(f); return { data: { subscription: { unsubscribe: () => ouvintes.delete(f) } } } },
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    await pronto
    const u = banco.usuarios.find((x) => x.email === email.toLowerCase() && x.senha === password)
    if (!u) return { data: { session: null }, error: { message: 'Invalid login credentials' } }
    return { data: { session: await mudarSessao(u.id, 'SIGNED_IN') }, error: null }
  },
  async signUp({ email, password, options }: { email: string; password: string; options?: { data?: Record<string, unknown> } }) {
    await pronto
    email = email.toLowerCase()
    if (banco.usuarios.some((u) => u.email === email)) return { data: { session: null }, error: { message: 'User already registered' } }
    if (password.length < 6) return { data: { session: null }, error: { message: 'Password should be at least 6 characters' } }
    const id = novoId()
    banco.usuarios.push({ id, email, senha: password, meta: options?.data || {} })
    salvar()
    return { data: { session: await mudarSessao(id, 'SIGNED_IN') }, error: null }
  },
  async signOut() { await mudarSessao(null, 'SIGNED_OUT'); return { error: null } },
  async updateUser({ password }: { password?: string }) {
    await pronto
    const u = banco.usuarios.find((x) => x.id === sessaoUid)
    if (!u) return { data: null, error: { message: 'Não autenticado' } }
    if (password) {
      if (password.length < 6) return { data: null, error: { message: 'Password should be at least 6 characters' } }
      u.senha = password; salvar()
    }
    return { data: { user: sessaoDe(u.id)!.user }, error: null }
  },
  async resetPasswordForEmail() { return { data: {}, error: null } },
}

// ---------------------------------------------------------------- arquivos
const urlsArquivos = new Map<string, string>()
async function urlDe(chave: string): Promise<string | null> {
  if (urlsArquivos.has(chave)) return urlsArquivos.get(chave)!
  const blob = await ler<Blob>('arquivo:' + chave)
  if (!blob) return null
  const u = URL.createObjectURL(blob)
  urlsArquivos.set(chave, u)
  return u
}
const logosDataUrl = new Map<string, string>()
const storage = {
  from(bucket: string) {
    return {
      async upload(caminho: string, arquivo: Blob) {
        await gravar(`arquivo:${bucket}/${caminho}`, arquivo)
        if (bucket === 'logos') {
          const dataUrl: string = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.readAsDataURL(arquivo) })
          logosDataUrl.set(caminho, dataUrl)
        }
        return { data: { path: caminho }, error: null }
      },
      async remove(caminhos: string[]) {
        for (const c of caminhos) { await apagar(`arquivo:${bucket}/${c}`); urlsArquivos.delete(`${bucket}/${c}`) }
        return { data: null, error: null }
      },
      async createSignedUrls(caminhos: string[]) {
        const data = await Promise.all(caminhos.map(async (c) => ({ path: c, signedUrl: await urlDe(`${bucket}/${c}`) })))
        return { data, error: null }
      },
      async createSignedUrl(caminho: string) {
        return { data: { signedUrl: await urlDe(`${bucket}/${caminho}`) }, error: null }
      },
      getPublicUrl(caminho: string) {
        return { data: { publicUrl: logosDataUrl.get(caminho) || '' } }
      },
    }
  },
}

export const clienteDemo = {
  from: (t: string) => new Consulta(t),
  rpc,
  auth,
  storage,
  functions: { invoke: invocar },
}

/** Volta para os dados de exemplo */
export async function restaurarExemplos() {
  await limparTudo()
  location.reload()
}
