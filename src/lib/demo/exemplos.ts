// Dados de exemplo da versão de teste.
export type Linha = Record<string, unknown>
export interface BancoDemo {
  usuarios: { id: string; email: string; senha: string; meta: Record<string, unknown> }[]
  plataforma_admins: Linha[]
  empresas: Linha[]
  perfis: Linha[]
  categorias: Linha[]
  clientes: Linha[]
  jobs: Linha[]
  job_produtores: Linha[]
  adiantamentos: Linha[]
  prestacoes: Linha[]
  despesas: Linha[]
  prestacao_eventos: Linha[]
}

export const SENHA_DEMO = 'demo123'
export const CONTAS_DEMO = [
  { email: 'admin@demo.com', papel: 'Administrador', nome: 'Ana Souza', descricao: 'Vê tudo, cadastra equipe e muda as configurações' },
  { email: 'gestor@demo.com', papel: 'Gestor', nome: 'Carlos Lima', descricao: 'Cria jobs, valida prestações e vê relatórios' },
  { email: 'produtor@demo.com', papel: 'Produtor', nome: 'Pedro Alves', descricao: 'Lança despesas e envia a prestação de contas' },
]

function diasAtras(n: number) {
  const d = new Date(); d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}
function quando(n: number) {
  const d = new Date(); d.setDate(d.getDate() - n); d.setHours(10, 30, 0, 0)
  return d.toISOString()
}

