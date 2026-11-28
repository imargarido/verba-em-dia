import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth, ehGestor } from './lib/auth'
import { configurado } from './lib/supabase'
import { Layout, type ItemMenu } from './components/Layout'
import { Carregando } from './components/ui'
import Entrar, { CaixaAcesso } from './pages/acesso/Entrar'
import CriarConta from './pages/acesso/CriarConta'
import { EsqueciSenha, NovaSenha } from './pages/acesso/Senha'
import SemEmpresa from './pages/acesso/SemEmpresa'
import MeusDados from './pages/MeusDados'
import Inicio from './pages/admin/Inicio'
import Jobs from './pages/admin/Jobs'
import JobForm from './pages/admin/JobForm'
import Validacoes from './pages/admin/Validacoes'
import Validar from './pages/admin/Validar'
import Equipe from './pages/admin/Equipe'
import Configuracoes from './pages/admin/Configuracoes'
import MeusJobs from './pages/produtor/MeusJobs'
import PrestacaoProdutor from './pages/produtor/Prestacao'
import Plataforma from './pages/plataforma/Plataforma'

const Relatorios = lazy(() => import('./pages/admin/Relatorios'))

export default function App() {
  const { carregando, sessao, perfil, empresa, donoPlataforma, sair } = useAuth()

  if (!configurado)
    return (
      <CaixaAcesso titulo="Configuração pendente" sub="Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (veja o arquivo .env.example).">
        <span />
      </CaixaAcesso>
    )
  if (carregando) return <Carregando tela />

  if (!sessao)
    return (
      <Routes>
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/criar-conta" element={<CriarConta />} />
        <Route path="/esqueci-senha" element={<EsqueciSenha />} />
        <Route path="*" element={<Navigate to="/entrar" replace />} />
      </Routes>
    )

  if (!perfil) {
    if (donoPlataforma)
      return (
        <Routes>
          <Route element={<Layout menu={[{ para: '/plataforma', rotulo: 'Plataforma' }]} />}>
            <Route path="/plataforma" element={<Plataforma />} />
            <Route path="/meus-dados" element={<MeusDados />} />
          </Route>
          <Route path="*" element={<Navigate to="/plataforma" replace />} />
        </Routes>
      )
    return (
      <Routes>
        <Route path="/nova-senha" element={<NovaSenha />} />
        <Route path="*" element={<SemEmpresa />} />
      </Routes>
    )
  }

  if (!perfil.ativo || (empresa && !empresa.ativo))
    return (
      <CaixaAcesso titulo="Acesso suspenso" sub={!perfil.ativo ? 'Seu usuário foi desativado. Fale com o administrador da sua empresa.' : 'O acesso desta empresa está suspenso. Fale com o suporte do Verba em Dia.'}>
        <button className="btn-secundario w-full" onClick={sair}>Sair</button>
      </CaixaAcesso>
    )

  if (ehGestor(perfil)) {
    const menu: ItemMenu[] = [
      { para: '/', rotulo: 'Início', fim: true },
      { para: '/jobs', rotulo: 'Jobs' },
      { para: '/validacoes', rotulo: 'Validações' },
      { para: '/relatorios', rotulo: 'Relatórios' },
      { para: '/equipe', rotulo: 'Equipe' },
    ]
    if (perfil.papel === 'admin') menu.push({ para: '/configuracoes', rotulo: 'Configurações' })
    if (donoPlataforma) menu.push({ para: '/plataforma', rotulo: 'Plataforma' })
    return (
      <Routes>
        <Route element={<Layout menu={menu} />}>
          <Route index element={<Inicio />} />
          <Route path="/jobs" element={<Jobs />} />
          <Route path="/jobs/novo" element={<JobForm />} />
          <Route path="/jobs/:id" element={<JobForm />} />
          <Route path="/validacoes" element={<Validacoes />} />
          <Route path="/validacoes/:id" element={<Validar />} />
          <Route path="/relatorios" element={<Suspense fallback={<Carregando />}><Relatorios /></Suspense>} />
          <Route path="/equipe" element={<Equipe />} />
          {perfil.papel === 'admin' && <Route path="/configuracoes" element={<Configuracoes />} />}
          {donoPlataforma && <Route path="/plataforma" element={<Plataforma />} />}
          <Route path="/meus-dados" element={<MeusDados />} />
          <Route path="/nova-senha" element={<NovaSenha />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    )
  }

  return (
    <Routes>
      <Route element={<Layout menu={[{ para: '/', rotulo: 'Meus jobs', fim: true }]} />}>
        <Route index element={<MeusJobs />} />
        <Route path="/prestacao/:id" element={<PrestacaoProdutor />} />
        <Route path="/meus-dados" element={<MeusDados />} />
        <Route path="/nova-senha" element={<NovaSenha />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
