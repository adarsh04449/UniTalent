alter table public.service_reviews
  add column id uuid not null default gen_random_uuid(),
  drop constraint service_reviews_pkey,
  add primary key (id);

create index service_reviews_service_created_idx
  on public.service_reviews (service_id, created_at desc);
