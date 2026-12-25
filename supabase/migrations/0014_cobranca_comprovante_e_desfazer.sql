-- Desfazer um pagamento devolve a fatura ao status anterior, e o administrador consegue abrir o comprovante.
alter table if exists public.v8_faturas add column if not exists status_antes_paga text;

create or replace function public.v8_painel_cobranca() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Somente administradores.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'faturas', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'cliente', f.cliente, 'periodo', f.periodo, 'valor', f.valor, 'nota', f.nota_numero,
        'status', f.status, 'vencimento', f.vencimento, 'criado_em', f.criado_em, 'pago_em', f.pago_em, 'token', f.token,
        'comprovante', (select c.arquivo from v8_comprovantes c where c.fatura_id = f.id order by c.criado_em desc limit 1)) order by f.criado_em desc)
      from v8_faturas f where f.cliente not ilike 'teste%'), '[]'),
    'contratos', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'titulo', d.titulo, 'status', d.status, 'criado_em', d.criado_em, 'concluido_em', d.concluido_em,
        'signatarios', (select coalesce(jsonb_agg(jsonb_build_object('nome', s.nome, 'status', case when s.assinado_em is null then 'pendente' else 'assinado' end) order by s.ordem), '[]') from v8_assin_signatarios s where s.doc_id = d.id)) order by d.criado_em desc)
      from v8_assin_docs d), '[]'));
end $$;

create or replace function public.v8_fatura_atualizar(p_id uuid, p_vencimento date, p_paga boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Somente administradores.' using errcode = '42501'; end if;
  update v8_faturas set vencimento = p_vencimento,
    status_antes_paga = case when p_paga and status <> 'paga' then status when p_paga then status_antes_paga end,
    status = case when p_paga then 'paga' when status = 'paga' then coalesce(status_antes_paga, 'aberta') else status end,
    pago_em = case when p_paga then coalesce(pago_em, now()) end
  where id = p_id and status in ('aberta', 'em_conferencia', 'comprovante_ok', 'paga');
  if not found then raise exception 'Fatura não encontrada.'; end if;
  if (select ativo from v8_agentes where slug = 'cobranca') then perform v8_agente_cobranca(); end if;
end $$;

-- O bucket continua privado: a tela usa um link assinado de um minuto.
drop policy if exists v8_comprovantes_admin_read on storage.objects;
create policy v8_comprovantes_admin_read on storage.objects for select to authenticated using (bucket_id = 'v8-comprovantes' and public.is_admin());
