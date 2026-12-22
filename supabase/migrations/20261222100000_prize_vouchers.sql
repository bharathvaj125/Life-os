-- Real prize vouchers on scratch cards: a free BLDC fan, an LED tube, ₹2,000 off a solar water heater, a free
-- solar site survey. Each has a code, an expiry, and is handed over once by an approved vendor.
alter table reward_cards
  add column if not exists prize_id           text,
  add column if not exists voucher_code       text,
  add column if not exists voucher_expires_at timestamptz,
  add column if not exists redeemed_at        timestamptz,
  add column if not exists redeemed_by        text references vendors (id) on delete set null;

-- A code belongs to one card only.
create unique index if not exists reward_cards_voucher_code on reward_cards (voucher_code) where voucher_code is not null;
-- Counting this month's vouchers per prize (the sponsor's monthly stock).
create index if not exists reward_cards_prize_month on reward_cards (prize_id, scratched_at) where prize_id is not null;
