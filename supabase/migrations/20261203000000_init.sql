-- Drive Precise customer app — schema, security and server-side rules.
--
-- Principles
--  * Every customer belongs to exactly one household. Cars, bookings and quotes belong to
--    the household, so partners/family share them (see join_household).
--  * Row Level Security on every table. Customers can only ever see their own household.
--  * Anything that changes money, prices, points or booking status runs in a SECURITY DEFINER
--    function with its own checks — never a raw client UPDATE.
--  * Drive Precise staff (rows in `staff`) can see and manage everything, e.g. from the
--    Control Centre or the Supabase dashboard.

-- ---------------------------------------------------------------- core

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text,
  phone text,
  home_address text,
  work_address text,
  created_at timestamptz not null default now()
);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'My garage',
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id),
  unique (user_id) -- one household per person
);

create table public.household_invites (
  code text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users (id) on delete set null
);

create table public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- helpers

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where user_id = auth.uid());
$$;

create or replace function public.my_household_id() returns uuid
language sql stable security definer set search_path = public as $$
  select household_id from household_members where user_id = auth.uid();
$$;

create or replace function public.is_member(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members where household_id = hid and user_id = auth.uid());
$$;

-- New sign-up → profile + own household + default reminder preferences
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  insert into profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), new.email);
  insert into households default values returning id into hid;
  insert into household_members (household_id, user_id, role) values (hid, new.id, 'owner');
  insert into reminder_prefs (user_id) values (new.id);
  return new;
end $$;

-- ---------------------------------------------------------------- vehicles

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  added_by uuid references auth.users (id) on delete set null,
  registration text not null check (registration ~ '^[A-Z0-9]{2,8}$'),
  make text not null default '',
  model text,
  colour text,
  fuel_type text,
  year int,
  first_registered date,
  driver text not null default 'Me',
  is_family boolean not null default false,
  mot_expiry date,
  mot_status text,
  tax_due date,
  tax_status text,
  insurance_renewal date,
  insurer text,
  mileage int check (mileage is null or mileage >= 0),
  mileage_recorded_at date,
  annual_mileage int,
  service_interval_months int not null default 12 check (service_interval_months between 1 and 60),
  service_interval_miles int not null default 10000 check (service_interval_miles between 1000 and 50000),
  last_service_date date,
  last_service_mileage int,
  mot_history jsonb not null default '[]',
  custom_reminders jsonb not null default '[]',
  source text not null default 'manual' check (source in ('dvla', 'manual', 'demo')),
  dvla_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, registration)
);
create index vehicles_household_idx on public.vehicles (household_id);
create index vehicles_registration_idx on public.vehicles (registration);

create or replace function public.vehicles_before_write() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.household_id is null then new.household_id := my_household_id(); end if;
    if new.added_by is null then new.added_by := auth.uid(); end if;
  else
    new.household_id := old.household_id; -- cars can't be moved between households by a client
  end if;
  new.registration := upper(regexp_replace(new.registration, '[^A-Za-z0-9]', '', 'g'));
  new.updated_at := now();
  return new;
end $$;
create trigger vehicles_before_write before insert or update on public.vehicles
for each row execute function public.vehicles_before_write();

-- ---------------------------------------------------------------- bookings

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references public.households (id) on delete set null,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  registration text, -- snapshot kept for business records if the car or account is removed
  service text not null check (service in ('full-service', 'interim-service', 'mot', 'diagnostics', 'brakes', 'repair')),
  date date not null,
  slot text not null check (slot in ('AM', 'PM')),
  location text not null check (location in ('Home', 'Work', 'Other')),
  address text,
  notes text check (notes is null or length(notes) <= 2000),
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'in-progress', 'completed', 'cancelled')),
  price_gbp numeric(10, 2),
  summary text,
  external_ref text, -- TechMan job number / Control Centre id
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index bookings_household_idx on public.bookings (household_id);
create index bookings_date_idx on public.bookings (date);

create or replace function public.bookings_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v record;
begin
  if is_staff() then
    -- staff can create bookings for customers; fill the household from the car
    select household_id, registration into v from vehicles where id = new.vehicle_id;
    new.household_id := coalesce(new.household_id, v.household_id);
    new.registration := coalesce(new.registration, v.registration);
    return new;
  end if;
  select household_id, registration into v from vehicles where id = new.vehicle_id;
  if v.household_id is null or not is_member(v.household_id) then
    raise exception 'Vehicle not found' using errcode = '42501';
  end if;
  if new.date <= current_date then
    raise exception 'Pick a day from tomorrow onwards' using errcode = '22023';
  end if;
  new.household_id := v.household_id;
  new.registration := v.registration;
  new.user_id := auth.uid();
  new.status := 'requested';
  new.price_gbp := null;
  new.summary := null;
  new.external_ref := null;
  return new;
