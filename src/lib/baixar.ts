// Entrega um arquivo gerado ao usuário.
// Dentro de uma página publicada no Claude, usa o recurso "downloads"; fora dele, um link comum.
type Downloads = { save: (r: { filename: string; data: Blob }) => Promise<unknown> }
type ClaudeGlobal = { use?: (n: string) => Promise<unknown> }

let downloadsP: Promise<Downloads | null> | null = null
function downloads(): Promise<Downloads | null> {
  const c = (window as unknown as { claude?: ClaudeGlobal }).claude
  if (!c?.use) return Promise.resolve(null)
  if (!downloadsP) downloadsP = c.use('downloads').then((d) => (d as Downloads) || null).catch(() => null)
  return downloadsP
}

export async function baixar(blob: Blob, nome: string): Promise<void> {
  const d = await downloads()
  if (d) {
    try { await d.save({ filename: nome, data: blob }); return }
    catch (e) {
      const code = (e as { code?: string }).code
      if (code === 'declined') return
      throw new Error('Não foi possível salvar o arquivo (' + (code || 'erro') + ')')
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = nome; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
