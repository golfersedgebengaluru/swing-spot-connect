import { useState } from "react";
import { format } from "date-fns";
import { Wallet, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMemberCredit, creditMoney } from "@/hooks/useMemberCredit";
import { CustomerRefunds } from "@/components/CustomerRefunds";
import { useAuth } from "@/contexts/AuthContext";
import { useUserProfile } from "@/hooks/useBookings";

export function MemberCredit() {
  const { data, isLoading, error, refetch } = useMemberCredit();
  const { user } = useAuth();
  const { data: profile } = useUserProfile();
  const [historyOpen, setHistoryOpen] = useState(false);
  return <section className="mb-6 border-y border-border py-4 space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="font-medium flex items-center gap-2"><Wallet className="h-4 w-4 text-primary" />Available credit</h2>
        {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : error ? <div role="alert"><p className="text-destructive text-sm">Unable to load credit.</p><Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button></div> : <div className="mt-1 flex flex-wrap gap-4">{data?.balances.length ? data.balances.map(b => <div key={b.currency}><p className="font-display text-2xl text-primary font-semibold">{creditMoney(b.available, b.currency)}</p>{b.reserved > 0 && <p className="text-xs text-muted-foreground">{creditMoney(b.reserved, b.currency)} reserved for checkout</p>}</div>) : <p className="text-sm text-muted-foreground">No available credit</p>}</div>}
        {data?.unknown_currency && <p className="text-sm text-destructive">Some older credit needs staff review before it can be used.</p>}
      </div>
      <Button variant="ghost" size="sm" onClick={() => setHistoryOpen(!historyOpen)}>{historyOpen ? <ChevronUp className="mr-1 h-4 w-4" /> : <ChevronDown className="mr-1 h-4 w-4" />}Credit history</Button>
    </div>
    {historyOpen && <div className="max-h-72 overflow-y-auto divide-y divide-border">{data?.history.length ? data.history.map(t => <div key={t.id} className="py-3 flex items-start justify-between gap-3 text-sm"><div className="min-w-0"><p className="break-words">{t.description || (t.transaction_type === "credit" ? "Credit added" : "Credit used")}</p><p className="text-xs text-muted-foreground">{format(new Date(t.created_at), "d MMM yyyy")} · {t.city}</p></div><span className="font-medium shrink-0">{t.transaction_type === "credit" ? "+" : "−"}{creditMoney(t.amount, t.currency)}</span></div>) : <p className="text-sm text-muted-foreground">No credit transactions yet.</p>}</div>}
    <CustomerRefunds customerKeys={[user?.id, profile?.id].filter((id): id is string => !!id)} />
  </section>;
}