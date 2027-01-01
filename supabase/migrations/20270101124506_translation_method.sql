-- 'rules': category name in the reader's language; 'deepl': full machine translation
alter table public.listing_translations add column method text not null default 'deepl';
