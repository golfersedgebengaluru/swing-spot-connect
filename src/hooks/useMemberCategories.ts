import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
export function useMemberCategories() {
  return useQuery({ queryKey: ['member-categories'], queryFn: async () => {
    const { data, error } = await supabase.from('member_categories').select('*').order('name');
    if (error) throw error;
    return data ?? [];
  }});
}
