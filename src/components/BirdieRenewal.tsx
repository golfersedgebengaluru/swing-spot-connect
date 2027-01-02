import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCustomerMemberships } from "@/hooks/useMemberships";
import { useAuth } from "@/contexts/AuthContext";
import { formatPrice } from "@/lib/currencies";
import {
  payForOrder,
  PAYMENT_CANCELLED,
  type CheckoutOrder,
} from "@/lib/online-checkout";
import { waitForPaymentFinalization } from "@/hooks/usePaymentFinalization";
import { Button } from "@/components/ui/button";
import { Sparkles, ArrowRight } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

export function BirdieRenewal({
  city,
  profileId,
  isBirdie = true,
  featured = false,
}: {
  city: string | null;
  profileId: string;
  isBirdie?: boolean;
  featured?: boolean;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [awaiting, setAwaiting] = useState(false);
  const { data: terms } = useCustomerMemberships([user?.id, profileId]);
  const latest = terms?.find(
    (t) => t.product_id && t.label.toLowerCase().includes("birdie"),
  );
  const {
    data: plan,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["products", "birdie-renewal", city],
    enabled: !!city,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products_public")
        .select("id,name,price,membership_hours,membership_validity_months")
        .eq("city", city)
        .eq("member_category_key", "birdie")
        .eq("item_type", "service")
        .eq("in_stock", true)
        .order("id");
      if (error) throw error;
      if (
        data?.length !== 1 ||
        !data[0].membership_hours ||
        !data[0].membership_validity_months
      )
        throw new Error(
          "Please contact the centre to configure its Birdie plan.",
        );
      const { data: bays, error: bayError } = await supabase
        .from("bays")
        .select("currency")
        .eq("city", city)
        .eq("is_active", true)
        .order("id")
        .limit(1);
      if (bayError) throw bayError;
      return { ...data[0], currency: bays?.[0]?.currency || "INR" };
    },
  });
  const renew = async () => {
    if (!plan || !user || busy || awaiting) return;
    setBusy(true);
    setMessage("");
    let paid = false;
    try {
      const { data: order, error } = await supabase.functions.invoke(
        "create-razorpay-order",
        {
          body: {
            purpose: "birdie_renewal",
            product_id: plan.id,
            expected_price: Number(plan.price),
            expected_hours: Number(plan.membership_hours),
            expected_months: plan.membership_validity_months,
          },
        },
      );
      if (error || order?.error || !order?.order_id)
        throw new Error(
          order?.error || error?.message || "Could not start membership payment",
        );
      await payForOrder(order as CheckoutOrder, {
        description: plan.name,
        prefill: { email: user.email },
      });
      paid = true;
      // The gateway is verified server-side; popup success never credits hours.
      await supabase.functions.invoke("confirm-hour-purchase", {
        body: { razorpay_order_id: order.order_id },
      });
      const result = await waitForPaymentFinalization(
        "pending_purchases",
        order.order_id,
      );
      if (result.status !== "completed") {
        setAwaiting(true);
        setMessage(
          "Payment is being checked. Your membership purchase will complete automatically after verification. Please do not pay again; check your profile or contact the centre.",
        );
        return;
      }
      for (const key of [
        "memberships",
        "member_hours",
        "hours_transactions",
        "user_hours_balance",
        "user_profile",
        "invoices",
      ])
        await qc.invalidateQueries({ queryKey: [key] });
      setMessage(
        isBirdie
          ? "Renewal complete. Your hours, membership dates and paid invoice are now recorded."
          : "Membership purchase complete. Your Birdie membership, hours, dates and paid invoice are now recorded.",
      );
      setAwaiting(true);
    } catch (e) {
      const text = e instanceof Error ? e.message : "Unable to purchase membership";
      if (paid) {
        setAwaiting(true);
        setMessage(
          "Payment is being checked. Please do not pay again; check your profile or contact the centre.",
        );
      } else
        setMessage(
          text === PAYMENT_CANCELLED
            ? "Payment window closed. No membership purchase has been confirmed. If your bank shows a debit, check with the centre before paying again."
            : text,
        );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={featured ? "rounded-xl border border-member-gold/40 bg-birdie-ivory p-5 shadow-md sm:p-6" : "mt-2 space-y-2"}>
      {featured && (
        <div className="mb-4">
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-member-gold">
            <Sparkles className="h-4 w-4" /> Birdie membership{city ? ` · ${city}` : ""}
          </p>
          <h2 className="font-display text-2xl font-bold text-foreground">
            {isBirdie ? "Keep your game going." : "Make more time for your game."}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {isBirdie ? "Renew online and top up your hours for your next sessions." : "Buy your hours together. Book your next sessions with your membership balance."}
          </p>
          {plan ? (
            <div className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-2 rounded-lg bg-primary/5 p-3">
              <p className="text-sm"><strong className="text-lg text-foreground">{plan.membership_hours}</strong> hours</p>
              <p className="text-sm"><strong className="text-lg text-foreground">{plan.membership_validity_months}</strong> months</p>
              <div className="sm:ml-auto">
                <p className="font-semibold text-foreground">{formatPrice(Number(plan.price), plan.currency)}</p>
                <p className="text-xs text-muted-foreground">incl. applicable GST</p>
              </div>
            </div>
          ) : isLoading ? (
            <p role="status" className="mt-4 text-sm text-muted-foreground">Loading your centre’s membership plan…</p>
          ) : null}
        </div>
      )}
      {latest && (
        <p className="text-xs text-muted-foreground">
          Latest term: {latest.starts_on} to {latest.ends_on} · {latest.status}
        </p>
      )}
      <Button
        size={featured ? "default" : "sm"}
        variant={featured ? "default" : "outline"}
        className={featured ? "mt-3 w-full bg-birdie-green text-birdie-foreground hover:bg-birdie-green/90" : undefined}
        disabled={isLoading || !plan || awaiting}
        onClick={() => {
          setMessage("");
          setOpen(true);
        }}
      >
        {isBirdie ? "Renew and pay online" : "Buy Birdie membership"}
        {featured && <ArrowRight className="ml-2 h-4 w-4" />}
      </Button>
      {!city && (
        <p className="text-xs text-muted-foreground">
          Set your preferred city to buy or renew.{featured && <> <Link to="/profile" className="underline">Open Profile</Link></>}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-muted-foreground">
          Online membership purchase is unavailable. Please contact the centre.
        </p>
      )}
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!busy) setOpen(v);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isBirdie ? "Renew Birdie membership" : "Buy Birdie membership"}</DialogTitle>
            <DialogDescription>
              Review your centre’s plan before paying.
            </DialogDescription>
          </DialogHeader>
          {plan && (
            <div className="space-y-3">
              <p>
                {plan.name} · {city}
              </p>
              <p className="font-semibold">
                {formatPrice(Number(plan.price), plan.currency)} incl.
                applicable GST
              </p>
              <p>
                {plan.membership_hours} hours · Valid for{" "}
                {plan.membership_validity_months} months from the sale date
              </p>
              <p className="text-sm text-muted-foreground">
                Hours and membership dates are added only after verified
                payment. A paid invoice is created with your purchase.
              </p>
              <Button
                className="w-full"
                disabled={busy || awaiting}
                onClick={renew}
              >
                {busy ? "Checking payment…" : isBirdie ? "Pay and renew" : "Pay and join"}
              </Button>
            </div>
          )}
          {message && (
            <p role="status" className="text-sm">
              {message}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
