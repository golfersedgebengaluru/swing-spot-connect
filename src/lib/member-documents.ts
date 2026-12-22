const allowed=new Set(['application/pdf','image/jpeg','image/png','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
export function validateMemberDocument(file:{type:string;size:number}) {
 if(!allowed.has(file.type))throw new Error('Choose a PDF, JPG, PNG or Word document');
 if(file.size<=0||file.size>20*1024*1024)throw new Error('Choose a non-empty file no larger than 20 MB');
}
export function documentDisplayName(name:string){return name.includes('__')?name.substring(name.indexOf('__')+2):name}
