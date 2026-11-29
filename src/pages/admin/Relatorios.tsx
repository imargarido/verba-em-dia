import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download } from 'lucide-react'
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { supabase, ok } from '../../lib/supabase'
import { baixar } from '../../lib/baixar'
import { useAuth } from '../../lib/auth'
import { listarCategorias, listarPerfis } from '../../lib/dados'
import { brl, data } from '../../lib/formato'
import { totais, type PacotePrestacao } from '../../lib/calculos'
import type { Adiantamento, Categoria, Despesa, Job, Perfil, Prestacao } from '../../lib/tipos'
import { NOME_STATUS } from '../../lib/tipos'
import { BotoesExportar } from '../../components/PrestacaoComum'
import { Carregando, SeloStatus, Titulo, Vazio } from '../../components/ui'

type PrestCompleta = Prestacao & { despesas: Despesa[]; adiantamentos: Adiantamento | null }
const CORES = ['#8db5f2', '#e4e4e7', '#5b7fb8', '#a1a1aa', '#c7d9f7', '#71717a', '#3f5f94', '#52525b']

export default function Relatorios() {
  const { empresa } = useAuth()
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [perfis, setPerfis] = useState<Perfil[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [jobId, setJobId] = useState('')
  const [produtorId, setProdutorId] = useState('')
  const [prests, setPrests] = useState<PrestCompleta[] | null>(null)

  useEffect(() => {
    Promise.all([
      supabase.from('jobs').select('*, clientes(nome)').order('criado_em', { ascending: false }).then(ok) as Promise<Job[]>,
      listarPerfis(), listarCategorias(true),
    ]).then(([j, p, c]) => { setJobs(j); setPerfis(p); setCategorias(c) })
  }, [])

  useEffect(() => {
    if (!jobId) { setPrests(null); return }
    setPrests(null)
    supabase.from('prestacoes').select('*, despesas(*), adiantamentos(*)').eq('job_id', jobId)
      .then((r) => setPrests(ok(r) as unknown as PrestCompleta[]))
  }, [jobId])

  const job = jobs?.find((j) => j.id === jobId)
  const filtradas = useMemo(() => (prests || []).filter((p) => !produtorId || p.produtor_id === produtorId), [prests, produtorId])
  const despesas = filtradas.flatMap((p) => p.despesas)
  const porCategoria = categorias
    .map((c, i) => ({ name: c.nome, value: despesas.filter((d) => d.categoria_id === c.id).reduce((s, d) => s + Number(d.valor), 0), color: CORES[i % CORES.length] }))
    .filter((x) => x.value > 0)
  const total = despesas.reduce((s, d) => s + Number(d.valor), 0)
  const adiantado = filtradas.reduce((s, p) => s + Number(p.adiantamentos?.valor || 0), 0)
  const produtoresDoJob = perfis.filter((p) => (prests || []).some((x) => x.produtor_id === p.id))

  const pacote = (p: PrestCompleta): PacotePrestacao => ({
    empresa: empresa!, job: job!, produtor: perfis.find((x) => x.id === p.produtor_id)!, prest: p,
    adiant: p.adiantamentos, despesas: p.despesas, categorias,
  })

  async function exportarConsolidado() {
    if (!job) return
    try {
      const ExcelJS = (await import('exceljs')).default
      const wb = new ExcelJS.Workbook()
      const ws = wb.addWorksheet('Despesas')
      ws.columns = [
        { header: 'Job', key: 'job', width: 12 }, { header: 'Nome do job', key: 'nome', width: 28 }, { header: 'Cliente', key: 'cliente', width: 20 },
        { header: 'Centro de custo', key: 'cc', width: 14 }, { header: 'Produtor', key: 'produtor', width: 22 }, { header: 'Status', key: 'status', width: 12 },
        { header: 'Categoria', key: 'categoria', width: 16 }, { header: 'Data', key: 'data', width: 11 }, { header: 'Descritivo', key: 'desc', width: 36 },
        { header: 'NF/Recibo', key: 'nf', width: 12 }, { header: 'Km', key: 'km', width: 8 }, { header: 'Pessoas', key: 'pessoas', width: 8 },
        { header: 'Anexo', key: 'anexo', width: 7 }, { header: 'Conferida', key: 'conf', width: 9 }, { header: 'Valor', key: 'valor', width: 13, style: { numFmt: '"R$" #,##0.00' } },
      ]
      ws.getRow(1).font = { bold: true }
      for (const p of filtradas) for (const d of p.despesas) {
        ws.addRow({
          job: job.numero, nome: job.nome, cliente: job.clientes?.nome || '', cc: job.centro_custo || '',
          produtor: perfis.find((x) => x.id === p.produtor_id)?.nome || '', status: NOME_STATUS[p.status],
          categoria: categorias.find((c) => c.id === d.categoria_id)?.nome || '', data: d.data, desc: d.descritivo,
          nf: d.nf_numero || '', km: d.km ?? '', pessoas: d.num_pessoas ?? '', anexo: d.anexo_path ? 'Sim' : 'Não',
          conf: d.status_item === 'validado' ? 'Sim' : 'Não', valor: Number(d.valor),
        })
      }
      ws.autoFilter = { from: 'A1', to: 'O1' }
      const buf = await wb.xlsx.writeBuffer()
      await baixar(new Blob([buf]), `Consolidado_${job.numero.replace(/[^\w-]+/g, '_')}.xlsx`)
    } catch (e) { toast.error((e as Error).message) }
  }

  if (!jobs) return <Carregando />
  return (
    <div>
      <Titulo>Relatórios</Titulo>
      <div className="cartao mb-5 grid gap-3 p-4 sm:grid-cols-2">
        <label><span className="rotulo">Job</span>
          <select className="campo" value={jobId} onChange={(e) => { setJobId(e.target.value); setProdutorId('') }}>
            <option value="">Selecione um job</option>
            {jobs.map((j) => <option key={j.id} value={j.id}>#{j.numero} – {j.nome}</option>)}
          </select>
        </label>
        <label><span className="rotulo">Produtor (opcional)</span>
          <select className="campo" value={produtorId} onChange={(e) => setProdutorId(e.target.value)} disabled={!jobId}>
            <option value="">Todos</option>
            {produtoresDoJob.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </label>
      </div>

      {!jobId && <Vazio>Escolha um job para ver os gastos.</Vazio>}
      {jobId && !prests && <Carregando />}
      {job && prests && (
        <>
          <div className="mb-5 grid grid-cols-3 gap-3">
            {[['Despesas', total], ['Adiantado', adiantado], [total - adiantado >= 0 ? 'A reembolsar' : 'A devolver', Math.abs(total - adiantado)]].map(([r, v]) => (
              <div key={r as string} className="cartao p-3 sm:p-4"><p className="text-xs text-slate-500 sm:text-sm">{r}</p><p className="text-sm font-bold sm:text-xl">{brl(v as number)}</p></div>
            ))}
          </div>
          <div className="cartao mb-5 p-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">Gastos por categoria</h2>
              {despesas.length > 0 && <button className="btn-secundario btn-pequeno" onClick={exportarConsolidado}><Download className="h-4 w-4" /> Planilha consolidada</button>}
            </div>
            {porCategoria.length === 0 ? <Vazio>Nenhuma despesa registrada.</Vazio> : (
              <div className="grid gap-4 md:grid-cols-2">
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie data={porCategoria} stroke="#151518" dataKey="value" nameKey="name" outerRadius={85} label={({ name, percent }) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}>
                      {porCategoria.map((x) => <Cell key={x.name} fill={x.color} />)}
                    </Pie>
                    <Tooltip formatter={(v) => brl(Number(v))} contentStyle={{ background: "#1d1d21", border: "1px solid #3a3a40", borderRadius: 8, color: "#f7f7f8" }} itemStyle={{ color: "#f7f7f8" }} cursor={{ fill: "rgba(141,181,242,0.08)" }} />
                  </PieChart>
                </ResponsiveContainer>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={porCategoria}>
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#9b9ba4" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#9b9ba4" }} width={60} />
                    <Tooltip formatter={(v) => brl(Number(v))} contentStyle={{ background: "#1d1d21", border: "1px solid #3a3a40", borderRadius: 8, color: "#f7f7f8" }} itemStyle={{ color: "#f7f7f8" }} cursor={{ fill: "rgba(141,181,242,0.08)" }} />
                    <Bar dataKey="value" name="Valor" radius={[6, 6, 0, 0]}>{porCategoria.map((x) => <Cell key={x.name} fill={x.color} />)}</Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <h2 className="mb-3 text-lg font-semibold">Prestações de contas</h2>
          {filtradas.length === 0 && <div className="cartao"><Vazio>Nenhuma prestação encontrada.</Vazio></div>}
          <div className="grid gap-3 md:grid-cols-2">
            {filtradas.map((p) => {
              const pk = pacote(p)
              if (!pk.produtor) return null
              const t = totais(pk)
              return (
                <div key={p.id} className="cartao space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link to={`/validacoes/${p.id}`} className="font-medium hover:text-marca">{pk.produtor.nome}</Link>
                      <p className="text-xs text-slate-500">{p.adiantamentos ? `Adiantamento ${brl(p.adiantamentos.valor)}${p.adiantamentos.descricao ? ' · ' + p.adiantamentos.descricao : ''}` : 'Sem adiantamento'}{p.data_validacao ? ` · validada em ${data(p.data_validacao)}` : ''}</p>
                    </div>
                    <SeloStatus status={p.status} />
                  </div>
                  <div className="text-sm">
                    {categorias.map((c) => {
                      const v = p.despesas.filter((d) => d.categoria_id === c.id).reduce((s, d) => s + Number(d.valor), 0)
                      return v > 0 ? <div key={c.id} className="flex justify-between text-slate-600"><span>{c.nome}</span><span>{brl(v)}</span></div> : null
                    })}
                    <div className="mt-1 flex justify-between border-t border-slate-100 pt-1 font-medium"><span>Total</span><span>{brl(t.total)}</span></div>
                    <div className={`flex justify-between font-semibold ${t.saldo > 0 ? 'text-emerald-700' : t.saldo < 0 ? 'text-red-700' : ''}`}><span>{t.rotuloSaldo}</span><span>{brl(Math.abs(t.saldo))}</span></div>
                  </div>
                  <BotoesExportar p={pk} />
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
