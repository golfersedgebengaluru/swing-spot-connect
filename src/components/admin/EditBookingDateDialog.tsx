import { useState } from 'react';
import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { zonedTimeToUtc,minutesInZone } from '@/lib/day-schedule';
import { bookingTimeDisplay } from '@/lib/booking-time';
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
export type EditableBooking={id:string;city:string;start_time:string;end_time:string};
export function EditBookingDateDialog({booking,onClose}:{booking:EditableBooking;onClose:()=>void}) {
 const qc=useQueryClient();const {toast}=useToast();const [date,setDate]=useState('');const [time,setTime]=useState('');const [reason,setReason]=useState('');
 const config=useQuery({queryKey:['booking-correction-zone',booking.city],queryFn:async()=>{const {data,error}=await supabase.from('bay_config').select('timezone').eq('city',booking.city).single();if(error)throw error;if(!data.timezone)throw new Error('Centre timezone is unavailable');return data.timezone}});
 const history=useQuery({queryKey:['booking-date-history',booking.id],queryFn:async()=>{const {data,error}=await supabase.from('booking_date_changes').select('old_start,new_start,reason,created_at').eq('booking_id',booking.id).order('created_at',{ascending:false}).limit(10);if(error)throw error;return data??[]}});
 const retry=useMutation({mutationFn:async()=>{const {data,error}=await supabase.functions.invoke('calendar-sync',{body:{action:'sync_booking_to_google',booking_id:booking.id}});if(error||data?.error)throw error||new Error(data.error);return data},onSuccess:()=>toast({title:'Google Calendar updated'}),onError:e=>toast({title:'Calendar update unavailable',description:e.message,variant:'destructive'})});
 const zone=config.data;const display=zone?bookingTimeDisplay(booking.start_time,booking.end_time,zone):null;
 const mins=zone?minutesInZone(booking.start_time,zone):0;
 const originalTime=`${String(Math.floor(mins/60)).padStart(2,'0')}:${String(mins%60).padStart(2,'0')}`;
 const chosenDate=date||display?.csvDate||'';const chosenTime=time||originalTime;
 const start=zone&&chosenDate?zonedTimeToUtc(chosenDate,chosenTime,zone):null;
 const end=start?new Date(start.getTime()+new Date(booking.end_time).getTime()-new Date(booking.start_time).getTime()):null;
 const save=useMutation({mutationFn:async()=>{
  if(!start||!zone)throw new Error('Centre timezone is unavailable');
  const {data,error}=await supabase.functions.invoke('calendar-sync',{body:{action:'correct_booking_date',booking_id:booking.id,start_time:start.toISOString(),expected_start:booking.start_time,expected_end:booking.end_time,reason:reason.trim()}});
  if(error)throw error;if(data?.error)throw new Error(data.error);if(!data?.success)throw new Error('Correction was not confirmed');return data;
 },onSuccess:async(data)=>{for(const key of ['bookings','all_bookings','bay_day_schedule','available_slots','member360','admin_all_users','coaching_sessions','my_bookings','booking-date-history'])await qc.invalidateQueries({queryKey:[key]});toast({title:'Booking date updated',description:data.calendar_warning||'Duration, charges and hours balance are unchanged.'});onClose()},onError:e=>toast({title:'Unable to update booking',description:e.message,variant:'destructive'})});
 return <Dialog open onOpenChange={o=>{if(!o&&!save.isPending)onClose()}}><DialogContent><DialogHeader><DialogTitle>Edit booking date and time</DialogTitle><DialogDescription>Correct the existing booking, including a session already attended. Duration, invoices and hours balance stay unchanged.</DialogDescription></DialogHeader>
 {config.isLoading&&<p>Loading centre timezone…</p>}{config.error&&<p role="alert">Unable to load centre timezone. <Button variant="link" onClick={()=>config.refetch()}>Retry</Button></p>}
 {display&&<p className="text-sm">Currently: {display.date} · {display.timeRange} · {zone}</p>}
 <div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="correction-date">New booking date</Label><Input id="correction-date" type="date" value={chosenDate} onChange={e=>setDate(e.target.value)} disabled={!zone||save.isPending}/></div><div><Label htmlFor="correction-time">New start time</Label><Input id="correction-time" type="time" value={chosenTime} onChange={e=>setTime(e.target.value)} disabled={!zone||save.isPending}/></div></div>
 {start&&end&&zone&&<p className="text-sm">New slot: {bookingTimeDisplay(start.toISOString(),end.toISOString(),zone).date} · {bookingTimeDisplay(start.toISOString(),end.toISOString(),zone).timeRange}</p>}
 {history.data && history.data.length>0 && <div className="space-y-2 rounded-md border p-3"><h3 className="text-sm font-medium">Recent corrections</h3>{history.data.map(h=><p key={h.created_at} className="text-xs break-words">{zone ? bookingTimeDisplay(h.old_start,h.old_start,zone).date : h.old_start} → {zone ? bookingTimeDisplay(h.new_start,h.new_start,zone).date : h.new_start} · {h.reason}</p>)}<Button size="sm" variant="outline" disabled={retry.isPending} onClick={()=>retry.mutate()}>Retry calendar update</Button></div>}
 <Label htmlFor="correction-reason">Reason for correction</Label><Textarea id="correction-reason" maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} placeholder="For example: customer attended yesterday; wrong date selected"/>
 <div className="flex justify-end gap-2"><Button variant="outline" disabled={save.isPending} onClick={onClose}>Cancel</Button><Button disabled={!zone||!chosenDate||!chosenTime||!reason.trim()||save.isPending} onClick={()=>save.mutate()}>{save.isPending?'Saving…':'Save date and time'}</Button></div>
 </DialogContent></Dialog>;
}
