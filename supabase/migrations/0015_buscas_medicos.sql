-- Pedidos de busca feitos pelo botão da tela Médicos. O agente (Claude) lê a fila, pesquisa e grava em v8_clientes.
create table if not exists public.v8_buscas (
  id uuid primary key default gen_random_uuid(),
  especialidade text not null check (char_length(especialidade) between 2 and 80),
  regiao text not null check (char_length(regiao) between 2 and 80),
  status text not null default 'pendente' check (status in ('pendente', 'buscando', 'concluida', 'falhou', 'cancelada')),
  novos integer not null default 0,
  resumo text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists v8_buscas_uma_aberta on public.v8_buscas ((true)) where status in ('pendente', 'buscando');
alter table public.v8_buscas enable row level security;
revoke all on public.v8_buscas from anon;
create policy admin_all on public.v8_buscas for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create trigger trg_touch before update on public.v8_buscas for each row execute function public.touch_updated_at();
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.v8_buscas;
  end if;
end $$;
