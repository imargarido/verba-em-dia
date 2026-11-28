// Armazenamento da versão de teste: tudo fica no navegador (IndexedDB),
// com fallback em memória se o navegador bloquear.

const NOME_BANCO = 'verba-em-dia-demo'
let bancoP: Promise<IDBDatabase | null> | null = null

function abrir(): Promise<IDBDatabase | null> {
  if (bancoP) return bancoP
  bancoP = new Promise((resolve) => {
    try {
      const req = indexedDB.open(NOME_BANCO, 1)
      req.onupgradeneeded = () => { req.result.createObjectStore('kv') }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch { resolve(null) }
  })
  return bancoP
}

const memoria = new Map<string, unknown>()

export async function ler<T>(chave: string): Promise<T | undefined> {
  const db = await abrir()
  if (!db) return memoria.get(chave) as T | undefined
  return new Promise((resolve) => {
    try {
      const r = db.transaction('kv').objectStore('kv').get(chave)
      r.onsuccess = () => resolve(r.result as T | undefined)
      r.onerror = () => resolve(memoria.get(chave) as T | undefined)
    } catch { resolve(memoria.get(chave) as T | undefined) }
  })
}

export async function gravar(chave: string, valor: unknown): Promise<void> {
  memoria.set(chave, valor)
  const db = await abrir()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction('kv', 'readwrite')
      tx.objectStore('kv').put(valor, chave)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch { resolve() }
  })
}

export async function apagar(chave: string): Promise<void> {
  memoria.delete(chave)
  const db = await abrir()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction('kv', 'readwrite')
      tx.objectStore('kv').delete(chave)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch { resolve() }
  })
}

export async function limparTudo(): Promise<void> {
  memoria.clear()
  const db = await abrir()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction('kv', 'readwrite')
      tx.objectStore('kv').clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch { resolve() }
  })
}
