import {it,expect} from 'vitest';
import {validateMemberDocument,documentDisplayName} from '../member-documents';
it('accepts a PDF or Word document within the 20 MB limit',()=>{expect(()=>validateMemberDocument({type:'application/pdf',size:20*1024*1024})).not.toThrow();expect(()=>validateMemberDocument({type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',size:100})).not.toThrow()});
it('rejects executables, empty and oversized files',()=>{expect(()=>validateMemberDocument({type:'text/html',size:100})).toThrow();expect(()=>validateMemberDocument({type:'application/pdf',size:0})).toThrow();expect(()=>validateMemberDocument({type:'application/pdf',size:20*1024*1024+1})).toThrow()});
it('preserves the original download filename',()=>{expect(documentDisplayName('random__Agreement.pdf')).toBe('Agreement.pdf');expect(documentDisplayName('Legacy.pdf')).toBe('Legacy.pdf')});
