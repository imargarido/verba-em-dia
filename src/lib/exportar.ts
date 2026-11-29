import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { supabase } from './supabase'
import { baixar } from './baixar'
import { brl, data, periodo } from './formato'
import type { Despesa } from './tipos'
import type { PacotePrestacao } from './calculos'
import { NOME_STATUS } from './tipos'
import { agruparPorCategoria, totais } from './calculos'

export type { PacotePrestacao } from './calculos'


const limpar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '_')
const nomeBase = (p: PacotePrestacao) => `Prestacao_${limpar(p.job.numero)}_${limpar(p.produtor.nome)}`

/** true quando a cor é clara o bastante para pedir texto escuro por cima */
export function corEhClara([r, g, b]: [number, number, number]) { return 0.299 * r + 0.587 * g + 0.114 * b > 150 }

function hexParaRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

async function carregarImagem(url: string): Promise<{ dados: string; w: number; h: number } | null> {
  try {
    const blob = await (await fetch(url)).blob()
    const dados: string = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.readAsDataURL(blob) })
    const img = new Image()
    await new Promise((r, j) => { img.onload = r; img.onerror = j; img.src = dados })
    return { dados, w: img.naturalWidth, h: img.naturalHeight }
  } catch { return null }
}

async function urlsAssinadas(despesas: Despesa[]) {
  const com = despesas.filter((d) => d.anexo_path)
  if (!com.length) return {} as Record<string, string>
  const { data: r } = await supabase.storage.from('comprovantes').createSignedUrls(com.map((d) => d.anexo_path!), 600)
  const m: Record<string, string> = {}
  com.forEach((d, i) => { if (r?.[i]?.signedUrl) m[d.id] = r[i].signedUrl })
  return m
}

