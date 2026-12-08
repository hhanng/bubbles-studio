-- Bubbles Studio backend: one table, reachable only through two functions.
-- The pairing code is the secret; the table itself is closed to the public key.
create table if not exists public.bubbles_pets (
  code        text primary key check (char_length(code) between 12 and 40),
  name        text not null default 'BUBBLES' check (char_length(name) between 1 and 10),
  sprite      text not null check (char_length(sprite) = 384 and sprite ~ '^[0-9a-f]+$'),
  rev         bigint not null default 1,
  updated_at  timestamptz not null default now()
);
alter table public.bubbles_pets enable row level security;   -- no policies on purpose
revoke all on public.bubbles_pets from anon, authenticated;

create or replace function public.bubbles_get_pet(p_code text, p_have bigint default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.bubbles_pets;
begin
  select * into r from public.bubbles_pets where code = p_code;
  if not found then return jsonb_build_object('rev', 0); end if;
  if r.rev = p_have then return jsonb_build_object('rev', r.rev); end if;
  return jsonb_build_object('rev', r.rev, 'name', r.name, 'sprite', r.sprite);
end $$;

create or replace function public.bubbles_set_pet(p_code text, p_name text, p_sprite text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if p_code is null or char_length(p_code) < 12 or char_length(p_code) > 40 then
    raise exception 'bad code';
  end if;
  insert into public.bubbles_pets as t (code, name, sprite)
  values (p_code, upper(left(coalesce(nullif(trim(p_name), ''), 'BUBBLES'), 10)), p_sprite)
  on conflict (code) do update
    set name = excluded.name, sprite = excluded.sprite, rev = t.rev + 1, updated_at = now()
  returning rev into v;
  return v;
end $$;

revoke all on function public.bubbles_get_pet(text, bigint) from public;
revoke all on function public.bubbles_set_pet(text, text, text) from public;
grant execute on function public.bubbles_get_pet(text, bigint) to anon, authenticated;
grant execute on function public.bubbles_set_pet(text, text, text) to anon, authenticated;
