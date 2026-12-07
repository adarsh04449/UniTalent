-- Store an optional recurring weekly schedule for each service.

create table public.service_availability (
  service_id uuid not null references public.services (id) on delete cascade,
  day_of_week smallint not null,
  start_time time not null,
  end_time time not null,
  primary key (service_id, day_of_week),
  constraint service_availability_valid_day
    check (day_of_week between 0 and 6),
  constraint service_availability_valid_window
    check (start_time < end_time)
);

comment on column public.service_availability.day_of_week is
  'Monday = 0 through Sunday = 6; times use the application Pacific Time zone.';

alter table public.service_availability enable row level security;

grant select, insert, delete on table public.service_availability
to authenticated;

create policy "students can read availability for readable services"
on public.service_availability
for select
to authenticated
using (private.can_read_service(service_id));

create policy "providers can add availability to editable services"
on public.service_availability
for insert
to authenticated
with check (
  private.owns_service(service_availability.service_id)
  and exists (
    select 1
    from public.services as service
    where service.id = service_availability.service_id
      and service.status <> 'hidden'
  )
);

create policy "providers can remove availability from editable services"
on public.service_availability
for delete
to authenticated
using (
  private.owns_service(service_availability.service_id)
  and exists (
    select 1
    from public.services as service
    where service.id = service_availability.service_id
      and service.status <> 'hidden'
  )
);

create function private.set_service_availability(
  target_service_id uuid,
  availability jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  item jsonb;
  day_value smallint;
  start_value time;
  end_value time;
  seen_days smallint[] := array[]::smallint[];
begin
  if availability is null
    or pg_catalog.jsonb_typeof(availability) <> 'array'
    or pg_catalog.jsonb_array_length(availability) > 7
  then
    raise exception using
      errcode = 'P0001',
      message = 'Choose valid days and times for availability.';
  end if;

  delete from public.service_availability
  where service_id = target_service_id;

  for item in
    select value
    from pg_catalog.jsonb_array_elements(availability)
  loop
    if coalesce(item->>'day', '') !~ '^[0-6]$'
      or coalesce(item->>'startTime', '')
        !~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$'
      or coalesce(item->>'endTime', '')
        !~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$'
    then
      raise exception using
        errcode = 'P0001',
        message = 'Choose valid days and times for availability.';
    end if;

    day_value := (item->>'day')::smallint;
    start_value := (item->>'startTime')::time;
    end_value := (item->>'endTime')::time;

    if day_value = any(seen_days) then
      raise exception using
        errcode = 'P0001',
        message = 'Choose each available day only once.';
    end if;

    if start_value >= end_value then
      raise exception using
        errcode = 'P0001',
        message = 'Each available day needs an end time after its start time.';
    end if;

    insert into public.service_availability (
      service_id,
      day_of_week,
      start_time,
      end_time
    )
    values (
      target_service_id,
      day_value,
      start_value,
      end_value
    );

    seen_days := pg_catalog.array_append(seen_days, day_value);
  end loop;
end;
$$;

revoke execute on function private.set_service_availability(uuid, jsonb)
from public;
grant execute on function private.set_service_availability(uuid, jsonb)
to authenticated;

drop function public.save_service(
  uuid,
  text,
  text,
  integer,
  public.pricing_unit,
  text[]
);

create function public.save_service(
  target_service_id uuid,
  service_title text,
  service_description text,
  service_price_cents integer,
  service_price_unit public.pricing_unit,
  skill_names text[],
  service_availability jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  saved_service_id uuid;
begin
  if not private.is_verified_sdsu_student() then
    raise insufficient_privilege
      using message = 'A verified SDSU account is required.';
  end if;

  if target_service_id is null then
    insert into public.services (
      student_id,
      title,
      description,
      price_cents,
      price_unit,
      status
    )
    values (
      (select auth.uid()),
      service_title,
      service_description,
      service_price_cents,
      service_price_unit,
      'draft'
    )
    returning id into saved_service_id;
  else
    update public.services
    set
      title = service_title,
      description = service_description,
      price_cents = service_price_cents,
      price_unit = service_price_unit
    where id = target_service_id
      and student_id = (select auth.uid())
      and status <> 'hidden'
    returning id into saved_service_id;

    if saved_service_id is null then
      raise exception using
        errcode = 'P0001',
        message = 'That service was not found or cannot be edited.';
    end if;
  end if;

  perform private.set_service_skills(saved_service_id, skill_names);
  perform private.set_service_availability(
    saved_service_id,
    service_availability
  );
  return saved_service_id;
end;
$$;

revoke execute on function public.save_service(
  uuid,
  text,
  text,
  integer,
  public.pricing_unit,
  text[],
  jsonb
) from public;
grant execute on function public.save_service(
  uuid,
  text,
  text,
  integer,
  public.pricing_unit,
  text[],
  jsonb
) to authenticated;