export function criarBancoExemplo(): BancoDemo {
  const E = 'emp-demo'
  const U = { admin: 'u-admin', gestor: 'u-gestor', pedro: 'u-pedro', paula: 'u-paula', rafa: 'u-rafa' }
  const C = { alim: 'cat-alim', transp: 'cat-transp', comb: 'cat-comb', gerais: 'cat-gerais', hosp: 'cat-hosp' }
  const cats = [
    { id: C.alim, nome: 'Alimentação', tipo: 'alimentacao', ordem: 1 },
    { id: C.transp, nome: 'Transporte', tipo: 'valor', ordem: 2 },
    { id: C.comb, nome: 'Combustível', tipo: 'km', ordem: 3 },
    { id: C.gerais, nome: 'Despesas Gerais', tipo: 'valor', ordem: 4 },
    { id: C.hosp, nome: 'Hospedagem', tipo: 'valor', ordem: 5 },
  ].map((c) => ({ ...c, empresa_id: E, ativo: true }))

  const perfil = (id: string, nome: string, email: string, papel: string, telefone: string) =>
    ({ id, empresa_id: E, nome, email, telefone, papel, ativo: true, criado_em: quando(60) })

  const desp = (id: string, prestacao_id: string, categoria_id: string, dias: number, descritivo: string, valor: number, extra: Linha = {}) => ({
    id, empresa_id: E, prestacao_id, categoria_id, data: diasAtras(dias), descritivo, valor,
    nf_numero: null, planilha_nome: null, planilha_linha: null, num_pessoas: null, justificativa: null,
    origem: null, destino: null, km: null, fator_km: null, preco_litro: null,
    anexo_path: null, anexo_nome: null, anexo_tipo: null, justificativa_sem_anexo: null,
    status_item: 'pendente', comentario_gestor: null, criado_em: quando(dias), ...extra,
  })

  return {
    usuarios: [
      { id: U.admin, email: 'admin@demo.com', senha: SENHA_DEMO, meta: {} },
      { id: U.gestor, email: 'gestor@demo.com', senha: SENHA_DEMO, meta: {} },
      { id: U.pedro, email: 'produtor@demo.com', senha: SENHA_DEMO, meta: {} },
      { id: U.paula, email: 'paula@demo.com', senha: SENHA_DEMO, meta: {} },
      { id: U.rafa, email: 'rafael@demo.com', senha: SENHA_DEMO, meta: {} },
    ],
    plataforma_admins: [{ user_id: U.admin }],
    empresas: [{
      id: E, nome: 'Produtora Exemplo', documento: null, logo_url: null, cor_primaria: '#0f766e',
      limite_pessoa_alimentacao: 40, consumo_litros_km: 0.1, preco_litro: 6.29, valor_fixo_km: null,
      max_adiantamentos: 6, exigir_comprovante: true, ativo: true, plano: 'teste', criado_em: quando(60),
    }],
    perfis: [
      perfil(U.admin, 'Ana Souza', 'admin@demo.com', 'admin', '(11) 99999-0001'),
      perfil(U.gestor, 'Carlos Lima', 'gestor@demo.com', 'gestor', '(11) 99999-0002'),
      perfil(U.pedro, 'Pedro Alves', 'produtor@demo.com', 'produtor', '(11) 99999-0003'),
      perfil(U.paula, 'Paula Mendes', 'paula@demo.com', 'produtor', '(11) 99999-0004'),
      perfil(U.rafa, 'Rafael Costa', 'rafael@demo.com', 'produtor', '(11) 99999-0005'),
    ],
    categorias: cats,
    clientes: [
      { id: 'cli-1', empresa_id: E, nome: 'Banco Horizonte', criado_em: quando(50) },
      { id: 'cli-2', empresa_id: E, nome: 'Bebidas Aurora', criado_em: quando(50) },
      { id: 'cli-3', empresa_id: E, nome: 'TechNova', criado_em: quando(50) },
    ],
    jobs: [
      { id: 'job-1', empresa_id: E, numero: '2026-041', nome: 'Convenção Anual de Vendas', cliente_id: 'cli-1', data_inicio: diasAtras(12), data_fim: diasAtras(10), centro_custo: 'CC-310', status: 'ativo', criado_por: U.admin, criado_em: quando(30) },
      { id: 'job-2', empresa_id: E, numero: '2026-045', nome: 'Roadshow Verão – 5 cidades', cliente_id: 'cli-2', data_inicio: diasAtras(3), data_fim: diasAtras(-10), centro_custo: 'CC-415', status: 'ativo', criado_por: U.gestor, criado_em: quando(15) },
      { id: 'job-3', empresa_id: E, numero: '2026-038', nome: 'Lançamento App TechNova', cliente_id: 'cli-3', data_inicio: diasAtras(25), data_fim: diasAtras(25), centro_custo: null, status: 'encerrado', criado_por: U.admin, criado_em: quando(40) },
    ],
    job_produtores: [
      { job_id: 'job-1', produtor_id: U.pedro, empresa_id: E },
      { job_id: 'job-1', produtor_id: U.paula, empresa_id: E },
      { job_id: 'job-2', produtor_id: U.pedro, empresa_id: E },
      { job_id: 'job-2', produtor_id: U.rafa, empresa_id: E },
      { job_id: 'job-3', produtor_id: U.paula, empresa_id: E },
    ],
    adiantamentos: [
      { id: 'adi-1', empresa_id: E, job_id: 'job-1', produtor_id: U.pedro, valor: 1500, data: diasAtras(14), descricao: 'Pré-evento', criado_em: quando(14) },
      { id: 'adi-2', empresa_id: E, job_id: 'job-1', produtor_id: U.paula, valor: 800, data: diasAtras(14), descricao: null, criado_em: quando(14) },
      { id: 'adi-3', empresa_id: E, job_id: 'job-2', produtor_id: U.pedro, valor: 2000, data: diasAtras(4), descricao: 'Etapa SP e Campinas', criado_em: quando(4) },
      { id: 'adi-4', empresa_id: E, job_id: 'job-3', produtor_id: U.paula, valor: 600, data: diasAtras(27), descricao: null, criado_em: quando(27) },
    ],
    prestacoes: [
      { id: 'pc-1', empresa_id: E, job_id: 'job-1', produtor_id: U.pedro, adiantamento_id: 'adi-1', status: 'enviada', data_envio: quando(2), data_validacao: null, validado_por: null, motivo_reprovacao: null, criado_em: quando(14) },
      { id: 'pc-2', empresa_id: E, job_id: 'job-1', produtor_id: U.paula, adiantamento_id: 'adi-2', status: 'reprovada', data_envio: quando(5), data_validacao: quando(4), validado_por: U.gestor, motivo_reprovacao: 'Falta a nota do almoço do dia 2. Anexe o comprovante ou justifique.', criado_em: quando(14) },
      { id: 'pc-3', empresa_id: E, job_id: 'job-2', produtor_id: U.pedro, adiantamento_id: 'adi-3', status: 'rascunho', data_envio: null, data_validacao: null, validado_por: null, motivo_reprovacao: null, criado_em: quando(4) },
      { id: 'pc-4', empresa_id: E, job_id: 'job-3', produtor_id: U.paula, adiantamento_id: 'adi-4', status: 'aprovada', data_envio: quando(22), data_validacao: quando(20), validado_por: U.admin, motivo_reprovacao: null, criado_em: quando(27) },
    ],
    despesas: [
      desp('d-1', 'pc-1', C.alim, 12, 'Almoço equipe de montagem', 210, { num_pessoas: 6, nf_numero: '4521' }),
      desp('d-2', 'pc-1', C.alim, 11, 'Jantar com fornecedor de LED', 168, { num_pessoas: 3, nf_numero: '8812', justificativa: 'Reunião técnica de última hora com o fornecedor, sem opção mais barata perto do local.' }),
      desp('d-3', 'pc-1', C.transp, 12, 'Uber hotel → centro de convenções', 38.9),
      desp('d-4', 'pc-1', C.comb, 13, 'Ida para retirar material no depósito', 62.9, { origem: 'São Paulo', destino: 'Jundiaí', km: 100, fator_km: 0.1, preco_litro: 6.29 }),
      desp('d-5', 'pc-1', C.gerais, 11, 'Fita gaffer e abraçadeiras', 145.5, { nf_numero: '1203' }),
      desp('d-6', 'pc-1', C.gerais, 10, 'Gelo para o bar', 90, { justificativa_sem_anexo: 'Comprado de ambulante na porta do evento, sem recibo.' }),
      desp('d-7', 'pc-2', C.alim, 11, 'Almoço recepção', 180, { num_pessoas: 5, status_item: 'validado' }),
      desp('d-8', 'pc-2', C.transp, 11, 'Táxi aeroporto', 96, { nf_numero: '33', status_item: 'validado' }),
      desp('d-9', 'pc-2', C.alim, 10, 'Lanche credenciamento', 120, { num_pessoas: 4, justificativa_sem_anexo: 'Perdi a nota.', comentario_gestor: 'Precisamos do comprovante deste item.' }),
      desp('d-10', 'pc-3', C.hosp, 3, 'Hotel Campinas – 1 diária', 289, { nf_numero: '77812' }),
      desp('d-11', 'pc-3', C.comb, 3, 'São Paulo → Campinas', 59.13, { origem: 'São Paulo', destino: 'Campinas', km: 94, fator_km: 0.1, preco_litro: 6.29 }),
      desp('d-12', 'pc-4', C.gerais, 25, 'Impressão de sinalização', 340, { nf_numero: '5590', status_item: 'validado' }),
      desp('d-13', 'pc-4', C.alim, 25, 'Coffee equipe', 152, { num_pessoas: 8, nf_numero: '210', status_item: 'validado' }),
      desp('d-14', 'pc-4', C.transp, 25, 'Frete de material', 180, { nf_numero: '9001', status_item: 'validado' }),
    ],
    prestacao_eventos: [
      { id: 1, empresa_id: E, prestacao_id: 'pc-4', acao: 'enviada', detalhe: null, usuario_id: U.paula, criado_em: quando(22) },
      { id: 2, empresa_id: E, prestacao_id: 'pc-4', acao: 'aprovada', detalhe: null, usuario_id: U.admin, criado_em: quando(20) },
      { id: 3, empresa_id: E, prestacao_id: 'pc-2', acao: 'enviada', detalhe: null, usuario_id: U.paula, criado_em: quando(5) },
      { id: 4, empresa_id: E, prestacao_id: 'pc-2', acao: 'reprovada', detalhe: 'Falta a nota do almoço do dia 2. Anexe o comprovante ou justifique.', usuario_id: U.gestor, criado_em: quando(4) },
      { id: 5, empresa_id: E, prestacao_id: 'pc-1', acao: 'enviada', detalhe: null, usuario_id: U.pedro, criado_em: quando(2) },
    ],
  }
}
