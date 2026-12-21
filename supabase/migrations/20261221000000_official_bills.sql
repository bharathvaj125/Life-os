-- Official bills: a TNPDCL bill PDF read and checked on the server. We keep the numbers and a few facts about the
-- file (invoice number, period, how it reached us, a SHA-256 of the file). Never the PDF, the name or the address.

alter table bill_proofs drop constraint if exists bill_proofs_source_check;
alter table bill_proofs add constraint bill_proofs_source_check check (source in ('image', 'pdf', 'tnpdcl'));
alter table bill_proofs add column if not exists details jsonb;
