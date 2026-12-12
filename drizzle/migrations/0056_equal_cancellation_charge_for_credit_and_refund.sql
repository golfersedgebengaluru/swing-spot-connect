CREATE FUNCTION public.booking_cancellation_amount(p_paid numeric,p_fee numeric) RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$ BEGIN IF p_paid IS NULL OR p_paid<0 OR p_fee IS NULL OR p_fee<0 OR p_fee>100 THEN RAISE EXCEPTION 'Invalid cancellation amount or charge'; END IF; RETURN greatest(0,round(p_paid*(1-p_fee/100),2)); END $$;
REVOKE ALL ON FUNCTION public.booking_cancellation_amount(numeric,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.booking_cancellation_amount(numeric,numeric) TO service_role;
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public.cancel_paid_booking_atomic(uuid,uuid,text,boolean)'::regprocedure) INTO d;
 IF position('refund_amount:=sale.amount;' IN d)=0 OR position('IF credit<>sale.amount' IN d)=0 THEN RAISE EXCEPTION 'Unexpected cancellation contract'; END IF;
 d:=replace(d,E' IF p_disposition=''advance_credit'' THEN\n  SELECT id',E' SELECT coalesce(cancellation_fee_pct,10) INTO fee FROM public.bay_config WHERE city=b.city;\n fee:=coalesce(fee,10);\n refund_amount:=public.booking_cancellation_amount(sale.amount,fee);\n IF p_disposition=''advance_credit'' THEN\n  SELECT id');
 d:=replace(d,'refund_amount:=sale.amount;','refund_amount:=public.booking_cancellation_amount(sale.amount,fee);');
 d:=replace(d,'refund_amount:=greatest(0,round(sale.amount*(1-fee/100),2));','refund_amount:=public.booking_cancellation_amount(sale.amount,fee);');
 d:=replace(d,'CASE WHEN p_disposition=''external_refund'' THEN fee ELSE 0 END','fee');
 d:=replace(d,E' IF p_disposition=''advance_credit'' THEN\n  cn:=',E' IF p_disposition=''advance_credit'' AND refund_amount>0 THEN\n  cn:=');
 d:=replace(d,'''credit_note_disposition'',''advance_credit'',', '''credit_note_disposition'',''advance_credit'', ''total'',refund_amount,''cgst_total'',round(inv.cgst_total*refund_amount/inv.total,2),''sgst_total'',round(inv.sgst_total*refund_amount/inv.total,2),''igst_total'',round(inv.igst_total*refund_amount/inv.total,2),''subtotal'',refund_amount-round(inv.cgst_total*refund_amount/inv.total,2)-round(inv.sgst_total*refund_amount/inv.total,2)-round(inv.igst_total*refund_amount/inv.total,2),''amount_paid'',0,');
 d:=replace(d,'''invoice_id'',cn,''created_at'',now()', '''invoice_id'',cn,''created_at'',now(),''quantity'',l.quantity*refund_amount/inv.total,''line_total'',round(l.line_total*refund_amount/inv.total,2),''cgst_amount'',round(l.cgst_amount*refund_amount/inv.total,2),''sgst_amount'',round(l.sgst_amount*refund_amount/inv.total,2),''igst_amount'',round(l.igst_amount*refund_amount/inv.total,2)');
 d:=replace(d,'VALUES(sale.user_id,sale.amount,''credit''','VALUES(sale.user_id,refund_amount,''credit''');
 d:=replace(d,'IF credit<>sale.amount','IF credit<>refund_amount');
 EXECUTE d;
END $$;
COMMENT ON FUNCTION public.booking_cancellation_amount(numeric,numeric) IS 'One GST-inclusive entitlement after the configured cancellation charge for both booking credit and external refund. Filing dates do not change the entitlement; historical receipts are immutable replays.';