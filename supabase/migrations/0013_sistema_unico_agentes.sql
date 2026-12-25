-- Sistema único da V8: funil de clientes da própria agência, avisos da tela Hoje e agentes.
-- Somente administradores leem e alteram. Os agentes de regra fixa rodam no banco (pg_cron).

-- Vencimento da fatura (a tabela nasce com o V8 Pagamentos, fora deste repositório).
alter table if exists public.v8_faturas add column if not exists vencimento date;

-- ---------------------------------------------------------------- clientes (funil da V8)
create table if not exists public.v8_clientes (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique default gen_random_uuid()::text,   -- evita repetir o mesmo contato (CRM, site ou Instagram)
  nome text not null check (length(trim(nome)) > 0),
  especialidade text not null default '',
  cidade text not null default '',
  registro text not null default '',                            -- CRM/RQE, quando público
  telefone text not null default '',
  email text not null default '',
  site text not null default '',
  instagram text not null default '',
  motivo text not null default '',
  mensagem text not null default '',
  fontes text[] not null default '{}',
  etapa text not null default 'novo' check (etapa in ('novo', 'abordado', 'conversa', 'reuniao', 'proposta', 'fechado', 'descartado')),
  origem text not null default 'manual',
  valor_mensal numeric not null default 0 check (valor_mensal >= 0),
  dia_vencimento smallint check (dia_vencimento between 1 and 28),
  proximo_passo text not null default '',
  proximo_em date,
  notas text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists v8_clientes_etapa on public.v8_clientes (etapa);

-- ---------------------------------------------------------------- agentes, avisos e execuções
create table if not exists public.v8_agentes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  nome text not null,
  descricao text not null default '',
  horario text not null default '',
  roda_em text not null default 'banco' check (roda_em in ('banco', 'claude', 'externo')),
  ativo boolean not null default true,
  ordem smallint not null default 0,
  ultima_execucao timestamptz,
  ultimo_ok boolean,
  ultimo_resumo text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.v8_avisos (
  id uuid primary key default gen_random_uuid(),
  agente text not null references public.v8_agentes (slug) on update cascade,
  chave text not null unique,                                   -- o mesmo assunto não volta depois de feito ou dispensado
  tipo text not null default 'lembrete' check (tipo in ('decisao', 'cobranca', 'lembrete', 'sugestao', 'conteudo')),
  prioridade smallint not null default 2 check (prioridade between 1 and 3),
  titulo text not null,
  texto text not null default '',
  mensagem text not null default '',                            -- pronta para copiar; o envio é sempre de uma pessoa
  link text not null default '',
  project_id uuid references public.projects (id) on delete cascade,
  status text not null default 'aberto' check (status in ('aberto', 'feito', 'dispensado', 'encerrado')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists v8_avisos_status on public.v8_avisos (status, prioridade);
create index if not exists v8_avisos_agente on public.v8_avisos (agente);
create index if not exists v8_avisos_projeto on public.v8_avisos (project_id);

create table if not exists public.v8_agente_execucoes (
  id uuid primary key default gen_random_uuid(),
  agente text not null references public.v8_agentes (slug) on update cascade,
  ok boolean not null default true,
  resumo text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists v8_agente_execucoes_agente on public.v8_agente_execucoes (agente, created_at desc);

do $$ declare t text; begin
  foreach t in array array['v8_clientes', 'v8_agentes', 'v8_avisos', 'v8_agente_execucoes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('create policy admin_all on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
    if t <> 'v8_agente_execucoes' then
      execute format('create trigger trg_touch before update on public.%I for each row execute function public.touch_updated_at()', t);
    end if;
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

insert into public.v8_agentes (slug, nome, descricao, horario, roda_em, ordem) values
  ('medicos', 'Médicos', 'Busca médicos em fontes públicas e coloca no funil, com o motivo e a mensagem prontos.', 'Todo dia', 'claude', 1),
  ('projetos', 'Projetos', 'Acha evento vencido, projeto sem data, tarefa atrasada e pendência parada.', 'Todo dia, 7h20', 'banco', 2),
  ('cobranca', 'Cobrança', 'Avisa fatura em aberto, comprovante para conferir, vencimento chegando e contrato sem assinatura.', 'Todo dia, 7h20', 'banco', 3),
  ('melhorias', 'Melhorias', 'Revisa sites, páginas e propostas e sugere três mudanças.', 'Toda segunda', 'claude', 4),
  ('conteudo', 'Conteúdo', 'Prepara ideias e roteiros para você e para os experts.', 'Toda sexta', 'claude', 5),
  ('rota-brusca', 'Placar Rota Brusca', 'Copia a planilha de vendas para o placar.', 'Todo dia, 8h', 'externo', 6)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------- funções internas dos agentes
create or replace function public.v8_avisar(p_agente text, p_chave text, p_tipo text, p_prioridade int, p_titulo text, p_texto text,
  p_mensagem text default '', p_link text default '', p_projeto uuid default null) returns text
language sql security definer set search_path = public as $$
  insert into public.v8_avisos (agente, chave, tipo, prioridade, titulo, texto, mensagem, link, project_id)
  values (p_agente, p_chave, p_tipo, p_prioridade, p_titulo, p_texto, p_mensagem, p_link, p_projeto)
  on conflict (chave) do update set titulo = excluded.titulo, texto = excluded.texto, mensagem = excluded.mensagem, link = excluded.link,
    tipo = excluded.tipo, prioridade = excluded.prioridade,
    status = case when v8_avisos.status = 'encerrado' then 'aberto' else v8_avisos.status end
  returning chave
$$;

create or replace function public.v8_registrar_execucao(p_agente text, p_ok boolean, p_resumo text) returns void
language sql security definer set search_path = public as $$
  insert into public.v8_agente_execucoes (agente, ok, resumo) values (p_agente, p_ok, p_resumo);
  update public.v8_agentes set ultima_execucao = now(), ultimo_ok = p_ok, ultimo_resumo = p_resumo where slug = p_agente;
$$;

create or replace function public.v8_agente_projetos() returns text
language plpgsql security definer set search_path = public as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  vivos text[] := '{}';
  r record;
begin
  for r in select p.id, p.name, p.event_date, coalesce(e.professional_name, e.full_name) expert
           from projects p left join experts e on e.id = p.expert_id
           where not p.archived and not p.is_demo and p.status <> 'inativo' and p.event_date is not null loop
    if r.event_date < hoje then
      vivos := vivos || v8_avisar('projetos', format('evento-passou:%s:%s', r.id, r.event_date), 'decisao', 1,
        format('%s: o evento já passou', r.name),
        format('Era %s e o projeto de %s continua aberto. Encerre o projeto ou marque a nova data.', to_char(r.event_date, 'DD/MM'), r.expert),
        '', '/projetos/' || r.id, r.id);
    elsif r.event_date <= hoje + 14 then
      vivos := vivos || v8_avisar('projetos', format('evento-perto:%s:%s', r.id, r.event_date), 'lembrete', 1,
        case when r.event_date = hoje then format('%s: o evento é hoje', r.name) else format('%s: faltam %s dia(s)', r.name, r.event_date - hoje) end,
        format('Evento de %s em %s. Tarefas abertas: %s.', r.expert, to_char(r.event_date, 'DD/MM'),
          (select count(*) from tasks t where t.project_id = r.id and t.status <> 'concluida')),
        '', '/projetos/' || r.id, r.id);
    end if;
  end loop;

  select count(*) n, string_agg(p.name, ', ' order by p.name) nomes, md5(string_agg(p.id::text, ',' order by p.id)) h into r
  from projects p where not p.archived and not p.is_demo and p.status <> 'inativo' and p.event_date is null and p.end_date is null
    and not exists (select 1 from tasks t where t.project_id = p.id and t.status <> 'concluida');
  if r.n > 0 then
    vivos := vivos || v8_avisar('projetos', 'sem-data:' || r.h, 'decisao', 2, format('%s projeto(s) sem data e sem tarefa', r.n),
      r.nomes || '. Defina uma data ou arquive os que não vão acontecer.', '', '/projetos');
  end if;

  for r in select p.id, p.name, count(*) n, min(t.due_date) mais_antiga, string_agg(t.title, '; ' order by t.due_date) titulos
           from tasks t join projects p on p.id = t.project_id
           where not p.archived and not t.is_demo and t.status <> 'concluida' and t.due_date < hoje group by p.id, p.name loop
    vivos := vivos || v8_avisar('projetos', format('tarefas-atrasadas:%s:%s', r.id, to_char(hoje, 'IYYY-IW')), 'lembrete', 1,
      format('%s: %s tarefa(s) atrasada(s)', r.name, r.n), left(r.titulos, 400), '', '/tarefas', r.id);
  end loop;

  select count(*) n, string_agg(titulo, '; ' order by prioridade, id) titulos, md5(string_agg(id::text, ',' order by id)) h into r
  from em_sugestoes where status = 'aberta' and tipo = 'pendencia' and prazo = 'atrasado';
  if r.n > 0 then
    vivos := vivos || v8_avisar('projetos', 'million:' || r.h, 'lembrete', 2, format('E-commerce Million: %s pendência(s) atrasada(s)', r.n),
      left(r.titulos, 600), '', '/comercial');
  end if;

  update v8_avisos set status = 'encerrado' where agente = 'projetos' and status = 'aberto' and chave <> all (vivos);
  return format('%s assunto(s) em aberto.', (select count(*) from v8_avisos where agente = 'projetos' and status = 'aberto'));
end $$;

create or replace function public.v8_agente_cobranca() returns text
language plpgsql security definer set search_path = public as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  vivos text[] := '{}';
  r record; d int; venc date; valor text; atual text; msg text; tit text; etapa text; lk text;
begin
  for r in select f.*, (coalesce(f.nota_emitida_em, f.criado_em) at time zone 'America/Sao_Paulo')::date emitida
           from v8_faturas f where f.status in ('aberta', 'em_conferencia', 'comprovante_ok') and f.cliente not ilike 'teste%' loop
    valor := 'R$ ' || translate(to_char(r.valor, 'FM999G999G990D00'), ',.', '.,');
    lk := 'https://aceleracao.v8.ia.br/pagar/?t=' || r.token;
    if r.status <> 'aberta' then
      vivos := vivos || v8_avisar('cobranca', format('comprovante:%s', r.id), 'decisao', 1, format('%s: comprovante para conferir', r.cliente),
        format('%s. Veja se o dinheiro caiu na conta e marque como paga.', valor),
        format('Recebi o comprovante, obrigado! Assim que o pagamento compensar, eu te confirmo por aqui.'), '/cobranca');
      continue;
    end if;
    if r.vencimento is null then
      d := hoje - r.emitida;
      etapa := 'sem-venc-' || (d / 7);
      tit := format('%s: %s em aberto', r.cliente, valor);
      msg := format(E'Oi, [nome], tudo bem? A fatura de %s já foi enviada, mas o pagamento ainda não compensou por aqui.\nSe você já pagou, me manda o comprovante, por favor? Se ainda não, o link é este: %s', valor, lk);
    else
      d := hoje - r.vencimento;
      continue when d < -5;
      atual := 'R$ ' || translate(to_char(round(r.valor * (1.02 + 0.01 * greatest(d, 0) / 30.0), 2), 'FM999G999G990D00'), ',.', '.,');
      if d < 0 then
        etapa := 'antes'; tit := format('%s: vence em %s dia(s)', r.cliente, -d);
        msg := format('Oi, [nome], tudo bem? Aqui é o Victor, da V8. Sua fatura de %s vence no dia %s. Já deixo o link para você se programar: %s', valor, to_char(r.vencimento, 'DD/MM'), lk);
      elsif d = 0 then
        etapa := 'dia'; tit := format('%s: vence hoje', r.cliente);
        msg := format('Bom dia, [nome]! Sua fatura da V8 vence hoje: %s. O pagamento é por aqui: %s', valor, lk);
      elsif d <= 4 then
        etapa := 'aviso'; tit := format('%s: venceu há %s dia(s)', r.cliente, d);
        msg := format(E'Oi, [nome]! Ainda não localizei o pagamento que venceu no dia %s. Aconteceu alguma coisa ou só passou na correria? O link continua valendo: %s\nSe já pagou, me manda o comprovante que eu dou baixa.', to_char(r.vencimento, 'DD/MM'), lk);
      elsif d = 5 then
        etapa := 'ultimo'; tit := format('%s: último dia sem multa', r.cliente);
        msg := format(E'[nome], hoje é o último dia para pagar sem multa. O valor é %s: %s\nConsegue resolver ainda hoje?', valor, lk);
      elsif d <= 12 then
        etapa := 'multa'; tit := format('%s: %s dias de atraso, com multa', r.cliente, d);
        msg := format(E'Oi, [nome]. O prazo sem multa terminou. Como está no contrato, entram multa de 2%% e juros de 1%% ao mês. O valor atualizado é %s: %s\nQue dia você consegue pagar?', atual, lk);
      else
        etapa := 'ligar-' || (d / 7); tit := format('%s: %s dias de atraso, hora de ligar', r.cliente, d);
        msg := format('[nome], sua fatura do dia %s continua em aberto e eu quero resolver isso com você. Posso te ligar hoje? Se precisar combinar uma data, a gente acerta nessa ligação.', to_char(r.vencimento, 'DD/MM'));
      end if;
    end if;
    vivos := vivos || v8_avisar('cobranca', format('fatura:%s:%s', r.id, etapa), 'cobranca', 1, tit,
      concat_ws('. ', 'Nota ' || nullif(r.nota_numero, ''), nullif(r.periodo, ''), valor,
        case when etapa = 'multa' then 'Antes de enviar, confira se o contrato prevê multa e juros' end) || '.', msg, '/cobranca');
  end loop;

  -- Cliente ativo com vencimento chegando e sem fatura do mês.
  for r in select c.* from v8_clientes c where c.etapa = 'fechado' and c.valor_mensal > 0 and c.dia_vencimento is not null loop
    venc := make_date(extract(year from hoje)::int, extract(month from hoje)::int, r.dia_vencimento);
    if venc < hoje then venc := (venc + interval '1 month')::date; end if;
    if venc - hoje <= 7 and not exists (select 1 from v8_faturas f where lower(f.cliente) = lower(r.nome) and f.status <> 'cancelada' and f.criado_em > venc - interval '25 days') then
      vivos := vivos || v8_avisar('cobranca', format('emitir:%s:%s', r.id, venc), 'cobranca', 1, format('%s: emitir a cobrança do mês', r.nome),
        format('Vence em %s, no valor de R$ %s, e ainda não há fatura.', to_char(venc, 'DD/MM'), translate(to_char(r.valor_mensal, 'FM999G999G990D00'), ',.', '.,')), '', '/cobranca');
    end if;
  end loop;

  for r in select doc.id, doc.titulo, doc.criado_em, string_agg(s.nome, ', ' order by s.ordem) nomes
           from v8_assin_docs doc join v8_assin_signatarios s on s.doc_id = doc.id and s.assinado_em is null
           where doc.status = 'pendente' group by doc.id, doc.titulo, doc.criado_em loop
    vivos := vivos || v8_avisar('cobranca', format('contrato:%s:%s', r.id, (hoje - r.criado_em::date) / 7), 'lembrete', 2, 'Contrato esperando assinatura',
      format('%s. Falta assinar: %s.', r.titulo, r.nomes), 'Oi, [nome], tudo bem? O contrato da V8 ainda está esperando a sua assinatura. Consegue assinar hoje? Leva um minuto pelo celular.', '/cobranca');
  end loop;

  update v8_avisos set status = 'encerrado' where agente = 'cobranca' and status = 'aberto' and chave <> all (vivos);
  return format('%s assunto(s) em aberto.', (select count(*) from v8_avisos where agente = 'cobranca' and status = 'aberto'));
end $$;

create or replace function public.v8_rodar_agentes_banco() returns void
language plpgsql security definer set search_path = public as $$
declare s text; res text;
begin
  foreach s in array array['projetos', 'cobranca'] loop
    continue when not (select ativo from v8_agentes where slug = s);
    begin
      if s = 'projetos' then res := v8_agente_projetos(); else res := v8_agente_cobranca(); end if;
      perform v8_registrar_execucao(s, true, res);
    exception when others then
      perform v8_registrar_execucao(s, false, 'Falhou: ' || sqlerrm);
    end;
  end loop;
end $$;

-- ---------------------------------------------------------------- funções chamadas pelo sistema (só administradores)
create or replace function public.v8_conferir_agora() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Somente administradores.' using errcode = '42501'; end if;
  perform v8_rodar_agentes_banco();
end $$;

-- As faturas e os contratos têm tokens e PDFs: o painel recebe só os campos que mostra.
create or replace function public.v8_painel_cobranca() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Somente administradores.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'faturas', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'cliente', f.cliente, 'periodo', f.periodo, 'valor', f.valor, 'nota', f.nota_numero,
        'status', f.status, 'vencimento', f.vencimento, 'criado_em', f.criado_em, 'pago_em', f.pago_em, 'token', f.token) order by f.criado_em desc)
      from v8_faturas f where f.cliente not ilike 'teste%'), '[]'),
    'contratos', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'titulo', d.titulo, 'status', d.status, 'criado_em', d.criado_em, 'concluido_em', d.concluido_em,
        'signatarios', (select coalesce(jsonb_agg(jsonb_build_object('nome', s.nome, 'status', s.status) order by s.ordem), '[]') from v8_assin_signatarios s where s.doc_id = d.id)) order by d.criado_em desc)
      from v8_assin_docs d), '[]'));