export async function exportarPDF(p: PacotePrestacao) {
  const doc = new jsPDF()
  const cor = hexParaRgb(p.empresa.cor_primaria || '#8db5f2')
  let y = 16
  if (p.empresa.logo_url) {
    const logo = await carregarImagem(p.empresa.logo_url)
    if (logo) {
      const h = 14, w = Math.min(50, (logo.w / logo.h) * h)
      doc.addImage(logo.dados, 'PNG', 196 - w, 10, w, h)
    }
  }
  doc.setFontSize(16); doc.text('Prestação de Contas', 14, y)
  doc.setFontSize(10); doc.setTextColor(90)
  y += 7; doc.text(p.empresa.nome, 14, y)
  doc.setTextColor(0)
  const linhas = [
    `Job: #${p.job.numero} – ${p.job.nome}`,
    `Cliente: ${p.job.clientes?.nome || ''}`,
    p.job.data_inicio ? `Período: ${periodo(p.job.data_inicio, p.job.data_fim)}` : '',
    p.job.centro_custo ? `Centro de custo: ${p.job.centro_custo}` : '',
    `Produtor(a): ${p.produtor.nome}`,
    p.adiant ? `Adiantamento: ${brl(p.adiant.valor)}${p.adiant.descricao ? ' (' + p.adiant.descricao + ')' : ''}` : '',
    `Status: ${NOME_STATUS[p.prest.status]}${p.prest.data_validacao ? ' em ' + data(p.prest.data_validacao) : ''}`,
  ].filter(Boolean)
  y += 4
  linhas.forEach((l) => { y += 6; doc.text(l, 14, y) })

  const corpo: (string | { content: string; colSpan?: number; styles?: object })[][] = []
  for (const g of agruparPorCategoria(p)) {
    corpo.push([{ content: g.categoria.nome, colSpan: 5, styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } }])
    g.itens.forEach((d) => {
      let desc = d.descritivo
      if (d.km) desc += ` (${d.origem} → ${d.destino}, ${d.km} km)`
      if (d.num_pessoas) desc += ` (${d.num_pessoas} pessoa(s))`
      if (d.justificativa) desc += `\nJustificativa: ${d.justificativa}`
      if (d.justificativa_sem_anexo) desc += `\nSem comprovante: ${d.justificativa_sem_anexo}`
      corpo.push([data(d.data), desc, d.nf_numero || '', d.anexo_path ? 'Sim' : 'Não', brl(d.valor)])
    })
    corpo.push([{ content: 'Subtotal', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } }, { content: brl(g.subtotal), styles: { fontStyle: 'bold' } }])
  }
  autoTable(doc, {
    startY: y + 8,
    head: [['Data', 'Descritivo', 'NF/Recibo', 'Anexo', 'Valor']],
    body: corpo,
    theme: 'grid',
    headStyles: { fillColor: cor, textColor: corEhClara(cor) ? 20 : 255 },
    styles: { fontSize: 8, cellPadding: 2 },
    columnStyles: { 0: { cellWidth: 20 }, 2: { cellWidth: 24 }, 3: { cellWidth: 14 }, 4: { cellWidth: 26, halign: 'right' } },
  })
  const t = totais(p)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 10
  if (y > 260) { doc.addPage(); y = 20 }
  doc.setFontSize(10)
  doc.text(`Total de despesas: ${brl(t.total)}`, 14, y)
  doc.text(`Adiantamento: ${brl(t.adiantamento)}`, 14, y + 6)
  doc.setFontSize(12); doc.setFont('helvetica', 'bold')
  doc.text(`${t.rotuloSaldo}: ${brl(Math.abs(t.saldo))}`, 14, y + 14)
  doc.setFont('helvetica', 'normal')
  if (p.prest.motivo_reprovacao && p.prest.status === 'reprovada') {
    doc.setFontSize(9); doc.setTextColor(185, 28, 28)
    doc.text(`Motivo da reprovação: ${p.prest.motivo_reprovacao}`, 14, y + 22, { maxWidth: 180 })
    doc.setTextColor(0)
  }

  // Fotos dos comprovantes
  const imagens = p.despesas.filter((d) => d.anexo_path && d.anexo_tipo?.startsWith('image/'))
  if (imagens.length) {
    const urls = await urlsAssinadas(imagens)
    doc.addPage(); doc.setFontSize(14); doc.text('Comprovantes anexados', 14, 20)
    let yy = 30
    for (const d of imagens) {
      const img = urls[d.id] ? await carregarImagem(urls[d.id]) : null
      const escala = img ? Math.min(180 / img.w, 110 / img.h) : 0
      const h = img ? img.h * escala : 8
      if (yy + h + 8 > 285) { doc.addPage(); yy = 20 }
      doc.setFontSize(9)
      doc.text(`${data(d.data)} · ${d.descritivo} · ${brl(d.valor)}${d.nf_numero ? ' · NF ' + d.nf_numero : ''}`, 14, yy)
      yy += 4
      if (img) {
        try { doc.addImage(img.dados, 14, yy, img.w * escala, h); yy += h + 8 } catch { doc.text('[imagem não pôde ser carregada]', 14, yy + 4); yy += 10 }
      } else { doc.text('[imagem não pôde ser carregada]', 14, yy + 4); yy += 10 }
    }
  }
  const pdfs = p.despesas.filter((d) => d.anexo_tipo === 'application/pdf')
  if (pdfs.length) {
    doc.addPage(); doc.setFontSize(11)
    doc.text('Comprovantes em PDF (baixe o ZIP de comprovantes para vê-los):', 14, 20)
    doc.setFontSize(9)
    pdfs.forEach((d, i) => doc.text(`• ${data(d.data)} · ${d.descritivo} · ${brl(d.valor)} · ${d.anexo_nome}`, 14, 28 + i * 5))
  }
  const paginas = doc.getNumberOfPages()
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i); doc.setFontSize(7); doc.setTextColor(150)
    doc.text(`Gerado em ${new Date().toLocaleString('pt-BR')} · Verba em Dia · página ${i}/${paginas}`, 14, 292)
  }
  await baixar(doc.output('blob'), `${nomeBase(p)}.pdf`)
}

