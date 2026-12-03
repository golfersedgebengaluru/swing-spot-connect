CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE TABLE test_actor (uid uuid, role text);
INSERT INTO test_actor VALUES(NULL,'service_role');
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT uid FROM test_actor $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT role FROM test_actor $$;
CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='00000000-0000-0000-0000-000000000004'::uuid $$;
CREATE FUNCTION is_admin_or_site_admin(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT has_role($1,'admin') $$;
CREATE FUNCTION has_city_access(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT $2='Chennai' $$;
CREATE TABLE profiles(id uuid PRIMARY KEY,user_id uuid,points int DEFAULT 0,updated_at timestamptz,display_name text);
CREATE TABLE bays(id uuid PRIMARY KEY,name text,city text,currency text,bay_type text,is_active boolean DEFAULT true);
CREATE TABLE bay_config(city text,availability_source text,cancellation_fee_pct numeric,timezone text);
CREATE TABLE bay_holds(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bay_id uuid,razorpay_order_id text,released_at timestamptz,expires_at timestamptz);
CREATE FUNCTION reserve_bay_slot(text,text,uuid,timestamptz,timestamptz,integer,uuid) RETURNS TABLE(bay_id uuid,hold_id uuid) LANGUAGE sql AS $$ SELECT $3,NULL::uuid $$;
CREATE TABLE bookings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,status text,city text,start_time timestamptz,end_time timestamptz,duration_minutes int,session_type text,num_players int,bay_id uuid,parent_booking_id uuid,updated_at timestamptz,note text,corporate_account_id uuid,billing_status text);
CREATE TABLE pending_bookings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,razorpay_order_id text UNIQUE,payment_gateway text,city text,bay_id uuid,bay_name text,start_time timestamptz,end_time timestamptz,duration_minutes int,session_type text,num_players int,amount numeric,currency text,status text DEFAULT 'pending',booking_id uuid,finalized_at timestamptz,error_message text,display_name text);
CREATE TABLE revenue_transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),booking_id uuid,user_id uuid,amount numeric,transaction_type text,status text,source_ref text UNIQUE,original_transaction_id uuid,currency text,city text,description text,guest_name text,guest_email text,guest_phone text,product_id uuid,gateway_name text,gateway_order_ref text,gateway_payment_ref text,revenue_date date,metadata jsonb);
CREATE TABLE advance_transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),customer_id uuid,amount numeric,transaction_type text,source_type text,source_id uuid,description text,city text,created_by uuid,created_at timestamptz DEFAULT now(),entity_type text DEFAULT 'customer');
CREATE TABLE financial_years(id uuid PRIMARY KEY,is_active boolean,city text);
CREATE TABLE admin_config(key text,value text);
CREATE TABLE points_transactions(user_id uuid,type text,points int,description text,booking_id uuid,created_by uuid,event_type text,reason text);
CREATE TABLE invoices(id uuid PRIMARY KEY,invoice_number text UNIQUE,invoice_date date,financial_year_id uuid,invoice_type text,status text,total numeric,business_gstin text,city text,credit_note_for uuid,revenue_transaction_id uuid,credit_note_disposition text,created_at timestamptz,updated_at timestamptz,notes text,due_date date,subtotal numeric,cgst_total numeric DEFAULT 0,sgst_total numeric DEFAULT 0,igst_total numeric DEFAULT 0,amount_paid numeric,payment_status text,payment_method text);
CREATE TABLE invoice_line_items(id uuid PRIMARY KEY,invoice_id uuid,item_name text,line_total numeric,quantity numeric,unit_price numeric,cgst_amount numeric DEFAULT 0,sgst_amount numeric DEFAULT 0,igst_amount numeric DEFAULT 0,created_at timestamptz);
CREATE TABLE memberships(id uuid PRIMARY KEY,user_id uuid,city text,currency text,status text,refund_amount numeric,credit_note_id uuid,cancelled_by uuid);
CREATE SEQUENCE cn_sequence;
CREATE FUNCTION get_next_invoice_number(text,uuid,text,int,text) RETURNS text LANGUAGE sql AS $$ SELECT 'CN/'||nextval('cn_sequence') $$;
CREATE FUNCTION fixture_invoice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE inv uuid:=gen_random_uuid(); tax numeric;
BEGIN
 IF NEW.transaction_type='refund' THEN RETURN NEW; END IF;
 IF current_setting('test.fail_invoice',true)='true' THEN RAISE EXCEPTION 'Injected invoice failure'; END IF;
 tax:=round(NEW.amount*18/118,2);
 INSERT INTO invoices(id,invoice_number,invoice_type,status,total,subtotal,cgst_total,sgst_total,city,business_gstin,revenue_transaction_id)
 VALUES(inv,'INV/'||inv,'invoice','issued',NEW.amount,NEW.amount-tax,round(tax/2,2),tax-round(tax/2,2),NEW.city,'GSTIN',NEW.id);
 INSERT INTO invoice_line_items(id,invoice_id,item_name,line_total,quantity,unit_price,cgst_amount,sgst_amount)
 VALUES(gen_random_uuid(),inv,'Bay usage',NEW.amount,1,NEW.amount-tax,round(tax/2,2),tax-round(tax/2,2));
 RETURN NEW;
END $$;
CREATE TRIGGER fixture_invoice AFTER INSERT ON revenue_transactions FOR EACH ROW EXECUTE FUNCTION fixture_invoice();