end $$;
create trigger bookings_before_insert before insert on public.bookings
for each row execute function public.bookings_before_insert();

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger bookings_touch before update on public.bookings for each row execute function public.touch_updated_at();

create or replace function public.cancel_booking(p_booking_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update bookings set status = 'cancelled'
  where id = p_booking_id
    and is_member(household_id)
    and status in ('requested', 'confirmed')
    and date > current_date;
  if not found then raise exception 'This booking can’t be cancelled in the app — please call us' using errcode = '22023'; end if;
end $$;

-- ---------------------------------------------------------------- repair quotes

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  booking_id uuid references public.bookings (id) on delete set null,
  note text,
  status text not null default 'awaiting' check (status in ('awaiting', 'answered')),
  created_by uuid references auth.users (id) on delete set null,
  answered_by uuid references auth.users (id) on delete set null,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index quotes_household_idx on public.quotes (household_id);

create table public.quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes (id) on delete cascade,
  title text not null,
  reason text not null default '',
  urgency text not null check (urgency in ('safety', 'soon', 'advisory')),
  price_gbp numeric(10, 2) not null check (price_gbp >= 0),
  decision text check (decision in ('approved', 'declined')),
  sort int not null default 0
);

-- Customer approves/declines each item. Prices can't be touched; decision is final.
create or replace function public.answer_quote(p_quote_id uuid, p_decisions jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare q record; item record; d text;
begin
  select * into q from quotes where id = p_quote_id for update;
  if q.id is null or not is_member(q.household_id) then raise exception 'Quote not found' using errcode = '42501'; end if;
  if q.status <> 'awaiting' then raise exception 'You’ve already answered this quote' using errcode = '22023'; end if;
  for item in select id from quote_items where quote_id = p_quote_id loop
    d := coalesce(p_decisions ->> item.id::text, 'declined');
    if d not in ('approved', 'declined') then d := 'declined'; end if;
    update quote_items set decision = d where id = item.id;
  end loop;
  update quotes set status = 'answered', answered_by = auth.uid(), answered_at = now() where id = p_quote_id;
end $$;

-- ---------------------------------------------------------------- Car Club

create table public.club_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  points int not null default 0 check (points >= 0),
  referral_code text not null unique,
  referred_by uuid references auth.users (id) on delete set null,
  redeemed text[] not null default '{}'
);

create table public.points_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  delta int not null,
  reason text not null,
  ref uuid,
  created_at timestamptz not null default now()
);

create table public.offers (
  id text primary key,
  title text not null,
  detail text not null default '',
  points_cost int not null default 0 check (points_cost >= 0),
  min_tier text not null default 'Steel' check (min_tier in ('Steel', 'Silver', 'Gold')),
  active boolean not null default true,
  sort int not null default 0
);

create table public.redemptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  offer_id text not null references public.offers (id),
  used_on_booking uuid references public.bookings (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, offer_id)
);

create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references auth.users (id) on delete cascade,
  referred_user_id uuid references auth.users (id) on delete set null,
  name text not null default '',
  status text not null default 'invited' check (status in ('invited', 'booked', 'rewarded')),
  created_at timestamptz not null default now()
);

-- Tier thresholds and points per action. Keep in step with src/lib/catalogue.ts (CLUB).
create or replace function public.tier_for(points int) returns text language sql immutable as $$
  select case when points >= 1500 then 'Gold' when points >= 500 then 'Silver' else 'Steel' end;
$$;
create or replace function public.tier_rank(t text) returns int language sql immutable as $$
  select case t when 'Gold' then 3 when 'Silver' then 2 else 1 end;
$$;

-- Internal only (no grant to clients)
create or replace function public.add_points(p_user uuid, p_delta int, p_reason text, p_ref uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from club_members where user_id = p_user) then return; end if;
  insert into points_ledger (user_id, delta, reason, ref) values (p_user, p_delta, p_reason, p_ref);
  update club_members set points = greatest(0, points + p_delta) where user_id = p_user;
end $$;
revoke execute on function public.add_points(uuid, int, text, uuid) from public, anon, authenticated;
-- (service_role keeps access for the Control Centre)

create or replace function public.make_code(prefix text) returns text language sql volatile as $$
  select upper(left(regexp_replace(coalesce(nullif(prefix, ''), 'DP'), '[^A-Za-z]', '', 'g') || 'DP', 4)) || '-' ||
         array_to_string(array(select substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1) from generate_series(1, 4)), '');
