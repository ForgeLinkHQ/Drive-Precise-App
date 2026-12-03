-- Run after supabase_shim.sql and the migration. Expect the final redeem to fail with "Not enough points".
\set ON_ERROR_STOP 0
-- two customers + one staff member
insert into auth.users (id, email, raw_user_meta_data) values
 ('11111111-1111-1111-1111-111111111111','sam@example.com','{"full_name":"Sam Taylor"}'),
 ('22222222-2222-2222-2222-222222222222','jess@example.com','{"full_name":"Jess"}'),
 ('33333333-3333-3333-3333-333333333333','brandon@example.com','{"full_name":"Brandon"}');
insert into public.staff values ('33333333-3333-3333-3333-333333333333','Brandon');
grant all on all tables in schema public to authenticated;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into vehicles (id, registration, make) values ('aaaaaaaa-0000-4000-a000-000000000001','dp19 fcs','FORD');
select registration, household_id is not null as has_household from vehicles;
-- booking: status/price forced
insert into bookings (id, vehicle_id, service, date, slot, location, status, price_gbp)
  values ('bbbbbbbb-0000-4000-a000-000000000001','aaaaaaaa-0000-4000-a000-000000000001','full-service', current_date + 3,'AM','Home','completed', 1);
select status, price_gbp, registration from bookings;
select * from join_club(null);
select points, referral_code ~ '^SAMT-' as code_ok from club_members;
-- customer cannot update booking directly
update bookings set status='completed';
select status from bookings;

-- Jess can't see Sam's car
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
select count(*) as jess_sees from vehicles;

-- Sam invites Jess; Jess joins
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
select create_household_invite() as code \gset
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
select join_household(:'code');
select count(*) as jess_sees_after_join from vehicles;

-- staff creates a quote, Sam answers
reset role; set role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333', false);
insert into quotes (id, household_id, vehicle_id, note) select 'cccccccc-0000-4000-a000-000000000001', household_id, id, 'Found on check' from vehicles limit 1;
insert into quote_items (id, quote_id, title, urgency, price_gbp) values
 ('dddddddd-0000-4000-a000-000000000001','cccccccc-0000-4000-a000-000000000001','Pads','safety',120),
 ('dddddddd-0000-4000-a000-000000000002','cccccccc-0000-4000-a000-000000000001','Gasket','advisory',90);
update bookings set status='completed', price_gbp=189 where id='bbbbbbbb-0000-4000-a000-000000000001';
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
select answer_quote('cccccccc-0000-4000-a000-000000000001', '{"dddddddd-0000-4000-a000-000000000001":"approved"}');
select title, decision from quote_items order by sort, title;
select points from club_members;
select redeem_offer('tenoff'); -- expected: 'Not enough points' (50 welcome + 100 visit = 150)
select points, redeemed from club_members;