end $$;

create or replace function public.v8_fatura_atualizar(p_id uuid, p_vencimento date, p_paga boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Somente administradores.' using errcode = '42501'; end if;
  update v8_faturas set vencimento = p_vencimento,
    status = case when p_paga then 'paga' when status = 'paga' then 'aberta' else status end,
    pago_em = case when p_paga then coalesce(pago_em, now()) end
  where id = p_id and status in ('aberta', 'em_conferencia', 'comprovante_ok', 'paga');
  if not found then raise exception 'Fatura não encontrada.'; end if;
  if (select ativo from v8_agentes where slug = 'cobranca') then perform v8_agente_cobranca(); end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['v8_avisar(text,text,text,int,text,text,text,text,uuid)', 'v8_registrar_execucao(text,boolean,text)', 'v8_agente_projetos()', 'v8_agente_cobranca()', 'v8_rodar_agentes_banco()',
    'v8_conferir_agora()', 'v8_painel_cobranca()', 'v8_fatura_atualizar(uuid,date,boolean)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['v8_conferir_agora()', 'v8_painel_cobranca()', 'v8_fatura_atualizar(uuid,date,boolean)'] loop
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- 7h20 em Brasília, todo dia.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('v8_agentes_banco', '20 10 * * *', 'select public.v8_rodar_agentes_banco()');
  end if;
end $$;
