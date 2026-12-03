import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { z } from "zod";

const Summary = z.object({
  balances: z.array(z.object({ currency: z.string(), balance: z.coerce.number(), available: z.coerce.number(), reserved: z.coerce.number() })),
  history: z.array(z.object({ id: z.string(), amount: z.coerce.number(), currency: z.string().nullable(), transaction_type: z.string(), source_type: z.string(), source_id: z.string().nullable(), description: z.string().nullable(), city: z.string(), created_at: z.string() })),
  unknown_currency: z.boolean(),
});

export function useMemberCredit() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["member_credit", user?.id], enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("member_credit_summary");
      if (error) throw error;
      return Summary.parse(data);
    },
    staleTime: 0,
  });
}

export function useCustomerRefunds(keys?: string[], city?: string) {
  return useQuery({
    queryKey: ["customer_refunds", keys, city],
    queryFn: async () => {
      let q = supabase.from("customer_refund_requests").select("*").order("created_at", { ascending: false }).limit(100);
      if (keys?.length) q = q.in("customer_id", keys);
      if (city) q = q.eq("city", city);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCompleteCustomerRefund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; method: string; reference: string }) => {
      const { data, error } = await supabase.rpc("complete_customer_refund", { p_request: input.id, p_method: input.method, p_reference: input.reference });
      if (error) throw error;
      if (!data) throw new Error("Refund completion was not saved");
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["customer_refunds"] }),
  });
}

export const creditMoney = (amount: number, currency: string | null) => currency
  ? new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(amount)
  : `${amount.toFixed(2)} (currency not recorded)`;