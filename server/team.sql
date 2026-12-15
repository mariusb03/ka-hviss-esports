create table if not exists public.nupix_room (
 id uuid primary key default gen_random_uuid(),
 owner text not null,
 kind text not null check(kind in ('save','post','plan','pick','vote')),
 ref text not null,
 body text not null check(length(body)<=12000),
 created timestamptz not null default now(),
 unique(owner,kind,ref)
);
alter table public.nupix_room enable row level security;
revoke all on public.nupix_room from public, anon, authenticated;
grant select,insert,delete on public.nupix_room to service_role;