export async function exportarExcel(p: PacotePrestacao) {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Verba em Dia'
  const ws = wb.addWorksheet('Prestação')
  ws.columns = [{ width: 18 }, { width: 12 }, { width: 44 }, { width: 14 }, { width: 18 }, { width: 10 }, { width: 14 }]
  const cab = [
    ['Prestação de Contas – ' + p.empresa.nome],
    [`Job: #${p.job.numero} – ${p.job.nome}`],
    [`Cliente: ${p.job.clientes?.nome || ''}`],
    [`Período: ${periodo(p.job.data_inicio, p.job.data_fim)}`],
    [`Produtor(a): ${p.produtor.nome}`],
    [`Status: ${NOME_STATUS[p.prest.status]}`],
    [],
  ]
  cab.forEach((l) => ws.addRow(l))
  ws.getRow(1).font = { bold: true, size: 14 }
  const h = ws.addRow(['Categoria', 'Data', 'Descritivo', 'NF/Recibo', 'Planilha/Linha', 'Anexo', 'Valor'])
  h.font = { bold: true, color: { argb: corEhClara(hexParaRgb(p.empresa.cor_primaria || '#8db5f2')) ? 'FF141414' : 'FFFFFFFF' } }
  h.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + (p.empresa.cor_primaria || '#8db5f2').replace('#', '').toUpperCase() } } })
  for (const g of agruparPorCategoria(p)) {
    g.itens.forEach((d) => {
      const r = ws.addRow([g.categoria.nome, data(d.data), d.descritivo + (d.km ? ` (${d.origem} → ${d.destino}, ${d.km} km)` : ''),
        d.nf_numero || '', [d.planilha_nome, d.planilha_linha].filter(Boolean).join(' / '), d.anexo_path ? 'Sim' : 'Não', Number(d.valor)])
      r.getCell(7).numFmt = '"R$" #,##0.00'
    })
    const s = ws.addRow(['', '', '', '', '', 'Subtotal', g.subtotal]); s.font = { bold: true }; s.getCell(7).numFmt = '"R$" #,##0.00'
  }
  const t = totais(p)
  ws.addRow([])
  for (const [rot, v] of [['Total de despesas', t.total], ['Adiantamento', t.adiantamento], [t.rotuloSaldo, Math.abs(t.saldo)]] as [string, number][]) {
    const r = ws.addRow(['', '', '', '', '', rot, v]); r.font = { bold: true }; r.getCell(7).numFmt = '"R$" #,##0.00'
  }
  const buf = await wb.xlsx.writeBuffer()
  await baixar(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${nomeBase(p)}.xlsx`)
}

/** ZIP com os comprovantes, em pastas por categoria, nome padronizado */
export async function exportarZip(p: PacotePrestacao): Promise<number> {
  const com = p.despesas.filter((d) => d.anexo_path)
  if (!com.length) return 0
  const urls = await urlsAssinadas(com)
  const zip = new JSZip()
  let n = 0
  for (const d of com) {
    if (!urls[d.id]) continue
    try {
      const blob = await (await fetch(urls[d.id])).blob()
      const cat = p.categorias.find((c) => c.id === d.categoria_id)?.nome || 'Outros'
      const ext = (d.anexo_nome?.split('.').pop() || 'bin').toLowerCase()
      const nome = `${d.data}__${limpar(cat)}__${Number(d.valor).toFixed(2).replace('.', '-')}__${d.nf_numero ? 'NF-' + limpar(d.nf_numero) : 'semNF'}__${d.id.slice(0, 8)}.${ext}`
      zip.folder(limpar(cat))!.file(nome, blob); n++
    } catch { /* ignora arquivo que falhou */ }
  }
  if (!n) return 0
  const conteudo = await zip.generateAsync({ type: 'blob' })
  await baixar(conteudo, `PC_${limpar(p.job.numero)}_${limpar(p.produtor.nome)}_${new Date().toISOString().slice(0, 10)}.zip`)
  return n
}