$$;

create or replace function public.join_club(p_referred_by text default null) returns public.club_members
language plpgsql security definer set search_path = public as $$
declare me club_members; ref_user uuid; nm text; v_code text;
begin
  select * into me from club_members where user_id = auth.uid();
  if me.user_id is not null then return me; end if;
  select full_name into nm from profiles where id = auth.uid();
  loop
    v_code := make_code(nm);
    exit when not exists (select 1 from club_members c where c.referral_code = v_code);
  end loop;
  if p_referred_by is not null then
    select user_id into ref_user from club_members where referral_code = upper(trim(p_referred_by)) and user_id <> auth.uid();
  end if;
  insert into club_members (user_id, referral_code, referred_by) values (auth.uid(), v_code, ref_user) returning * into me;
  perform add_points(auth.uid(), 50, 'Welcome bonus');
  if ref_user is not null then
    insert into referrals (referrer_id, referred_user_id, name, status) values (ref_user, auth.uid(), coalesce(nm, ''), 'invited');
  end if;
  select * into me from club_members where user_id = auth.uid();
  return me;
end $$;

create or replace function public.create_referral(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if not exists (select 1 from club_members where user_id = auth.uid()) then perform join_club(null); end if;
  insert into referrals (referrer_id, name) values (auth.uid(), left(coalesce(p_name, ''), 60)) returning id into rid;
  return rid;
end $$;

create or replace function public.redeem_offer(p_offer_id text) returns void
language plpgsql security definer set search_path = public as $$
declare me club_members; o offers;
begin
  select * into me from club_members where user_id = auth.uid() for update;
  if me.user_id is null then raise exception 'Join the Car Club first' using errcode = '22023'; end if;
  select * into o from offers where id = p_offer_id and active;
  if o.id is null then raise exception 'Offer not available' using errcode = '22023'; end if;
  if tier_rank(tier_for(me.points)) < tier_rank(o.min_tier) then raise exception 'This offer is for % members', o.min_tier using errcode = '22023'; end if;
  if me.points < o.points_cost then raise exception 'Not enough points' using errcode = '22023'; end if;
  insert into redemptions (user_id, offer_id) values (auth.uid(), o.id); -- unique → one each
  if o.points_cost > 0 then perform add_points(auth.uid(), -o.points_cost, 'Redeemed ' || o.title); end if;
  update club_members set redeemed = array_append(redeemed, o.id) where user_id = auth.uid();
end $$;

-- Completed visit → points for the customer; first completed visit of a referred friend → points for the referrer
create or replace function public.bookings_after_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare r referrals;
begin
  if new.status = 'completed' and old.status is distinct from 'completed' and new.user_id is not null then
    perform add_points(new.user_id, 100, 'Visit completed', new.id);
    select * into r from referrals where referred_user_id = new.user_id and status <> 'rewarded' limit 1;
    if r.id is not null then
      update referrals set status = 'rewarded' where id = r.id;
      perform add_points(r.referrer_id, 250, 'Friend booked', new.id);
    end if;
  elsif new.status in ('requested', 'confirmed') and new.user_id is not null then
    update referrals set status = 'booked' where referred_user_id = new.user_id and status = 'invited';
  end if;
  return new;
end $$;
create trigger bookings_after_update after insert or update of status on public.bookings
for each row execute function public.bookings_after_update();

-- ---------------------------------------------------------------- family sharing

create or replace function public.create_household_invite() returns text
language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  loop
    v_code := 'FAM-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from household_invites i where i.code = v_code);
  end loop;
  insert into household_invites (code, household_id, created_by) values (v_code, my_household_id(), auth.uid());
  return v_code;
end $$;

-- Join another household. If you were alone in yours, your cars come with you.
create or replace function public.join_household(p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare inv household_invites; old_hid uuid; alone boolean;
begin
  select * into inv from household_invites where code = upper(trim(p_code)) and used_by is null and expires_at > now() for update;
  if inv.code is null then raise exception 'That code has expired or been used' using errcode = '22023'; end if;
  old_hid := my_household_id();
  if old_hid = inv.household_id then return; end if;
  select count(*) = 1 into alone from household_members where household_id = old_hid;
  if alone then
    update vehicles v set household_id = inv.household_id
    where v.household_id = old_hid
      and not exists (select 1 from vehicles x where x.household_id = inv.household_id and x.registration = v.registration);
    update bookings set household_id = inv.household_id where household_id = old_hid;
    update quotes set household_id = inv.household_id where household_id = old_hid;
  end if;
  delete from household_members where user_id = auth.uid();
  insert into household_members (household_id, user_id, role) values (inv.household_id, auth.uid(), 'member');
  update household_invites set used_by = auth.uid() where code = inv.code;
  if alone then delete from households where id = old_hid; end if;
end $$;

-- ---------------------------------------------------------------- notifications & housekeeping

create table public.push_tokens (
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null,
  platform text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);

create table public.reminder_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  prefs jsonb not null default '{"enabled": true, "leadDays": [30, 7, 1], "hour": 9}',
  updated_at timestamptz not null default now()
);

-- Lookups are rate limited per user (vehicle-lookup edge function writes here with the service role)
create table public.lookup_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index lookup_log_user_time on public.lookup_log (user_id, created_at desc);

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- Row Level Security

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invites enable row level security;
alter table public.staff enable row level security;
alter table public.vehicles enable row level security;
alter table public.bookings enable row level security;
alter table public.quotes enable row level security;
alter table public.quote_items enable row level security;
alter table public.club_members enable row level security;
alter table public.points_ledger enable row level security;
alter table public.offers enable row level security;
alter table public.redemptions enable row level security;
alter table public.referrals enable row level security;
alter table public.push_tokens enable row level security;
alter table public.reminder_prefs enable row level security;
alter table public.lookup_log enable row level security;

-- profiles: yourself, people in your household (names only matter), staff
create policy profiles_read on public.profiles for select using (
  id = auth.uid() or is_staff()
  or exists (select 1 from household_members a join household_members b using (household_id) where a.user_id = auth.uid() and b.user_id = profiles.id)
);
create policy profiles_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_staff on public.profiles for all using (is_staff()) with check (is_staff());

create policy households_read on public.households for select using (is_member(id) or is_staff());
create policy members_read on public.household_members for select using (is_member(household_id) or is_staff());
create policy invites_read on public.household_invites for select using (is_member(household_id));
create policy staff_read on public.staff for select using (is_staff());

create policy vehicles_member on public.vehicles for all
  using (is_member(household_id) or is_staff())
  with check (is_member(household_id) or is_staff());

create policy bookings_read on public.bookings for select using (is_member(household_id) or is_staff());
create policy bookings_insert on public.bookings for insert with check (auth.uid() is not null);
create policy bookings_staff on public.bookings for update using (is_staff()) with check (is_staff());
create policy bookings_staff_delete on public.bookings for delete using (is_staff());

create policy quotes_read on public.quotes for select using (is_member(household_id) or is_staff());
create policy quotes_staff on public.quotes for all using (is_staff()) with check (is_staff());
create policy quote_items_read on public.quote_items for select using (
  exists (select 1 from quotes q where q.id = quote_id and (is_member(q.household_id) or is_staff()))
);
create policy quote_items_staff on public.quote_items for all using (is_staff()) with check (is_staff());

create policy club_read on public.club_members for select using (user_id = auth.uid() or is_staff());
create policy club_staff on public.club_members for update using (is_staff()) with check (is_staff());
create policy ledger_read on public.points_ledger for select using (user_id = auth.uid() or is_staff());
create policy offers_read on public.offers for select using (active or is_staff());
create policy offers_staff on public.offers for all using (is_staff()) with check (is_staff());
create policy redemptions_read on public.redemptions for select using (user_id = auth.uid() or is_staff());
create policy referrals_read on public.referrals for select using (referrer_id = auth.uid() or is_staff());

create policy push_own on public.push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy prefs_own on public.reminder_prefs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
-- lookup_log: no client policies (service role only)

-- Client-callable functions: signed-in customers only
revoke execute on function public.cancel_booking(uuid), public.answer_quote(uuid, jsonb), public.join_club(text),
  public.create_referral(text), public.redeem_offer(text), public.create_household_invite(), public.join_household(text)
  from public, anon;
grant execute on function public.cancel_booking(uuid), public.answer_quote(uuid, jsonb), public.join_club(text),
  public.create_referral(text), public.redeem_offer(text), public.create_household_invite(), public.join_household(text)
  to authenticated;

-- ---------------------------------------------------------------- seed: example offers (edit to suit)

insert into public.offers (id, title, detail, points_cost, min_tier, sort) values
  ('screenwash', 'Free screenwash top-up', 'Added at your next visit.', 0, 'Steel', 1),
  ('tenoff', '£10 off your next service', 'Applied to the invoice automatically.', 400, 'Steel', 2),
  ('winter', 'Winter safety check', 'Battery, tyres, lights, wipers and antifreeze.', 0, 'Silver', 3),
  ('valet', 'Interior quick valet', 'With any full service.', 600, 'Gold', 4)
on conflict (id) do nothing;
