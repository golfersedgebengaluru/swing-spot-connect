import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { customerExceptionsFor, csvCell, nonMemberBillingLabel, type CustomerReport, type CustomerReviewMode } from "@/lib/customer-report";

const titles = { revenue: "Revenue exceptions", tax: "Excluded spend entries", documents: "GST documents requiring review", "non-member": "Non-member billing" };

export function CustomerReportReview({ report, mode, onClose }: {
  report?: CustomerReport; mode: CustomerReviewMode | null; onClose: () => void;
}) {
  const exceptions = report && mode && mode !== "documents" ? customerExceptionsFor(report, mode) : [];
  const documents = mode === "documents" ? report?.gst_document_reviews ?? [] : [];
  const count = exceptions.length + documents.length;
  const exportRows = () => {
    const rows = mode === "documents"
      ? [["Document", "Customer", "City", "Date", "Total", "Recorded GST", "Reason"], ...documents.map(r => [r.number, r.customer, r.city, r.date, r.total, r.recorded_gst, "GST recorded at a non-GST billing location; accountant review required"])]
      : [["Transaction ID", "Billed to", "Team", "Registration ID", "City", "Business date", "Signed amount", "Currency", "Description", "Documents", "Billing type", "Reasons"], ...exceptions.map(r => [r.id, r.customer, r.team_name, r.registration_id, r.city, r.date, r.amount, r.currency, r.description, r.documents.map(d => `${d.number} (${d.status})`).join("; "), mode === "non-member" ? nonMemberBillingLabel(r) : "", r.reasons.join("; ")])];
    const url = URL.createObjectURL(new Blob(["\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `customer-${mode}-review.csv`; link.click(); URL.revokeObjectURL(url);
  };
  return <Dialog open={mode !== null} onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[85vh] w-[calc(100%-2rem)] max-w-6xl overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{mode ? titles[mode] : "Report review"}</DialogTitle>
        <DialogDescription>{mode === "documents" ? "Issued documents are unchanged. Corrections require accountant guidance and approval." : "Signed amounts include refunds and reversals. Unresolved records are not automatically reassigned."}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{count} records · {report?.cities.join(", ")}</span>
        <Button variant="outline" size="sm" disabled={count === 0} onClick={exportRows}><Download className="mr-2 h-4 w-4" />Export details</Button>
      </div>
      {(mode === "non-member" ? (report?.non_member_billing_count ?? 0) > exceptions.length : (report?.exception_detail_total ?? 0) > (report?.exception_details?.length ?? 0)) && mode !== "documents" && <p role="status" className="text-sm text-destructive">Only the first 1,000 records are shown. Select a location or a narrower date range.</p>}
      {(report?.gst_document_review_count ?? 0) > documents.length && mode === "documents" && <p role="status" className="text-sm text-destructive">Only the first 1,000 documents are shown. Select a location or a narrower date range.</p>}
      {count === 0 ? <p className="py-6 text-sm text-muted-foreground">No review records available for this report.</p> : <div className="overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead>Customer</TableHead><TableHead>City / date</TableHead><TableHead>{mode === "documents" ? "Document" : "Transaction / documents"}</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>{mode === "documents" ? "Recorded GST" : "Reason"}</TableHead></TableRow></TableHeader>
          <TableBody>
            {exceptions.map(row => <TableRow key={row.id}>
              <TableCell className="min-w-36">{row.customer || "Unresolved customer"}{row.team_name && <div className="mt-1 text-xs text-muted-foreground">{row.team_name}</div>}{mode === "non-member" && <div className="mt-1 text-xs text-muted-foreground">{nonMemberBillingLabel(row)}</div>}</TableCell>
              <TableCell className="whitespace-nowrap">{row.city}<div className="text-xs text-muted-foreground">{row.date || "Date missing"}</div></TableCell>
              <TableCell className="min-w-60"><div>{row.description || "—"}</div><div className="mt-1 break-all text-xs text-muted-foreground">{row.id}</div><div className="mt-1 text-xs">{row.documents.map(d => `${d.number} (${d.status})`).join(" · ") || "No linked document"}</div></TableCell>
              <TableCell className="whitespace-nowrap text-right">{row.currency || "Unknown"} {Number(row.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</TableCell>
              <TableCell className={mode === "non-member" ? "min-w-44 text-muted-foreground" : "min-w-44 text-destructive"}>{mode === "non-member" ? "Named billing party · no member account" : row.reasons.join(" · ")}</TableCell>
            </TableRow>)}
            {documents.map(row => <TableRow key={row.id}>
              <TableCell className="min-w-36">{row.customer || "—"}</TableCell><TableCell className="whitespace-nowrap">{row.city}<div className="text-xs text-muted-foreground">{row.date}</div></TableCell><TableCell className="min-w-52">{row.number}<div className="text-xs text-muted-foreground">{row.type === "credit_note" ? "Credit note" : "Invoice"}</div></TableCell><TableCell className="text-right">{Number(row.total).toLocaleString(undefined, { minimumFractionDigits: 2 })}</TableCell><TableCell className="text-destructive">{Number(row.recorded_gst).toLocaleString(undefined, { minimumFractionDigits: 2 })}</TableCell>
            </TableRow>)}
          </TableBody>
        </Table>
      </div>}
    </DialogContent>
  </Dialog>;
}