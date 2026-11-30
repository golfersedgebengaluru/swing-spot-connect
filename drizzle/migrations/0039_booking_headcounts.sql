ALTER TABLE public.bookings ADD COLUMN num_players integer CHECK (num_players BETWEEN 1 AND 6);
ALTER TABLE public.pending_bookings ADD COLUMN num_players integer CHECK (num_players BETWEEN 1 AND 6);
ALTER TABLE public.pending_guest_bookings ADD COLUMN num_players integer CHECK (num_players BETWEEN 1 AND 6);
COMMENT ON COLUMN public.bookings.num_players IS 'People covered by this row, excluding separately recorded participant add-ons. NULL means exact headcount was not recorded.';
UPDATE public.bookings SET num_players = CASE session_type WHEN 'individual' THEN 1 WHEN 'couple' THEN 2 END WHERE session_type IN ('individual', 'couple');
UPDATE public.pending_bookings SET num_players = CASE session_type WHEN 'individual' THEN 1 WHEN 'couple' THEN 2 END WHERE session_type IN ('individual', 'couple');
UPDATE public.pending_guest_bookings SET num_players = CASE session_type WHEN 'individual' THEN 1 WHEN 'couple' THEN 2 END WHERE session_type IN ('individual', 'couple');