import { useEffect, useState } from 'react'
import { Modal } from './ui'

// Caixa de confirmação própria (o confirm() do navegador não funciona em todo lugar).
interface Pedido { mensagem: string; botao: string; perigo: boolean; resolver: (ok: boolean) => void }
let abrir: ((p: Pedido) => void) | null = null

export function confirmar(mensagem: string, opcoes: { botao?: string; perigo?: boolean } = {}): Promise<boolean> {
  return new Promise((resolver) => {
    if (!abrir) return resolver(window.confirm(mensagem))
    abrir({ mensagem, botao: opcoes.botao || 'Confirmar', perigo: Boolean(opcoes.perigo), resolver })
  })
}

export function ConfirmarHost() {
  const [pedido, setPedido] = useState<Pedido | null>(null)
  useEffect(() => { abrir = setPedido; return () => { abrir = null } }, [])
  const fechar = (ok: boolean) => { pedido?.resolver(ok); setPedido(null) }
  return (
    <Modal aberto={!!pedido} titulo="Confirmar" onFechar={() => fechar(false)} largura="max-w-sm">
      <p className="text-sm text-slate-700">{pedido?.mensagem}</p>
      <div className="mt-5 flex gap-2">
        <button className="btn-secundario flex-1" onClick={() => fechar(false)}>Cancelar</button>
        <button className={`${pedido?.perigo ? 'btn-perigo' : 'btn-primario'} flex-1`} autoFocus onClick={() => fechar(true)}>{pedido?.botao}</button>
      </div>
    </Modal>
  )
}
