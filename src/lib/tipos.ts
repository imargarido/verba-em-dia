export type Papel = 'admin' | 'gestor' | 'produtor'
export type StatusJob = 'ativo' | 'encerrado' | 'finalizado'
export type StatusPrestacao = 'rascunho' | 'enviada' | 'em_analise' | 'aprovada' | 'reprovada'
export type TipoCategoria = 'valor' | 'alimentacao' | 'km'

export interface Empresa {
  id: string; nome: string; documento: string | null; logo_url: string | null; cor_primaria: string
  limite_pessoa_alimentacao: number | null; consumo_litros_km: number; preco_litro: number
  valor_fixo_km: number | null; max_adiantamentos: number; exigir_comprovante: boolean
  ativo: boolean; plano: string; criado_em: string
}
export interface Perfil {
  id: string; empresa_id: string; nome: string; email: string; telefone: string | null
  papel: Papel; ativo: boolean
}
export interface Categoria { id: string; empresa_id: string; nome: string; tipo: TipoCategoria; ordem: number; ativo: boolean }
export interface Cliente { id: string; empresa_id: string; nome: string }
export interface Job {
  id: string; empresa_id: string; numero: string; nome: string; cliente_id: string | null
  data_inicio: string | null; data_fim: string | null; centro_custo: string | null; status: StatusJob
  clientes?: { nome: string } | null
}
export interface Adiantamento {
  id: string; empresa_id: string; job_id: string; produtor_id: string; valor: number; data: string | null; descricao: string | null
}
export interface Prestacao {
  id: string; empresa_id: string; job_id: string; produtor_id: string; adiantamento_id: string | null
  status: StatusPrestacao; data_envio: string | null; data_validacao: string | null
  validado_por: string | null; motivo_reprovacao: string | null
}
export interface Despesa {
  id: string; empresa_id: string; prestacao_id: string; categoria_id: string; data: string; descritivo: string
  valor: number; nf_numero: string | null; planilha_nome: string | null; planilha_linha: string | null
  num_pessoas: number | null; justificativa: string | null; origem: string | null; destino: string | null
  km: number | null; fator_km: number | null; preco_litro: number | null
  anexo_path: string | null; anexo_nome: string | null; anexo_tipo: string | null
  justificativa_sem_anexo: string | null; status_item: 'pendente' | 'validado'; comentario_gestor: string | null
}

export const NOME_STATUS: Record<StatusPrestacao, string> = {
  rascunho: 'Rascunho', enviada: 'Enviada', em_analise: 'Em análise', aprovada: 'Aprovada', reprovada: 'Reprovada',
}
export const NOME_STATUS_JOB: Record<StatusJob, string> = { ativo: 'Ativo', encerrado: 'Encerrado', finalizado: 'Finalizado' }
export const NOME_PAPEL: Record<Papel, string> = { admin: 'Administrador', gestor: 'Gestor', produtor: 'Produtor(a)' }
export const NOME_TIPO: Record<TipoCategoria, string> = {
  valor: 'Valor informado', alimentacao: 'Alimentação (nº de pessoas)', km: 'Quilometragem (cálculo automático)',
}
