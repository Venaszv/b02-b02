-- ============================================================================
-- SISB02 | 01 - Sistema de frequência automatizada
-- ----------------------------------------------------------------------------
-- 100% ADITIVO: só cria objetos novos (prefixo freq_). Não apaga nem altera
-- nada que já exista. Pode ser executado mais de uma vez sem duplicar dados.
-- Como executar: Supabase > SQL Editor > New query > colar tudo > Run.
-- ============================================================================

-- ---------- 1. TABELAS -------------------------------------------------------

-- Quem pode fazer a chamada / corrigir (a administração controla esta lista)
create table if not exists public.freq_autorizados (
    codigo      text primary key,                       -- ex.: B02001
    nome        text,
    pode_chamar boolean not null default true,          -- fazer e finalizar chamada
    pode_corrigir boolean not null default false,       -- corrigir após finalizar
    ativo       boolean not null default true,
    criado_em   timestamptz not null default now()
);

-- Uma linha por reunião do calendário (evento_id = id do evento em calendar[])
create table if not exists public.freq_reunioes (
    id          uuid primary key default gen_random_uuid(),
    evento_id   text not null unique,                   -- impede reunião duplicada
    titulo      text not null,
    data        date not null,
    hora        time,
    local       text,
    tipo        text not null default 'ORDINARIA',
    gestao      text,                                   -- ex.: 2026.2 (para frequência por gestão)
    inicio_em   timestamptz,                            -- data+hora em America/Bahia
    criado_em   timestamptz not null default now()
);

-- Uma chamada por reunião e por grupo (FILHAS ou CONSELHO, sempre separadas)
create table if not exists public.freq_chamadas (
    id                  uuid primary key default gen_random_uuid(),
    reuniao_id          uuid not null references public.freq_reunioes(id),
    grupo               text not null check (grupo in ('FILHAS', 'CONSELHO')),
    status              text not null default 'RASCUNHO' check (status in ('RASCUNHO', 'FINALIZADA')),
    responsavel_codigo  text not null,
    responsavel_nome    text,
    criado_em           timestamptz not null default now(),
    atualizado_em       timestamptz not null default now(),
    finalizada_em       timestamptz,
    finalizada_por      text,
    unique (reuniao_id, grupo)                          -- impede chamada duplicada
);

-- Situação de cada integrante em cada chamada
create table if not exists public.freq_presencas (
    id                  uuid primary key default gen_random_uuid(),
    chamada_id          uuid not null references public.freq_chamadas(id),
    integrante_codigo   text not null,
    integrante_nome     text,                           -- foto do nome na época
    situacao            text not null check (situacao in ('PRESENTE', 'AUSENTE', 'JUSTIFICADA')),
    justificativa       text,
    atualizado_em       timestamptz not null default now(),
    atualizado_por      text,
    unique (chamada_id, integrante_codigo)              -- impede registro duplicado
);

-- Histórico de alterações (somente inclusão: não pode ser editado nem apagado)
create table if not exists public.freq_historico (
    id                  bigint generated always as identity primary key,
    chamada_id          uuid references public.freq_chamadas(id),
    integrante_codigo   text,
    acao                text not null,                  -- ABRIU, SALVOU_RASCUNHO, FINALIZOU, CORRIGIU
    valor_anterior      jsonb,
    valor_novo          jsonb,
    motivo              text,
    feito_por_codigo    text not null,
    feito_por_nome      text,
    criado_em           timestamptz not null default now()
);

create index if not exists freq_presencas_integrante_idx on public.freq_presencas (integrante_codigo);
create index if not exists freq_presencas_chamada_idx on public.freq_presencas (chamada_id);
create index if not exists freq_chamadas_reuniao_idx on public.freq_chamadas (reuniao_id);
create index if not exists freq_historico_chamada_idx on public.freq_historico (chamada_id);

-- ---------- 2. SEGURANÇA (RLS) -----------------------------------------------
-- RLS ligado e SEM políticas para anon/authenticated = o navegador não lê nem
-- grava nada direto. Todo acesso passa pelas funções do servidor (Vercel),
-- que usam a chave de serviço e conferem quem pode fazer o quê.

