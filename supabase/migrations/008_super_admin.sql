-- =====================================================================
-- FINES - Work Instructions | 008: Super Admin (FinOS) vidi vse strani
--  * Super Admin z vklopljeno aplikacijo v FinOS ima vse strani, ne glede na Dostop uporabnikov
--    (izračuna se sproti - velja tudi za vsakega prihodnjega Super Admina)
--  * stikalo aplikacije v FinOS še vedno odloča: brez njega tudi Super Admin nima dostopa
-- Zaženi PO 007_dostop_uporabnikov.sql. Idempotentno.
-- =====================================================================
begin;

create or replace function wi_ima_stran(p_href text) returns boolean
language sql stable security definer set search_path = public as $$
  select fos_ima_dostop('wi_uporabniki')
     and (
       fos_je_super_admin()
       or coalesce((select u.vse or p_href = any(u.strani) from wi_uporabniki u where u.user_id = auth.uid() and u.visible), false)
     );
$$;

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
  -- samo v odgovoru, zapis v tabeli ostane nespremenjen
  if not fos_ima_dostop('wi_uporabniki') then
    r.vse := false;
    r.strani := '{}';
  elsif fos_je_super_admin() then
    r.vse := true;
  elsif not r.visible then
    r.vse := false;
    r.strani := '{}';
  end if;
  return r;
end;
$$;

-- Super Admini z vklopljeno aplikacijo (v tabeli dostopov so zaklenjeni)
create or replace function wi_super_admini() returns setof uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if not wi_ima_stran('/podatki/nastavitve') then
    raise exception 'Ni dostopa do nastavitev.';
  end if;
  return query
    select z.id_uporabnika
    from fos_zaposleni z
    join ln_fos_zaposleni_funkcije lf on lf.id_zaposlenega = z.id and lf.visible
    join fos_funkcije f on f.id = lf.id_funkcije and f.visible and f.koda = 'super_admin'
    join ln_fos_zaposleni_aplikacije la on la.id_zaposlenega = z.id and la.visible
    join fos_aplikacije a on a.id = la.id_aplikacije and a.visible and a.koda = 'wi'
    where z.visible and z.id_uporabnika is not null;
end;
$$;

revoke all on function wi_super_admini() from public, anon;
grant execute on function wi_super_admini() to authenticated;

commit;
