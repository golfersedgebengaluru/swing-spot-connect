DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.guard_customer_credit()'::regprocedure);
 IF position('IF (NEW.transaction_type=''debit'' OR TG_OP=''UPDATE'') AND (balance-previous+' in d)=0 THEN RAISE EXCEPTION 'Expected credit guard definition not found'; END IF;
 d:=replace(d,'IF (NEW.transaction_type=''debit'' OR TG_OP=''UPDATE'') AND (balance-previous+','IF NOT (legacy_assignment AND NEW.transaction_type=''credit'') AND (NEW.transaction_type=''debit'' OR TG_OP=''UPDATE'') AND (balance-previous+');
 EXECUTE d;
END $$;