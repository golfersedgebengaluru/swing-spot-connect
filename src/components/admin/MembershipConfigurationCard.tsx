import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useMemberCategories } from '@/hooks/useMemberCategories';
import { useAllProducts } from '@/hooks/useProducts';
import { useSetProductCostPrice } from '@/hooks/useCostPrice';
import { useBays } from '@/hooks/useBookings';
import { formatPrice } from '@/lib/currencies';
import { useAdmin } from '@/hooks/useAdmin';
import { useAdminCity } from '@/contexts/AdminCityContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { ProductForm } from './ProductForm';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function MembershipConfigurationCard() {
  const {data: categories, error, isLoading} = useMemberCategories();
  const {data: products, error: productsError} = useAllProducts();
  const {isAdmin} = useAdmin();
  const setCost = useSetProductCostPrice();
  const {data:bays} = useBays();
  const {selectedCity} = useAdminCity();
  const qc = useQueryClient(); const {toast} = useToast();
  const [name,setName] = useState(''); const [busy,setBusy] = useState(false);
  const [editing,setEditing] = useState<{key:string;name:string}|null>(null);
  const [plan,setPlan] = useState<Record<string,unknown>|null>(null);
  const fail = (e: unknown) => toast({title:'Unable to save',description:e instanceof Error?e.message:String(e),variant:'destructive'});
  const saveCategory = async () => {
    if(!name.trim()) return; setBusy(true);
    try {
      const key = editing?.key ?? `category-${crypto.randomUUID()}`;
      const q = editing ? supabase.from('member_categories').update({name:name.trim()}).eq('key',key) : supabase.from('member_categories').insert({key,name:name.trim()});
      const {error,data} = await q.select('key').single(); if(error) throw error; if(!data) throw new Error('Category was not saved');
      setName(''); setEditing(null); await qc.invalidateQueries({queryKey:['member-categories']}); await qc.invalidateQueries({queryKey:['admin_all_users']});
    } catch(e) {fail(e)} finally {setBusy(false)}
  };
  const toggle = async(key:string,active:boolean) => {
    setBusy(true); try {const {error} = await supabase.from('member_categories').update({active}).eq('key',key).select('key').single(); if(error) throw error; await qc.invalidateQueries({queryKey:['member-categories']});} catch(e){fail(e)} finally{setBusy(false)}
  };
  const savePlan = async (input: Record<string,unknown>) => {
    setBusy(true); try {
      const {__cost_price_pending,...data} = input;
      if(!Number(data.membership_validity_months)) throw new Error('Enter a membership validity in months');
      if(!data.member_category_key) throw new Error('Choose a member category');
      // ProductForm supplies the catalogue write shape; the existing product screen uses this same contract.
      const payload = data as never;
      const q = plan?.id ? supabase.from('products').update(payload).eq('id',String(plan.id)) : supabase.from('products').insert(payload);
      const {error,data:saved} = await q.select('id').single(); if(error) throw error;
      if(typeof __cost_price_pending === 'number') { try { await setCost.mutateAsync({id:saved.id,cost:__cost_price_pending}); } catch { toast({title:'Plan saved; cost price was not saved',variant:'destructive'}); } }
      await qc.invalidateQueries({queryKey:['products']}); setPlan(null); toast({title:'Membership plan saved'});
    } catch(e){fail(e)} finally{setBusy(false)}
  };
  return <Card><CardHeader><CardTitle>Membership configuration</CardTitle></CardHeader><CardContent className="space-y-5">
    <p className="text-sm text-muted-foreground">Categories label customers. Plans reuse catalogue pricing and validity. Select a plan on an invoice and choose its start date. Founder cash credit is added manually in the existing Advance Account.</p>
    {(error || productsError) && <p role="alert">Unable to load membership configuration. Please retry.</p>}
    {isLoading && <p>Loading categories…</p>}
    <div className="space-y-2"><h3 className="font-medium">Member categories</h3>
      {categories?.map(c=><div key={c.key} className="flex flex-wrap items-center justify-between gap-2 border-b py-2"><span>{c.name}{!c.active?' · Inactive':''}</span>{isAdmin && <div className="flex items-center gap-2"><Button variant="ghost" size="sm" disabled={busy} onClick={()=>{setEditing(c);setName(c.name)}}>Rename</Button><Switch aria-label={`Enable ${c.name}`} disabled={busy} checked={c.active} onCheckedChange={v=>toggle(c.key,v)}/></div>}</div>)}
      {isAdmin && <div className="flex flex-wrap gap-2"><Input aria-label="Category name" placeholder="Category name" value={name} onChange={e=>setName(e.target.value)} className="min-w-0 flex-1"/><Button disabled={busy || !name.trim()} onClick={saveCategory}>{editing?'Save category':'Add category'}</Button>{editing&&<Button variant="ghost" onClick={()=>{setEditing(null);setName('')}}>Cancel</Button>}</div>}
      <p className="text-xs text-muted-foreground">Deactivated categories stay on existing customers, but cannot be newly assigned.</p>
    </div>
    <div className="space-y-2"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-medium">Membership plans</h3><Button variant="outline" onClick={()=>setPlan({item_type:'service',city:selectedCity||''})}>Add membership plan</Button></div>
      <Select value="" onValueChange={id=>{const existing=products?.find(p=>p.id===id);if(existing)setPlan(existing)}}><SelectTrigger aria-label="Configure existing service"><SelectValue placeholder="Configure an existing catalogue service" /></SelectTrigger><SelectContent>{products?.filter(p=>p.item_type==="service" && !p.membership_validity_months && (!selectedCity || !p.city || p.city===selectedCity)).map(p=><SelectItem key={p.id} value={p.id}>{p.name} · {p.city||"All locations"}</SelectItem>)}</SelectContent></Select>
      {products?.filter(p=>p.membership_validity_months && (!selectedCity || !p.city || p.city===selectedCity)).map(p=><div key={p.id} className="flex flex-wrap justify-between gap-2 border-b py-2"><div><p>{p.name}</p><p className="text-xs text-muted-foreground">{p.city||'All locations'} · {formatPrice(Number(p.price),bays?.find(b=>b.city===p.city)?.currency||'INR')} incl. applicable GST · {p.membership_validity_months} months · {p.membership_hours||0} hours · {categories?.find(c=>c.key===p.member_category_key)?.name||'No category assigned'}</p></div><Button variant="ghost" size="sm" onClick={()=>setPlan(p)}>Edit plan</Button></div>)}
    </div>
    <Dialog open={!!plan} onOpenChange={o=>{if(!o&&!busy)setPlan(null)}}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>Membership plan</DialogTitle></DialogHeader>{plan&&<div className={busy?'pointer-events-none opacity-60':''}><ProductForm product={plan} onSave={savePlan} onCancel={()=>setPlan(null)}/></div>}</DialogContent></Dialog>
  </CardContent></Card>;
}
