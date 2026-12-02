export type SalesContact={nickname:string;phone:string;channel:string};
export function parseAdminSearch(body:unknown):{mode:'phone'|'nickname';query:string}{
 if(!body||typeof body!=='object')throw Error('검색어를 입력해 주세요.');
 const {mode,query}=body as Record<string,unknown>;
 if((mode!=='phone'&&mode!=='nickname')||typeof query!=='string')throw Error('검색 방식을 확인해 주세요.');
 const value=mode==='phone'?query.replace(/\D/g,''):query.trim();
 if(!value||value.length>80)throw Error('검색어는 1~80자로 입력해 주세요.');
 if(mode==='phone'&&!/^01\d{8,9}$/.test(value))throw Error('휴대폰번호 전체를 입력해 주세요.');
 return {mode,query:value};
}
export function contactPhones(contacts:SalesContact[]){return [...new Set(contacts.map(c=>c.phone).filter(p=>/^01\d{8,9}$/.test(p)))];}
export function contactsForPhone(contacts:SalesContact[],phone:string){return contacts.filter(c=>c.phone===phone);}
