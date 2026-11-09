-- B2B / Atacado: pipeline de lojas multimarcas e pontos de venda (prospecção + revenda).
-- Espelha a tabela public.afiliados, sem a máquina de cupom/comissão/venda-mensal.
-- Rodar UMA vez no SQL Editor do Supabase.

create table if not exists public.b2b (
  id uuid primary key default gen_random_uuid(),
  empresa text not null,
  regiao text default '',
  cidade text default '',
  instagram text default '',
  site text default '',
  contato text default '',
  status text default 'A contatar',
  potencial text default '',
  pedido_minimo text default '',
  condicao_atacado text default '',
  origem text not null default 'ativo',  -- 'ativo' (nós prospectamos) | 'landing' (entrou sozinho)
  data_contato date,
  vendas numeric default 0,
  decisao text default '',
  obs text default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.b2b enable row level security;

drop policy if exists b2b_select on public.b2b;
create policy b2b_select on public.b2b for select to authenticated using (true);
drop policy if exists b2b_insert on public.b2b;
create policy b2b_insert on public.b2b for insert to authenticated with check (true);
drop policy if exists b2b_update on public.b2b;
create policy b2b_update on public.b2b for update to authenticated using (true) with check (true);
