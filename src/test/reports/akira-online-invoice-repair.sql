-- Owner-requested historical repair, 12 December 2026.
-- Keep original document amounts/dates/lines, cancel the duplicate document,
-- and retire the two unsupported manual sale rows without inventing a refund.
DO $$
DECLARE
 payment uuid := '13e39dbc-5bf3-445a-8931-6870af18bd50';
 booking uuid := '0112f13a-36c7-4057-a622-5c7c328f3f3b';
 kept uuid := '18bcbfbf-c2a9-4280-8bab-d5dc6bf852f7';
 duplicate uuid := '5683f407-a98f-44e5-8b9a-077388eca29a';
 manual_first uuid := '3c90cd8a-78fb-4d2f-b1c5-dc8c7f37a5ff';
 manual_second uuid := '92ae7a2d-3156-4373-82cc-80c4898e54ef';
 customer uuid := '6e57b049-6777-4e2a-83cb-89942edb1e50';
BEGIN
 PERFORM 1 FROM public.revenue_transactions WHERE id IN(payment,manual_first,manual_second) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.bookings WHERE id=booking FOR UPDATE;
 PERFORM 1 FROM public.invoices WHERE id IN(kept,duplicate) ORDER BY id FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM public.revenue_transactions WHERE id=payment AND user_id=customer AND booking_id=booking AND city='Bengaluru' AND amount=2100 AND currency='INR' AND status='confirmed' AND transaction_type='guest_booking' AND revenue_date='2026-06-13' AND gateway_order_ref='order_T11HxvpHPDFWEg' AND gateway_payment_ref='pay_T11I8IXvlS0r6h')
 OR NOT EXISTS(SELECT 1 FROM public.bookings WHERE id=booking AND user_id=customer AND city='Bengaluru' AND status='confirmed' AND start_time='2026-06-13T11:30:00Z' AND end_time='2026-06-13T12:30:00Z' AND (invoice_id IS NULL OR invoice_id=kept))
 OR (SELECT count(*) FROM public.pending_guest_bookings WHERE razorpay_order_id='order_T11HxvpHPDFWEg' AND status='completed' AND city='Bengaluru' AND amount=2100 AND start_time='2026-06-13T11:30:00Z' AND end_time='2026-06-13T12:30:00Z')<>1 THEN
  RAISE EXCEPTION 'Online payment or booking evidence changed; no repair applied';
 END IF;
 IF (SELECT count(*) FROM public.invoices WHERE id IN(kept,duplicate) AND city='Bengaluru' AND customer_user_id=customer AND total=2100 AND subtotal=1779.66 AND cgst_total=160.17 AND sgst_total=160.17 AND igst_total=0 AND invoice_date='2026-06-13' AND invoice_type='invoice')<>2
 OR NOT EXISTS(SELECT 1 FROM public.invoices WHERE id=kept AND invoice_number='INV/25-26/FY 2026-2027/1139' AND status='issued' AND revenue_transaction_id IN(manual_first,payment))
 OR NOT EXISTS(SELECT 1 FROM public.invoices WHERE id=duplicate AND invoice_number='INV/25-26/FY 2026-2027/1140' AND status IN('issued','cancelled') AND revenue_transaction_id=manual_second)
 OR (SELECT count(*) FROM public.revenue_transactions WHERE id IN(manual_first,manual_second) AND user_id=customer AND city='Bengaluru' AND amount=2100 AND currency='INR' AND transaction_type='booking' AND booking_id IS NULL AND gateway_payment_ref IS NULL AND gateway_order_ref IS NULL AND revenue_date='2026-06-13' AND status IN('confirmed','failed'))<>2 THEN
  RAISE EXCEPTION 'Manual invoice evidence changed; no repair applied';
 END IF;
 IF EXISTS(SELECT 1 FROM public.revenue_transactions WHERE original_transaction_id IN(payment,manual_first,manual_second))
 OR EXISTS(SELECT 1 FROM public.invoices WHERE credit_note_for IN(kept,duplicate))
 OR EXISTS(SELECT 1 FROM public.memberships WHERE revenue_transaction_id IN(payment,manual_first,manual_second))
 OR EXISTS(SELECT 1 FROM public.coaching_sessions WHERE invoice_id IN(kept,duplicate))
 OR EXISTS(SELECT 1 FROM public.advance_transactions WHERE source_id::text IN(kept::text,duplicate::text,manual_first::text,manual_second::text))
 OR EXISTS(SELECT 1 FROM public.invoices WHERE revenue_transaction_id=payment AND id<>kept AND invoice_type='invoice') THEN
  RAISE EXCEPTION 'Dependent financial records exist; accountant review required';
 END IF;
 UPDATE public.revenue_transactions SET status='failed',metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('voided_reason','duplicate_manual_invoice_for_online_booking','canonical_revenue_id',payment,'repair_reference','akira-invoices-1139-1140-2026-12-12') WHERE id IN(manual_first,manual_second) AND status='confirmed';
 UPDATE public.invoices SET status='cancelled',notes=concat_ws(E'\n',nullif(notes,''),'Cancelled duplicate of invoice 1139 for the same online booking. No refund or customer credit; original amounts and tax retained. Repair reference: akira-invoices-1139-1140-2026-12-12.') WHERE id=duplicate AND status='issued';
 UPDATE public.invoices SET revenue_transaction_id=payment,payment_reference='pay_T11I8IXvlS0r6h',payment_method='razorpay',notes=concat_ws(E'\n',nullif(notes,''),'Linked to the original online payment and booking; replaced unsupported manual sale attribution. Repair reference: akira-invoices-1139-1140-2026-12-12.') WHERE id=kept AND revenue_transaction_id=manual_first;
 UPDATE public.bookings SET invoice_id=kept WHERE id=booking AND invoice_id IS NULL;
END $$;
