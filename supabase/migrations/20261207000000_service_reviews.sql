create table public.service_reviews (
  service_id uuid not null references public.services(id) on delete cascade,
  reviewer_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text not null check (char_length(btrim(comment)) between 1 and 1000),
  created_at timestamptz not null default now(),
  primary key (service_id, reviewer_id)
);

alter table public.service_reviews enable row level security;
revoke all on public.service_reviews from anon, authenticated;
grant select on public.service_reviews to authenticated;
grant insert (service_id, rating, comment) on public.service_reviews to authenticated;

create policy "Verified students can read published service reviews"
on public.service_reviews for select to authenticated
using (
  (select private.is_verified_sdsu_student())
  and exists (
    select 1 from public.services s
    where s.id = service_id and s.status = 'published'
  )
);

create policy "Verified students can review another student's published service"
on public.service_reviews for insert to authenticated
with check (
  reviewer_id = (select auth.uid())
  and (select private.is_verified_sdsu_student())
  and exists (
    select 1 from public.services s
    where s.id = service_id and s.status = 'published'
      and s.student_id <> (select auth.uid())
  )
);
