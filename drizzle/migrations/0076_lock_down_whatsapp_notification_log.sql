REVOKE ALL ON public.whatsapp_notifications FROM anon, authenticated;
COMMENT ON TABLE public.whatsapp_notifications IS 'Private transactional WhatsApp delivery log and invoice outbox. Server-only; no browser table privileges or RLS policies.';
