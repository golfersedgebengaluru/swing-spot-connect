import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { validateMemberDocument, documentDisplayName } from '@/lib/member-documents';

export function MemberDocumentsCard({profileId}:{profileId:string}) {
 const input=useRef<HTMLInputElement>(null); const [busy,setBusy]=useState(false); const {toast}=useToast(); const qc=useQueryClient();
 const docs=useQuery({queryKey:['member-documents',profileId],queryFn:async()=>{
   const files=[]; let offset=0;
   for(;;){const {data,error}=await supabase.storage.from('member-documents').list(profileId,{limit:100,offset,sortBy:{column:'name',order:'asc'}});if(error)throw error;if(!data?.length)break;files.push(...data.filter(f=>f.id));offset+=data.length;}
   return files;
 }});
 const fail=(e:unknown)=>toast({title:'Document unavailable',description:e instanceof Error?e.message:String(e),variant:'destructive'});
 const upload=async(file?:File)=>{
   if(!file)return;setBusy(true);
   try{validateMemberDocument(file);const name=`${crypto.randomUUID()}__${file.name.replace(/[^a-zA-Z0-9._ ()-]/g,'_')}`;
     const {error}=await supabase.storage.from('member-documents').upload(`${profileId}/${name}`,file,{contentType:file.type,upsert:false});if(error)throw error;
     await qc.invalidateQueries({queryKey:['member-documents',profileId]});toast({title:'Document uploaded'});
   }catch(e){fail(e)}finally{setBusy(false);if(input.current)input.current.value=''}
 };
 const open=async(name:string,download:boolean)=>{
   const tab=download?null:window.open('','_blank');setBusy(true);
   try{const {data,error}=await supabase.storage.from('member-documents').createSignedUrl(`${profileId}/${name}`,60,download?{download:documentDisplayName(name)}:undefined);if(error||!data)throw error||new Error('Please retry');
     if(download)window.location.assign(data.signedUrl);else if(tab){tab.opener=null;tab.location.href=data.signedUrl}else throw new Error('Allow a new tab to view this document');
   }catch(e){tab?.close();fail(e)}finally{setBusy(false)}
 };
 return <Card><CardHeader><CardTitle>Documents</CardTitle></CardHeader><CardContent className="space-y-3">
   <p className="text-sm text-muted-foreground">Private documents for authorized staff. PDF, JPG, PNG or Word, up to 20 MB each.</p>
   <Input ref={input} type="file" aria-label="Upload member document" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" disabled={busy} onChange={e=>upload(e.target.files?.[0])}/>
   {docs.isLoading&&<p>Loading documents…</p>}{docs.error&&<div role="alert">Unable to load documents. <Button variant="link" onClick={()=>docs.refetch()}>Retry</Button></div>}
   {docs.data?.length===0&&<p className="text-sm text-muted-foreground">No documents uploaded yet.</p>}
   {docs.data?.map(f=><div key={f.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"><div className="min-w-0 flex-1"><p className="break-words text-sm">{documentDisplayName(f.name)}</p><p className="text-xs text-muted-foreground">Uploaded {new Date(f.created_at).toLocaleDateString()}</p></div><div className="flex gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={()=>open(f.name,false)}>View</Button><Button size="sm" variant="outline" disabled={busy} onClick={()=>open(f.name,true)}>Download</Button></div></div>)}
 </CardContent></Card>;
}