alter table public.freq_autorizados enable row level security;
alter table public.freq_reunioes    enable row level security;
alter table public.freq_chamadas    enable row level security;
alter table public.freq_presencas   enable row level security;
alter table public.freq_historico   enable row level security;

revoke all on public.freq_autorizados, public.freq_reunioes, public.freq_chamadas,
              public.freq_presencas, public.freq_historico from anon, authenticated;

-- ---------- 3. PROTEÇÕES DE INTEGRIDADE (triggers) ---------------------------

-- Nada é apagado: reuniões, chamadas, presenças e histórico não aceitam DELETE
create or replace function public.freq_bloqueia_delete() returns trigger
language plpgsql as $$
begin
    raise exception 'Registros de frequência não podem ser apagados.';
end $$;

create or replace trigger freq_reunioes_no_delete before delete on public.freq_reunioes
    for each row execute function public.freq_bloqueia_delete();
create or replace trigger freq_chamadas_no_delete before delete on public.freq_chamadas
    for each row execute function public.freq_bloqueia_delete();
create or replace trigger freq_presencas_no_delete before delete on public.freq_presencas
    for each row execute function public.freq_bloqueia_delete();

-- Histórico é somente inclusão
create or replace function public.freq_historico_imutavel() returns trigger
language plpgsql as $$
begin
    raise exception 'O histórico de alterações não pode ser editado nem apagado.';
end $$;

create or replace trigger freq_historico_no_update before update or delete on public.freq_historico
    for each row execute function public.freq_historico_imutavel();

-- Chamada finalizada não volta a rascunho nem muda de responsável/reunião/grupo
create or replace function public.freq_chamada_protege() returns trigger
language plpgsql as $$
begin
    if old.status = 'FINALIZADA' and new.status <> 'FINALIZADA' then
        raise exception 'Chamada finalizada não pode voltar a rascunho.';
    end if;
    if new.reuniao_id <> old.reuniao_id or new.grupo <> old.grupo then
        raise exception 'Reunião e grupo da chamada não podem ser alterados.';
    end if;
    return new;
end $$;

create or replace trigger freq_chamada_protege_t before update on public.freq_chamadas
    for each row execute function public.freq_chamada_protege();

-- Presenças de chamada finalizada só mudam via freq_corrigir (que registra histórico)
create or replace function public.freq_presenca_protege() returns trigger
language plpgsql as $$
declare v_status text;
begin
    select status into v_status from public.freq_chamadas where id = new.chamada_id;
    if v_status = 'FINALIZADA' and coalesce(current_setting('sisb.correcao', true), '') <> 'on' then
        raise exception 'Chamada finalizada: use a correção, que fica registrada no histórico.';
    end if;
    return new;
end $$;

create or replace trigger freq_presenca_protege_t before insert or update on public.freq_presencas
    for each row execute function public.freq_presenca_protege();

-- ---------- 4. FUNÇÕES (cada uma roda numa transação única) ------------------

