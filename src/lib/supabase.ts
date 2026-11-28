import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { clienteDemo } from './demo/cliente'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string

/** Versão de teste: sem banco, dados guardados no navegador */
export const modoDemo = import.meta.env.VITE_DEMO === '1'
export const configurado = modoDemo || Boolean(url && key)
export const supabase: SupabaseClient = modoDemo
  ? (clienteDemo as unknown as SupabaseClient)
  : createClient(url || 'http://localhost', key || 'sem-chave')

/** Lança erro amigável se a chamada ao Supabase falhou */
export function ok<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(traduzirErro(res.error.message))
  return res.data
}

export function traduzirErro(msg: string): string {
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.'
  if (/User already registered/i.test(msg)) return 'Este e-mail já está cadastrado.'
  if (/Password should be at least/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres.'
  if (/Email not confirmed/i.test(msg)) return 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada).'
  if (/row-level security/i.test(msg)) return 'Você não tem permissão para esta ação.'
  return msg
}
