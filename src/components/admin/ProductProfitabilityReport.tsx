import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Search, ArrowUpDown } from "lucide-react";
import { useAllProducts } from "@/hooks/useProducts";
import { useDefaultCurrency } from "@/hooks/useCurrency";
import { useProductCategories } from "@/hooks/useProductCategories";
import { useProductCostPrices } from "@/hooks/useCostPrice";
import { Button } from "@/components/ui/button";
import { cataloguePriceBeforeGst } from "@/lib/admin-revenue";

interface Props {
  city?: string;
}

type SortDir = "asc" | "desc";

export function ProductProfitabilityReport({ city }: Props) {
  const { data: products, isLoading } = useAllProducts();
  const currency = useDefaultCurrency();
  const { data: categories } = useProductCategories();
  const productIds = useMemo(() => (products ?? []).map((p: any) => p.id), [products]);
  const { data: costPriceMap } = useProductCostPrices(productIds.length ? productIds : undefined);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"margin" | "marginPct">("marginPct");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const toggleSort = (col: "margin" | "marginPct") => {
    if (sortBy === col) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(col);
      setSortDir("desc");
    }
  };

  const rows = useMemo(() => {
    if (!products) return [];
    let list = products as any[];
    if (city) {
      list = list.filter((p) => p.city === city || !p.city);
    }
    if (categoryFilter && categoryFilter !== "all") {
      list = list.filter((p) => p.category === categoryFilter);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name?.toLowerCase().includes(q) ||
          p.sku?.toLowerCase().includes(q) ||
          p.category?.toLowerCase().includes(q)
      );
    }
    return list
      .map((p) => {
        const sellingPrice = cataloguePriceBeforeGst(Number(p.price) || 0, Number(p.gst_rate) || 0);
        const costPrice = costPriceMap?.get(p.id) ?? 0;
        const margin = sellingPrice - costPrice;
        const marginPct = sellingPrice > 0 ? (margin / sellingPrice) * 100 : 0;
        return {
          id: p.id,
          name: p.name,
          sku: p.sku,
          category: p.category,
          itemType: p.item_type,
          city: p.city || "Global",
          sellingPrice,
          costPrice,
          margin,
          marginPct,
          gstRate: Number(p.gst_rate) || 0,
        };
      })
      .sort((a, b) => {
        const mult = sortDir === "desc" ? -1 : 1;
        return (a[sortBy] - b[sortBy]) * mult;
      });
  }, [products, city, categoryFilter, search, sortBy, sortDir, costPriceMap]);

  const totalRevenuePotential = rows.reduce((s, r) => s + r.sellingPrice, 0);
  const totalCost = rows.reduce((s, r) => s + r.costPrice, 0);
  const avgMargin = rows.length > 0 ? rows.reduce((s, r) => s + r.marginPct, 0) / rows.length : 0;

  if (isLoading) return <Loader2 className="mx-auto h-6 w-6 animate-spin" />;

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Products</p>
            <p className="text-2xl font-bold text-foreground">{rows.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Avg. provisional margin</p>
            <p className={`text-2xl font-bold ${avgMargin >= 0 ? "text-green-600" : "text-destructive"}`}>
              {avgMargin.toFixed(1)}%
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Provisional spread</p>
            <p className="text-2xl font-bold text-foreground">
              {currency.format(totalRevenuePotential - totalCost)}
            </p>
          </CardContent>
        </Card>
      </div>

      <p className="text-xs text-muted-foreground">Selling prices exclude GST. Costs remain as recorded; cost GST recoverability is unconfirmed.</p>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, SKU, or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-full sm:w-[200px]">
            <SelectValue placeholder="All Categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {(categories ?? []).map((c) => (
              <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Product Margin Analysis</CardTitle>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No products found.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead className="text-right">Cost as recorded</TableHead>
                    <TableHead className="text-right">Selling price excl. GST</TableHead>
                    <TableHead className="text-right cursor-pointer select-none" onClick={() => toggleSort("margin")}>
                      <span className="inline-flex items-center gap-1">Margin <ArrowUpDown className="h-3 w-3" /></span>
                    </TableHead>
                    <TableHead className="text-right cursor-pointer select-none" onClick={() => toggleSort("marginPct")}>
                      <span className="inline-flex items-center gap-1">Margin % <ArrowUpDown className="h-3 w-3" /></span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm">{r.name}</p>
                          {r.sku && <p className="text-xs text-muted-foreground font-mono">{r.sku}</p>}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">{r.category}</Badge>
                      </TableCell>
                      <TableCell className="text-sm">{r.city}</TableCell>
                      <TableCell className="text-right text-sm">{currency.format(r.costPrice)}</TableCell>
                      <TableCell className="text-right text-sm">{currency.format(r.sellingPrice)}</TableCell>
                      <TableCell className={`text-right text-sm font-medium ${r.margin >= 0 ? "text-green-600" : "text-destructive"}`}>
                        {currency.format(r.margin)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge
                          variant={r.marginPct >= 20 ? "default" : r.marginPct >= 0 ? "secondary" : "destructive"}
                          className="text-xs"
                        >
                          {r.marginPct.toFixed(1)}%
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
