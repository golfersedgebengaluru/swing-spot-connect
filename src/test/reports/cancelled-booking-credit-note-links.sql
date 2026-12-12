-- Read-only-evidence repair: same explicit original invoice, one refund,
-- one note, matching amount, city and business date. No monetary changes.
UPDATE public.invoices cn SET revenue_transaction_id=r.id
FROM public.invoices original, public.revenue_transactions r
WHERE cn.credit_note_for=original.id
 AND r.original_transaction_id=original.revenue_transaction_id
 AND cn.city=original.city AND r.city=cn.city
 AND cn.invoice_type='credit_note' AND cn.status='issued'
 AND cn.revenue_transaction_id IS NULL
 AND r.transaction_type='refund' AND r.status='confirmed'
 AND cn.total=abs(r.amount) AND cn.invoice_date=r.revenue_date
 AND cn.id IN ('774f1eec-6866-4bcc-b83a-9d808afdc906','e75cad36-4a04-4afb-9478-5cb7c75d9c14','9cb008fa-96e2-4c08-aaea-2601e1dc0f0e')
 AND (SELECT count(*) FROM public.revenue_transactions x WHERE x.original_transaction_id=r.original_transaction_id AND x.transaction_type='refund' AND x.status='confirmed')=1
 AND (SELECT count(*) FROM public.invoices x WHERE x.credit_note_for=original.id AND x.invoice_type='credit_note' AND x.status='issued')=1
 AND NOT EXISTS(SELECT 1 FROM public.invoices x WHERE x.revenue_transaction_id=r.id AND x.invoice_type='credit_note' AND x.status='issued');