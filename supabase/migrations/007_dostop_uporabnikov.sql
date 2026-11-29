-- =====================================================================
-- FINES - Work Instructions | 007: dostop uporabnikov po straneh in zahteve izven družine
--  * wi_uporabniki: katere strani vidi uporabnik (Podatki -> Dostop uporabnikov), enako kot Production (033)
--  * vse politike za pisanje preverjajo stran (wi_ima_stran) namesto wi_je_admin()
--  * zahteva brez družine: družino dodeli vodja kasneje
--  * aplikacija je vpisana v FinOS (dostop zaposlenim dodeliš v FinOS)
-- Ob zagonu: dosedanji admini dobijo vse strani, ostali uporabniki samo Navodila.
-- wi_admini in wi_je_admin() ostaneta, ker ju uporablja še objavljena stara verzija aplikacije.
-- Zaženi PO 006_ai_proces.sql. Idempotentno.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- FinOS: aplikacija (vedra wi_... se ujemajo s predpono)
-- ---------------------------------------------------------------------
insert into fos_aplikacije (koda, ime, opis, predpone, kosare, vrstni_red)
values ('wi', 'Delovna navodila', 'Navodila za delo in AI video navodila', '{wi_}', '{}', 4)
on conflict (koda) do nothing;

-- ---------------------------------------------------------------------
-- UPORABNIKI
-- ---------------------------------------------------------------------
create table if not exists wi_uporabniki (
  id             bigint generated always as identity primary key,
  user_id        uuid not null unique references auth.users(id),
  email          text not null,
  vse            boolean not null default false,
  strani         text[] not null default '{}',      -- poti iz menija, npr. '/admin/ai-video'
  zadnji_obisk   timestamptz,
  visible        boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

drop trigger if exists wi_uporabniki_updated_at on wi_uporabniki;
create trigger wi_uporabniki_updated_at before update on wi_uporabniki
  for each row execute function wi_set_updated_at();

insert into wi_uporabniki (user_id, email, vse, strani)
select u.id, u.email, a.je, case when a.je then '{}'::text[] else array['/proizvodnja/navodila'] end
from auth.users u
cross join lateral (select exists (select 1 from wi_admini w where w.visible and lower(w.email) = lower(u.email)) as je) a
where u.email is not null
on conflict (user_id) do nothing;

-- Ali ima prijavljeni dostop do strani (in do aplikacije v FinOS)
create or replace function wi_ima_stran(p_href text) returns boolean
language sql stable security definer set search_path = public as $$
  select fos_ima_dostop('wi_uporabniki')
     and coalesce((select u.vse or p_href = any(u.strani) from wi_uporabniki u where u.user_id = auth.uid() and u.visible), false);
$$;

-- Dostop prijavljenega (ob obisku); nov uporabnik se doda brez dostopa
create or replace function wi_moj_dostop() returns wi_uporabniki
language plpgsql security definer set search_path = public as $$
declare
  r wi_uporabniki;
begin
  if auth.uid() is null then
    raise exception 'Ni prijave.';
  end if;
  insert into wi_uporabniki (user_id, email, zadnji_obisk)
  values (auth.uid(), coalesce(auth.jwt() ->> 'email', ''), now())
  on conflict (user_id) do update set zadnji_obisk = now(), email = excluded.email
  returning * into r;
  if not r.visible or not fos_ima_dostop('wi_uporabniki') then
    r.vse := false;
    r.strani := '{}';
  end if;
  return r;
end;
$$;

-- Vsi uporabniki sistema (tudi taki, ki aplikacije še niso odprli); finos = FinOS jim dovoli to aplikacijo
create or replace function wi_uporabniki_seznam()
returns table (user_id uuid, email text, vse boolean, strani text[], zadnji_obisk timestamptz, finos boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not wi_ima_stran('/podatki/nastavitve') then
    raise exception 'Ni dostopa do nastavitev.';
  end if;
  insert into wi_uporabniki (user_id, email)
  select a.id, a.email from auth.users a where a.email is not null
  on conflict (user_id) do nothing;
  return query
    select u.user_id, u.email, u.vse, u.strani, u.zadnji_obisk,
           not exists (select 1 from fos_zaposleni z where z.id_uporabnika = u.user_id)
           or exists (
             select 1 from fos_zaposleni z
             join ln_fos_zaposleni_aplikacije l on l.id_zaposlenega = z.id and l.visible
             join fos_aplikacije a on a.id = l.id_aplikacije and a.visible and a.koda = 'wi'
             where z.id_uporabnika = u.user_id and z.visible
           )
    from wi_uporabniki u where u.visible order by u.email;
end;
$$;

-- Nastavi dostop (samo kdor ima to stran; sebi je ne more odvzeti)
create or replace function wi_nastavi_dostop(p_user uuid, p_vse boolean, p_strani text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not wi_ima_stran('/podatki/nastavitve') then
    raise exception 'Ni dostopa do nastavitev.';
  end if;
  if p_user = auth.uid() and not (coalesce(p_vse, false) or '/podatki/nastavitve' = any(coalesce(p_strani, '{}'))) then
    raise exception 'Sebi ne moreš odvzeti dostopa do nastavitev.';
  end if;
  update wi_uporabniki set vse = coalesce(p_vse, false), strani = coalesce(p_strani, '{}') where user_id = p_user;
  if not found then
    raise exception 'Uporabnik ne obstaja.';
  end if;
end;
$$;

revoke all on function wi_ima_stran(text), wi_moj_dostop(), wi_uporabniki_seznam(), wi_nastavi_dostop(uuid, boolean, text[]) from public, anon;
grant execute on function wi_ima_stran(text), wi_moj_dostop(), wi_uporabniki_seznam(), wi_nastavi_dostop(uuid, boolean, text[]) to authenticated;

-- Branje in pisanje samo prek funkcij
alter table wi_uporabniki enable row level security;
drop policy if exists wi_uporabniki_select on wi_uporabniki;
create policy wi_uporabniki_select on wi_uporabniki for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists fos_dostop on wi_uporabniki;
create policy fos_dostop on wi_uporabniki as restrictive for all to authenticated
  using ((select fos_ima_dostop('wi_uporabniki'))) with check ((select fos_ima_dostop('wi_uporabniki')));
revoke all on wi_uporabniki from anon;
revoke insert, update, delete, truncate on wi_uporabniki from authenticated;
grant select on wi_uporabniki to authenticated;

-- ---------------------------------------------------------------------
-- POLITIKE PO STRANEH (pisanje). Branje navodil ostane za vse prijavljene.
-- ---------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('wi_sekcije',                '/admin/nastavitve'),
      ('wi_podsekcije',             '/admin/nastavitve'),
      ('wi_uvozi',                  '/admin/nastavitve'),
      ('wi_programi',               '/admin/programi'),
      ('ln_wi_programi_podsekcije', '/admin/programi'),
      ('ln_wi_programi_druzine',    '/admin/programi'),
      ('wi_koraki',                 '/admin/programi'),
      ('wi_slike',                  '/admin/programi'),
      ('wi_priprava',               '/admin/programi'),
      ('ln_wi_programi_identi',     '/admin/povezave'),
      ('wi_ai_modeli',              '/admin/trening'),
      ('wi_ai_poskusi',             '/admin/trening'),
      ('wi_ai_besedila',            '/admin/trening'),
      ('wi_ai_nastavitve',          '/admin/trening'),
      ('wi_ai_poraba',              '/admin/trening'),
      ('wi_ai_druzine',             '/admin/trening')
    ) as x(t, stran)
  loop
    execute format('drop policy if exists %I on %I', r.t || '_insert', r.t);
    execute format('drop policy if exists %I on %I', r.t || '_update', r.t);
    execute format('create policy %I on %I for insert to authenticated with check ((select wi_ima_stran(%L)))', r.t || '_insert', r.t, r.stran);
    execute format('create policy %I on %I for update to authenticated using ((select wi_ima_stran(%L))) with check ((select wi_ima_stran(%L)))',
      r.t || '_update', r.t, r.stran, r.stran);
  end loop;

  -- AI podatke bereta samo vodja (AI trening) in razvojnik (AI generiranje videov)
  for r in
    select unnest(array['wi_ai_modeli', 'wi_ai_poskusi', 'wi_ai_besedila', 'wi_ai_nastavitve', 'wi_ai_poraba', 'wi_ai_druzine', 'wi_ai_zahteve', 'wi_ai_zahteve_datoteke']) as t
  loop
    execute format('drop policy if exists %I on %I', r.t || '_select', r.t);
    execute format('create policy %I on %I for select to authenticated using ((select wi_ima_stran(''/admin/trening'')) or (select wi_ima_stran(''/admin/ai-video'')))',
      r.t || '_select', r.t);
  end loop;
end;
$$;

drop policy if exists wi_slike_delete on wi_slike;
create policy wi_slike_delete on wi_slike for delete to authenticated using ((select wi_ima_stran('/admin/programi')));

-- Zahteve: odda razvojnik (samo kot sebe), obdeluje vodja
drop policy if exists wi_ai_zahteve_insert on wi_ai_zahteve;
create policy wi_ai_zahteve_insert on wi_ai_zahteve for insert to authenticated
  with check (
    (select wi_ima_stran('/admin/ai-video'))
    and status = 'oddano' and nacin = 'lokalno' and model_koda is null and opomba is null
    and lower(oddal) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
drop policy if exists wi_ai_zahteve_update on wi_ai_zahteve;
create policy wi_ai_zahteve_update on wi_ai_zahteve for update to authenticated
  using ((select wi_ima_stran('/admin/trening'))) with check ((select wi_ima_stran('/admin/trening')));

drop policy if exists wi_ai_zahteve_datoteke_insert on wi_ai_zahteve_datoteke;
create policy wi_ai_zahteve_datoteke_insert on wi_ai_zahteve_datoteke for insert to authenticated
  with check (
    (select wi_ima_stran('/admin/ai-video'))
    and exists (
      select 1 from wi_ai_zahteve z
      where z.id = zahteva_id and lower(z.oddal) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );
drop policy if exists wi_ai_zahteve_datoteke_update on wi_ai_zahteve_datoteke;
create policy wi_ai_zahteve_datoteke_update on wi_ai_zahteve_datoteke for update to authenticated
  using ((select wi_ima_stran('/admin/trening'))) with check ((select wi_ima_stran('/admin/trening')));

-- Storage
drop policy if exists "wi_slike_insert" on storage.objects;
drop policy if exists "wi_slike_update" on storage.objects;
drop policy if exists "wi_slike_delete" on storage.objects;
create policy "wi_slike_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'wi_slike' and (select wi_ima_stran('/admin/programi')));
create policy "wi_slike_update" on storage.objects
  for update to authenticated using (bucket_id = 'wi_slike' and (select wi_ima_stran('/admin/programi')));
create policy "wi_slike_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'wi_slike' and (select wi_ima_stran('/admin/programi')));

drop policy if exists "wi_trening_select" on storage.objects;
drop policy if exists "wi_trening_insert" on storage.objects;
drop policy if exists "wi_trening_update" on storage.objects;
drop policy if exists "wi_trening_delete" on storage.objects;
create policy "wi_trening_select" on storage.objects
  for select to authenticated using (bucket_id = 'wi_trening' and ((select wi_ima_stran('/admin/trening')) or (select wi_ima_stran('/admin/ai-video'))));
create policy "wi_trening_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'wi_trening' and (select wi_ima_stran('/admin/trening')));
create policy "wi_trening_update" on storage.objects
  for update to authenticated using (bucket_id = 'wi_trening' and (select wi_ima_stran('/admin/trening')));
create policy "wi_trening_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'wi_trening' and (select wi_ima_stran('/admin/trening')));

drop policy if exists "wi_ai_vhod_select" on storage.objects;
drop policy if exists "wi_ai_vhod_insert" on storage.objects;
drop policy if exists "wi_ai_vhod_update" on storage.objects;
drop policy if exists "wi_ai_vhod_delete" on storage.objects;
create policy "wi_ai_vhod_select" on storage.objects
  for select to authenticated using (bucket_id = 'wi_ai_vhod' and ((select wi_ima_stran('/admin/trening')) or owner = (select auth.uid())));
create policy "wi_ai_vhod_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'wi_ai_vhod' and (select wi_ima_stran('/admin/ai-video')));
-- nalaganje z upsert (ponovitev po prekinitvi) potrebuje tudi update, samo svojih datotek
create policy "wi_ai_vhod_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'wi_ai_vhod' and owner = (select auth.uid()) and (select wi_ima_stran('/admin/ai-video')))
  with check (bucket_id = 'wi_ai_vhod' and owner = (select auth.uid()));
create policy "wi_ai_vhod_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'wi_ai_vhod' and (select wi_ima_stran('/admin/trening')));

-- ---------------------------------------------------------------------
-- ZAHTEVA IZVEN DRUŽINE
--  oddaja: druzina_id null, brez videov; razvojnik lahko napiše predlog družine
--  vodja jo kasneje dodeli družini (tudi še zaklenjeni) in po potrebi izbere videe
-- ---------------------------------------------------------------------
alter table wi_ai_zahteve add column if not exists predlog_druzine text;

create or replace function wi_ai_zahteva_preveri() returns trigger
language plpgsql set search_path to 'public' as $$
declare
  d record;
begin
  -- oddal je dejanski oddajnik in se kasneje ne spreminja
  if tg_op = 'UPDATE' then
    new.oddal := old.oddal;
    if new.druzina_id is not distinct from old.druzina_id and new.videi is not distinct from old.videi then
      new.videi_podatki := old.videi_podatki;
      return new;
    end if;
  end if;
  new.videi := coalesce(new.videi, '{}');

  if new.druzina_id is null then
    if cardinality(new.videi) > 0 then
      raise exception 'Zahteva brez družine nima izbranih videov.';
    end if;
    new.videi_podatki := null;
    return new;
  end if;

  select * into d from wi_ai_druzine where id = new.druzina_id and visible;
  if not found or (tg_op = 'INSERT' and not d.objavljena) then
    raise exception 'Družina ni potrjena za generiranje.';
  end if;
  if tg_op = 'INSERT' and cardinality(new.videi) = 0 then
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
create trigger wi_ai_zahteve_preveri before insert or update on wi_ai_zahteve
  for each row execute function wi_ai_zahteva_preveri();

commit;
