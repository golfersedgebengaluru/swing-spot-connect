-- One-time authorized repair: explicit persisted receipt references only.
-- No amounts, dates, customer identities, document numbers or tax values change.
UPDATE public.invoices i SET revenue_transaction_id=r.id
FROM public.revenue_transactions r
WHERE r.id IN ('07993860-4556-4bb0-886d-40f9382ed6cf','10fdae36-67c7-415f-8cb5-6ab77c441aeb','734dd163-68f0-4f0e-9238-a4c3c33995a0','1d31e0f3-84eb-47f2-9f77-18da09709830')
 AND i.id::text=r.metadata->>'credit_note_id'
 AND r.city='Chennai' AND i.city=r.city
 AND r.transaction_type='refund' AND r.status='confirmed'
 AND i.invoice_type='credit_note' AND i.status='issued'
 AND i.revenue_transaction_id IS NULL AND i.total=abs(r.amount)
 AND i.customer_user_id IS NOT DISTINCT FROM r.user_id
 AND (SELECT count(*) FROM public.revenue_transactions other WHERE other.metadata->>'credit_note_id'=i.id::text)=1;