-- Owner 2026-12-03: a warehouse sends its returns statement to the documents group as an Excel file (the account statement as a PDF).
-- The function (handleDocs) now keeps an .xlsx workbook as a document too, so its kind is allowed. Nothing else changes: same table, same policies.
-- Rollback: delete from public.ar_documents where kind = 'sheet';
--           alter table public.ar_documents drop constraint ar_documents_kind_check;
--           alter table public.ar_documents add constraint ar_documents_kind_check check (kind in ('image', 'pdf'));
alter table public.ar_documents drop constraint if exists ar_documents_kind_check;
alter table public.ar_documents add constraint ar_documents_kind_check check (kind in ('image', 'pdf', 'sheet'));
