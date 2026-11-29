import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import { Toaster } from 'sonner'
import App from './App'
import { ConfirmarHost } from './components/Confirmar'
import { AuthProvider } from './lib/auth'
import { modoDemo } from './lib/supabase'
import './index.css'

const Roteador = modoDemo ? HashRouter : BrowserRouter

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Roteador>
      <AuthProvider>
        <App />
        <ConfirmarHost />
        <Toaster theme="dark" richColors position="top-center" />
      </AuthProvider>
    </Roteador>
  </React.StrictMode>,
)