-- Cria (uma única vez) a reunião a partir do evento do calendário
create or replace function public.freq_garantir_reuniao(
    p_evento_id text, p_titulo text, p_data date, p_hora time, p_local text, p_gestao text
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
    insert into public.freq_reunioes (evento_id, titulo, data, hora, local, gestao, inicio_em)
    values (p_evento_id, p_titulo, p_data, p_hora, p_local, p_gestao,
            case when p_hora is null then null
                 else ((p_data + p_hora)::timestamp at time zone 'America/Bahia') end)
    on conflict (evento_id) do nothing;
    select id into v_id from public.freq_reunioes where evento_id = p_evento_id;
    return v_id;
end $$;

-- Abre a chamada de um grupo (ou devolve a que já existe: nunca duplica)
create or replace function public.freq_abrir_chamada(
    p_reuniao_id uuid, p_grupo text, p_codigo text, p_nome text
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
    insert into public.freq_chamadas (reuniao_id, grupo, responsavel_codigo, responsavel_nome)
    values (p_reuniao_id, p_grupo, p_codigo, p_nome)
    on conflict (reuniao_id, grupo) do nothing
    returning id into v_id;

    if v_id is not null then
        insert into public.freq_historico (chamada_id, acao, feito_por_codigo, feito_por_nome)
        values (v_id, 'ABRIU', p_codigo, p_nome);
    else
        select id into v_id from public.freq_chamadas where reuniao_id = p_reuniao_id and grupo = p_grupo;
    end if;
    return v_id;
end $$;

-- Salva o rascunho. p_itens = [{codigo, nome, situacao, justificativa}, ...]
create or replace function public.freq_salvar_rascunho(
    p_chamada_id uuid, p_itens jsonb, p_codigo text, p_nome text
) returns void language plpgsql security definer set search_path = public as $$
declare v_status text; it jsonb;
begin
    select status into v_status from public.freq_chamadas where id = p_chamada_id for update;
    if v_status is null then raise exception 'Chamada não encontrada.'; end if;
    if v_status <> 'RASCUNHO' then raise exception 'Chamada já finalizada.'; end if;

    for it in select * from jsonb_array_elements(p_itens) loop
        insert into public.freq_presencas (chamada_id, integrante_codigo, integrante_nome, situacao, justificativa, atualizado_por)
        values (p_chamada_id, it->>'codigo', it->>'nome', it->>'situacao',
                nullif(trim(coalesce(it->>'justificativa', '')), ''), p_codigo)
        on conflict (chamada_id, integrante_codigo) do update
            set situacao = excluded.situacao,
                justificativa = excluded.justificativa,
                integrante_nome = excluded.integrante_nome,
                atualizado_em = now(),
                atualizado_por = excluded.atualizado_por;
    end loop;

    update public.freq_chamadas set atualizado_em = now() where id = p_chamada_id;
    insert into public.freq_historico (chamada_id, acao, valor_novo, feito_por_codigo, feito_por_nome)
    values (p_chamada_id, 'SALVOU_RASCUNHO', p_itens, p_codigo, p_nome);
end $$;

-- Finaliza: só se todas as integrantes esperadas foram marcadas; não repete
create or replace function public.freq_finalizar(
    p_chamada_id uuid, p_total_esperado int, p_codigo text, p_nome text
) returns void language plpgsql security definer set search_path = public as $$
declare v_status text; v_marcadas int;
begin
    select status into v_status from public.freq_chamadas where id = p_chamada_id for update;
    if v_status is null then raise exception 'Chamada não encontrada.'; end if;
    if v_status = 'FINALIZADA' then raise exception 'Esta chamada já foi finalizada.'; end if;

    select count(*) into v_marcadas from public.freq_presencas where chamada_id = p_chamada_id;
    if v_marcadas < p_total_esperado then
        raise exception 'Faltam % integrante(s) sem marcação.', p_total_esperado - v_marcadas;
    end if;

    update public.freq_chamadas
       set status = 'FINALIZADA', finalizada_em = now(), finalizada_por = p_codigo, atualizado_em = now()
     where id = p_chamada_id;
    insert into public.freq_historico (chamada_id, acao, feito_por_codigo, feito_por_nome)
    values (p_chamada_id, 'FINALIZOU', p_codigo, p_nome);
end $$;

-- Correção posterior (motivo obrigatório; registra antes e depois)
create or replace function public.freq_corrigir(
    p_chamada_id uuid, p_integrante_codigo text, p_integrante_nome text,
    p_situacao text, p_justificativa text, p_motivo text, p_codigo text, p_nome text
) returns void language plpgsql security definer set search_path = public as $$
declare v_status text; v_antes jsonb;
begin
    if nullif(trim(coalesce(p_motivo, '')), '') is null then
        raise exception 'Informe o motivo da correção.';
    end if;
    select status into v_status from public.freq_chamadas where id = p_chamada_id for update;
    if v_status is distinct from 'FINALIZADA' then
        raise exception 'Só é possível corrigir chamadas finalizadas.';
    end if;

    select to_jsonb(p) - 'id' - 'chamada_id' into v_antes
      from public.freq_presencas p
     where chamada_id = p_chamada_id and integrante_codigo = p_integrante_codigo;

    perform set_config('sisb.correcao', 'on', true);     -- vale só nesta transação
    insert into public.freq_presencas (chamada_id, integrante_codigo, integrante_nome, situacao, justificativa, atualizado_por)
    values (p_chamada_id, p_integrante_codigo, p_integrante_nome, p_situacao,
            nullif(trim(coalesce(p_justificativa, '')), ''), p_codigo)
    on conflict (chamada_id, integrante_codigo) do update
        set situacao = excluded.situacao, justificativa = excluded.justificativa,
            atualizado_em = now(), atualizado_por = excluded.atualizado_por;

    insert into public.freq_historico (chamada_id, integrante_codigo, acao, valor_anterior, valor_novo, motivo, feito_por_codigo, feito_por_nome)
    values (p_chamada_id, p_integrante_codigo, 'CORRIGIU', v_antes,
            jsonb_build_object('situacao', p_situacao, 'justificativa', p_justificativa),
            trim(p_motivo), p_codigo, p_nome);
end $$;

-- Só o servidor (chave de serviço) executa as funções
revoke all on function public.freq_garantir_reuniao(text, text, date, time, text, text) from public, anon, authenticated;
revoke all on function public.freq_abrir_chamada(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.freq_salvar_rascunho(uuid, jsonb, text, text) from public, anon, authenticated;
revoke all on function public.freq_finalizar(uuid, int, text, text) from public, anon, authenticated;
revoke all on function public.freq_corrigir(uuid, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.freq_garantir_reuniao(text, text, date, time, text, text) to service_role;
grant execute on function public.freq_abrir_chamada(uuid, text, text, text) to service_role;
grant execute on function public.freq_salvar_rascunho(uuid, jsonb, text, text) to service_role;
grant execute on function public.freq_finalizar(uuid, int, text, text) to service_role;
grant execute on function public.freq_corrigir(uuid, text, text, text, text, text, text, text) to service_role;

-- ---------- 5. FREQUÊNCIA INDIVIDUAL (alimenta "Minha trajetória") -----------
-- Conta SOMENTE chamadas finalizadas. Por integrante, grupo e gestão.
create or replace view public.freq_frequencia_individual
with (security_invoker = true) as
select
    p.integrante_codigo,
    c.grupo,
    r.gestao,
    count(*)                                              as total_reunioes,
    count(*) filter (where p.situacao = 'PRESENTE')       as presencas,
    count(*) filter (where p.situacao = 'AUSENTE')        as ausencias,
    count(*) filter (where p.situacao = 'JUSTIFICADA')    as justificadas,
    round(100.0 * count(*) filter (where p.situacao = 'PRESENTE') / nullif(count(*), 0), 1) as percentual_presenca,
    round(100.0 * count(*) filter (where p.situacao in ('PRESENTE', 'JUSTIFICADA')) / nullif(count(*), 0), 1) as percentual_com_justificadas
from public.freq_presencas p
join public.freq_chamadas c on c.id = p.chamada_id and c.status = 'FINALIZADA'
join public.freq_reunioes r on r.id = c.reuniao_id
group by p.integrante_codigo, c.grupo, r.gestao;

revoke all on public.freq_frequencia_individual from anon, authenticated;

-- ---------- 6. QUEM PODE FAZER A CHAMADA (valores iniciais) ------------------
-- Admin (B02001): chama e corrige. Secretária (B02008): só chama.
insert into public.freq_autorizados (codigo, nome, pode_chamar, pode_corrigir) values
    ('B02001', 'Ana Maria Novais',  true, true),
    ('B02008', 'Ana Paula Santana', true, false)
on conflict (codigo) do nothing;
