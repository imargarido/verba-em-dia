# Verba em Dia

Prestação de contas de eventos, do adiantamento à aprovação. Produto multiempresa (SaaS): cada empresa cliente tem seus próprios usuários, jobs, regras, logo e cor, com dados isolados.

## Funcionalidades

- **Cadastro self-service da empresa**: quem cria a conta vira administrador.
- **Perfis**: Administrador (tudo, inclusive configurações e equipe), Gestor (jobs, validações, relatórios e produtores) e Produtor(a) (só os próprios jobs).
- **Jobs**: nº, nome, cliente, período, centro de custo, produtores e adiantamentos (limite configurável por produtor; cada adiantamento gera uma prestação). Status ativo, encerrado e finalizado.
- **Prestação de contas no celular**: categorias configuráveis, foto ou PDF do comprovante (fotos reduzidas automaticamente), cálculo automático de quilometragem, limite por pessoa em alimentação com justificativa, justificativa para despesa sem comprovante, rascunho, envio, correção após reprovação.
- **Validação**: conferência item a item, comentário por item, aprovar ou reprovar com motivo, reabrir (admin) e histórico de quem fez o quê.
- **Relatórios**: gráficos por categoria, totais, saldo, planilha consolidada do job, PDF com fotos dos comprovantes, Excel e ZIP de comprovantes organizado por categoria.
- **Configurações da empresa**: logo, cor, CNPJ, regras de reembolso e categorias.
- **Avisos por e-mail** (Resend): envio para validação, aprovação e reprovação.
- **Painel da plataforma** (dono do produto): todas as empresas, plano e suspensão.

## Tecnologia

React + TypeScript + Vite + Tailwind, Supabase (Postgres com RLS, Auth, Storage e Edge Functions). Hospedagem estática (Netlify, `netlify.toml` incluso).

## Como colocar no ar

1. **Supabase**: crie um projeto e rode `supabase/migrations/*.sql` (SQL Editor ou `supabase db push`).
2. **Funções**: publique `supabase/functions/gerenciar-usuario` e `supabase/functions/notificar`.
3. **E-mail (opcional)**: nas secrets das funções, defina `RESEND_API_KEY`, `EMAIL_REMETENTE` (ex.: `Verba em Dia <avisos@seudominio.com.br>`) e `APP_URL` (endereço do app).
4. **Auth**: em Authentication → URL Configuration, coloque o endereço do app em Site URL e Redirect URLs.
5. **App**: copie `.env.example` para `.env.local` (ou configure no Netlify) com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
6. **Dono da plataforma**: depois de criar sua conta, rode no SQL Editor:
   `insert into plataforma_admins (user_id) select id from auth.users where email = 'seu@email.com';`

## Desenvolvimento

```bash
npm install
npm run dev
```

Testes das regras de segurança do banco (Postgres local):

```bash
psql -d banco_teste -f supabase/tests/stub_supabase.sql -f supabase/migrations/20261128000001_schema.sql -f supabase/tests/rls_test.sql
```
