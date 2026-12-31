ALTER TABLE public.email_preferences
  ADD COLUMN IF NOT EXISTS whatsapp_notifications boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS whatsapp_consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS whatsapp_consent_phone text;

CREATE TABLE public.whatsapp_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key text NOT NULL UNIQUE,
  event_type text NOT NULL CHECK (event_type IN ('booking_confirmation', 'coaching_status_update', 'upcoming_booking_reminder', 'invoice_payment_update')),
  entity_id uuid,
  city text,
  user_id uuid,
  template text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'suppressed')),
  recipient text,
  provider_message_id text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);

GRANT ALL ON public.whatsapp_notifications TO service_role;
ALTER TABLE public.whatsapp_notifications ENABLE ROW LEVEL SECURITY;

CREATE INDEX whatsapp_notifications_status_created_idx
  ON public.whatsapp_notifications (status, created_at);
CREATE INDEX whatsapp_notifications_entity_idx
  ON public.whatsapp_notifications (entity_id, event_type);

COMMENT ON TABLE public.whatsapp_notifications IS 'Private transactional WhatsApp delivery log and invoice outbox. No browser access.';

CREATE OR REPLACE FUNCTION public.enqueue_whatsapp_invoice_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dedupe_key text;
  v_amount text;
BEGIN
  IF NEW.invoice_type <> 'invoice'
     OR NEW.status = 'cancelled'
     OR NEW.city <> 'Bengaluru'
     OR NEW.customer_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_amount := to_char(NEW.amount_paid, 'FM999999999999990.00');
  IF NEW.amount_paid > 0 THEN
    v_dedupe_key := 'invoice_payment_update:' || NEW.id || ':' || COALESCE(NEW.payment_status, 'unknown') || ':' || v_amount;
  ELSE
    v_dedupe_key := 'invoice_payment_update:' || NEW.id || ':issued';
  END IF;

  INSERT INTO public.whatsapp_notifications (
    dedupe_key, event_type, entity_id, city, user_id, template
  ) VALUES (
    v_dedupe_key, 'invoice_payment_update', NEW.id, NEW.city, NEW.customer_user_id, 'invoice_payment_update'
  ) ON CONFLICT (dedupe_key) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER enqueue_whatsapp_invoice_notification
AFTER INSERT OR UPDATE OF payment_status, amount_paid, status, customer_user_id, city, invoice_type
ON public.invoices
FOR EACH ROW
EXECUTE FUNCTION public.enqueue_whatsapp_invoice_notification();
