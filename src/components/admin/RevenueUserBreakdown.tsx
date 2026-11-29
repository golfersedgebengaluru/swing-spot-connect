import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Users, User, UserX, Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatCustomerSpend, type CustomerRow } from "@/lib/customer-report";

interface Props { customers: CustomerRow[]; isLoading: boolean; error?: string }

export function RevenueUserBreakdown({ customers, isLoading, error }: Props) {
  const [tab, setTab] = useState<"registered" | "guest">("registered");
  const registered = customers.filter(c => c.user_id);
  const guests = customers.filter(c => !c.user_id);
  const rows = tab === "registered" ? registered : guests;
  const totals: Record<string, number> = {};
  for (const row of rows) for (const [currency, amount] of Object.entries(row.period_spend)) totals[currency] = (totals[currency] ?? 0) + amount;
  return <Card>
    <CardHeader className="pb-3">
      <CardTitle className="text-lg flex items-center gap-2"><Users className="h-4 w-4" />Customer net spend excluding GST</CardTitle>
      <div className="flex gap-1 mt-2">
        <Button variant={tab === "registered" ? "default" : "outline"} size="sm" onClick={() => setTab("registered")}><User className="mr-1 h-3.5 w-3.5" />Registered ({registered.length})</Button>
        <Button variant={tab === "guest" ? "default" : "outline"} size="sm" onClick={() => setTab("guest")}><UserX className="mr-1 h-3.5 w-3.5" />Guests ({guests.length})</Button>
      </div>
    </CardHeader>
    <CardContent>
      {error ? <p role="alert" className="text-sm text-destructive">Customer spend unavailable: {error}</p> : isLoading ? <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" /> : rows.length === 0 ? <p className="text-center text-muted-foreground py-8">No personal spend for this period.</p> : <>
        <p className="mb-3 text-right text-sm font-semibold">Total: {formatCustomerSpend(totals)}</p>
        <div className="overflow-x-auto"><Table>
          <TableHeader><TableRow><TableHead>Name</TableHead><TableHead className="text-right">Spend excl. GST</TableHead></TableRow></TableHeader>
          <TableBody>{rows.map(row => <TableRow key={row.id}>
            <TableCell className="font-medium text-sm">{row.display_name || row.email || "Unknown customer"}</TableCell>
            <TableCell className="text-right text-sm">{formatCustomerSpend(row.period_spend)}{(row.period_missing_tax ?? 0) > 0 && <p className="text-xs text-destructive">{row.period_missing_tax} entries excluded: tax unavailable</p>}</TableCell>
          </TableRow>)}</TableBody>
        </Table></div>
      </>}
    </CardContent>
  </Card>;
}
