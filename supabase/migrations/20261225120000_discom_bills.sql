-- Units sent from an Andhra Pradesh DISCOM page in the LiFE-OS app (APSPDCL, APCPDCL, APEPDCL) are saved as bills
-- with source 'discom'. Only the allowed sources change; no data is touched.
alter table bill_proofs drop constraint if exists bill_proofs_source_check;
alter table bill_proofs add constraint bill_proofs_source_check check (source in ('image', 'pdf', 'tnpdcl', 'discom'));
