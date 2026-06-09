-- Product Wizard — initial schema
-- Tables: ideas, products, jobs, port_allocations, settings
-- Plus atomic RPCs for serial job claiming and port-block allocation.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- ideas
-- ---------------------------------------------------------------------------
create table ideas (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  name         text not null,
  slug         text not null unique,
  problem      text not null,
  mvp_features jsonb not null default '[]'::jsonb,
  monetization text not null default '',
  sources      jsonb not null default '[]'::jsonb,
  status       text not null default 'new'
                 check (status in ('new','approved','rejected','archived')),
  gen_job_id   uuid
);
create index ideas_status_idx on ideas (status, created_at desc);

-- ---------------------------------------------------------------------------
-- products
-- ---------------------------------------------------------------------------
create table products (
  id                  uuid primary key default gen_random_uuid(),
  idea_id             uuid not null references ideas(id) on delete cascade,
  name                text not null,
  slug                text not null unique,
  status              text not null default 'pending'
                        check (status in ('pending','building','running','failed','stopped')),
  repo_path           text,
  app_port            integer,
  supabase_port_base  integer,
  subdomain           text,
  build_job_id        uuid,
  error               text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index products_status_idx on products (status, created_at desc);
create trigger products_updated_at before update on products
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- jobs (idea generation + product builds)
-- ---------------------------------------------------------------------------
create table jobs (
  id           uuid primary key default gen_random_uuid(),
  type         text not null check (type in ('idea_gen','product_build')),
  product_id   uuid references products(id) on delete cascade,
  status       text not null default 'queued'
                 check (status in ('queued','running','succeeded','failed')),
  log          text not null default '',
  exit_code    integer,
  started_at   timestamptz,
  finished_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index jobs_queue_idx on jobs (status, created_at);

-- ---------------------------------------------------------------------------
-- port_allocations
-- ---------------------------------------------------------------------------
create table port_allocations (
  port        integer primary key,
  kind        text not null,
  product_id  uuid references products(id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- settings (singleton, id = 1)
-- ---------------------------------------------------------------------------
create table settings (
  id                      integer primary key default 1 check (id = 1),
  idea_gen_cron           text not null default '0 8 * * *',
  ideas_per_run           integer not null default 5,
  stripe_test_secret      text,
  stripe_test_publishable text,
  build_concurrency       integer not null default 1,
  max_products            integer not null default 20
);
insert into settings (id) values (1) on conflict do nothing;

-- ---------------------------------------------------------------------------
-- RPC: claim the oldest queued job of the given types (serial worker).
-- Uses SKIP LOCKED so concurrent workers never grab the same row.
-- ---------------------------------------------------------------------------
create or replace function claim_next_job(p_types text[])
returns jobs language plpgsql as $$
declare
  j jobs;
begin
  select * into j from jobs
   where status = 'queued' and type = any(p_types)
   order by created_at
   for update skip locked
   limit 1;

  if not found then
    return null;
  end if;

  update jobs
     set status = 'running', started_at = now()
   where id = j.id
   returning * into j;

  return j;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: atomically allocate an app port + a Supabase port block for a product.
-- p_offsets is a jsonb object mapping kind -> offset, e.g. {"api":1,"db":2,...}.
-- Returns jsonb { "app_port": int, "supabase_base": int }.
-- ---------------------------------------------------------------------------
create or replace function allocate_ports(
  p_product_id uuid,
  p_app_base   integer,
  p_sb_start   integer,
  p_sb_size    integer,
  p_offsets    jsonb
) returns jsonb language plpgsql as $$
declare
  v_app_port integer;
  v_base     integer;
  v_k        integer := 0;
  v_taken    boolean;
  o          record;
begin
  -- Serialize allocations across concurrent callers.
  perform pg_advisory_xact_lock(74010);

  -- Smallest free app port >= p_app_base.
  select min(p) into v_app_port
    from generate_series(p_app_base, p_app_base + 10000) as p
   where not exists (
     select 1 from port_allocations where port = p and kind = 'app'
   );

  -- Smallest free Supabase block.
  loop
    v_base := p_sb_start + v_k * p_sb_size;
    select exists (
      select 1
        from jsonb_each_text(p_offsets) as off
        join port_allocations a
          on a.port = v_base + off.value::int
    ) into v_taken;
    exit when not v_taken;
    v_k := v_k + 1;
    if v_k > 1000 then
      raise exception 'no free Supabase port block available';
    end if;
  end loop;

  insert into port_allocations (port, kind, product_id)
  values (v_app_port, 'app', p_product_id);

  for o in select key, value::int as val from jsonb_each_text(p_offsets) loop
    insert into port_allocations (port, kind, product_id)
    values (v_base + o.val, o.key, p_product_id);
  end loop;

  return jsonb_build_object('app_port', v_app_port, 'supabase_base', v_base);
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security: authenticated (single admin) has full access.
-- The service role used by the server/orchestrator bypasses RLS entirely.
-- ---------------------------------------------------------------------------
alter table ideas             enable row level security;
alter table products          enable row level security;
alter table jobs              enable row level security;
alter table port_allocations  enable row level security;
alter table settings          enable row level security;

create policy "authenticated full access" on ideas
  for all to authenticated using (true) with check (true);
create policy "authenticated full access" on products
  for all to authenticated using (true) with check (true);
create policy "authenticated read jobs" on jobs
  for select to authenticated using (true);
create policy "authenticated read ports" on port_allocations
  for select to authenticated using (true);
create policy "authenticated read settings" on settings
  for select to authenticated using (true);
create policy "authenticated update settings" on settings
  for update to authenticated using (true) with check (true);
