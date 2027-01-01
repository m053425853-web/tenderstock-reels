alter type public.listing_type add value if not exists 'group';
alter type public.listing_status add value if not exists 'pending';
alter type public.listing_status add value if not exists 'rejected';
alter type public.listing_status add value if not exists 'awarded';
alter type public.notification_channel add value if not exists 'push';
create type public.user_role as enum ('supplier', 'buyer', 'admin');
create type public.company_kind as enum ('supplier', 'institution', 'company');
create type public.company_plan as enum ('free', 'pro', 'enterprise');
create type public.bid_status as enum ('submitted', 'accepted', 'rejected');
