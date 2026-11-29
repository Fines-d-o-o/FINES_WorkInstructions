-- =====================================================================
-- FINES - Work Instructions | 006: proces AI trening -> potrditev družine -> generiranje
--  * poskusi polizdelkov (wi_ai_poskusi.del: 'celota' ali koda polizdelka)
--  * družine, ki jih vodja razvoja potrdi za generiranje (wi_ai_druzine) - prost seznam
--  * zahteva je vezana na družino in izbrane videe; zaklep preveri baza (trigger)
-- Zaženi PO 005_ai_slika_modela.sql. Idempotentno.
-- =====================================================================

-- AI-ji modela in definicija polizdelkov (za prikaz na produkciji)
alter table wi_ai_modeli add column if not exists podatki jsonb;

alter table wi_ai_poskusi add column if not exists del text not null default 'celota';
alter table wi_ai_poskusi drop constraint if exists wi_ai_poskusi_uq;
alter table wi_ai_poskusi drop constraint if exists wi_ai_poskusi_del_uq;
alter table wi_ai_poskusi add constraint wi_ai_poskusi_del_uq unique (model_id, del, ai, poskus);

-- ---------------------------------------------------------------------
-- DRUŽINE, potrjene za generiranje (posnetek treninga ob potrditvi)
-- ---------------------------------------------------------------------
create table if not exists wi_ai_druzine (
  id             bigint generated always as identity primary key,
  naziv          text not null,
  opis           text,
  objavljena     boolean not null default false,   -- false = generiranje zaklenjeno
  model_id       bigint references wi_ai_modeli(id),
  model_koda     text,
  videi          jsonb not null default '[]',      -- [{koda, naziv, opis, elementi, ai, poskus, video, predogled, ocena}]
  znanje         text,                             -- ZNANJE.md ob potrditvi
  povzetek       jsonb,                            -- {poskusov, ocenjenih, ai: []}
  slika          text,                             -- pot v bucketu wi_trening
  objavil        text,
  objavljeno_at  timestamptz,
  visible        boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index if not exists wi_ai_druzine_naziv_uq on wi_ai_druzine (lower(naziv));

drop trigger if exists wi_ai_druzine_updated_at on wi_ai_druzine;
create trigger wi_ai_druzine_updated_at before update on wi_ai_druzine
  for each row execute function wi_set_updated_at();

alter table wi_ai_druzine enable row level security;
drop policy if exists wi_ai_druzine_select on wi_ai_druzine;
drop policy if exists wi_ai_druzine_insert on wi_ai_druzine;
drop policy if exists wi_ai_druzine_update on wi_ai_druzine;
create policy wi_ai_druzine_select on wi_ai_druzine for select to authenticated using (true);
create policy wi_ai_druzine_insert on wi_ai_druzine for insert to authenticated with check (wi_je_admin());
create policy wi_ai_druzine_update on wi_ai_druzine for update to authenticated
  using (wi_je_admin()) with check (wi_je_admin());

-- ---------------------------------------------------------------------
-- ZAHTEVE: družina in izbrani videi
-- ---------------------------------------------------------------------
alter table wi_ai_zahteve add column if not exists druzina_id bigint references wi_ai_druzine(id);
alter table wi_ai_zahteve add column if not exists videi text[] not null default '{}';   -- 'celota' in / ali kode polizdelkov
alter table wi_ai_zahteve add column if not exists videi_podatki jsonb;                  -- posnetek definicije ob oddaji (vpiše trigger)

create or replace function wi_ai_zahteva_preveri() returns trigger
language plpgsql set search_path to 'public' as $$
declare
  d record;
begin
  select * into d from wi_ai_druzine where id = new.druzina_id and visible and objavljena;
  if not found then
    raise exception 'Družina ni potrjena za generiranje.';
  end if;
  if coalesce(cardinality(new.videi), 0) = 0 then
    raise exception 'Izberi vsaj en video.';
  end if;
  if exists (
    select 1 from unnest(new.videi) v
    where not exists (select 1 from jsonb_array_elements(d.videi) e where e ->> 'koda' = v)
  ) then
    raise exception 'Izbran video ni potrjen za to družino.';
  end if;
  select jsonb_agg(e order by n) into new.videi_podatki
  from jsonb_array_elements(d.videi) with ordinality as x(e, n)
  where e ->> 'koda' = any (new.videi);
  return new;
end;
$$;

drop trigger if exists wi_ai_zahteve_preveri on wi_ai_zahteve;
create trigger wi_ai_zahteve_preveri before insert on wi_ai_zahteve
  for each row execute function wi_ai_zahteva_preveri();
