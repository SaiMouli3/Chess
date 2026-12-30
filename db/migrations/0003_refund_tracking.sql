-- Dodo's refund endpoint documents no idempotency key, so we record the attempt before calling it.
alter table orders add column refund_requested_at timestamptz;
create index orders_refund_idx on orders (created_at) where payment_status = 'refund_pending';
