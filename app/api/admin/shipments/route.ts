import {NextRequest,NextResponse} from 'next/server';
import {isAdminAuthed} from '@/lib/admin-auth';
import {createAdminClient} from '@/lib/supabase/admin';
import {parseAdminSearch,contactPhones,contactsForPhone,type SalesContact} from '@/lib/admin-shipment-search';
export const runtime='nodejs';
export const maxDuration=60;
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:NextRequest){
 if(!isAdminAuthed(request.cookies.get('admin_auth')?.value))return json({ok:false,error:'관리자 로그인이 필요합니다.'},401);
 let search:ReturnType<typeof parseAdminSearch>;
 try{search=parseAdminSearch(await request.json());}catch(e){return json({ok:false,error:e instanceof Error?e.message:'검색어를 확인해 주세요.'},400);}
 try{
  let contacts:SalesContact[]=[],truncated=false,updatedAt='',warning='';
  try{
   const secret=process.env.DELIVERY_CUSTOMER_LOOKUP_SECRET;
   if(!secret)throw Error('판매시트 닉네임 연결 설정이 필요합니다. 번호 조회는 사용할 수 있습니다.');
   const response=await fetch('https://hardy-logistics-center.vercel.app/api/integrations/delivery-customers',{method:'POST',headers:{Authorization:`Bearer ${secret}`,'Content-Type':'application/json'},body:JSON.stringify(search),cache:'no-store',signal:AbortSignal.timeout(45000)});
   if(!response.ok)throw Error('판매시트 닉네임 연결을 확인하지 못했습니다. 잠시 후 다시 조회해 주세요.');
   const data=await response.json();if(!data.ok||!Array.isArray(data.contacts))throw Error('판매시트 검색 결과를 확인하지 못했습니다.');
   contacts=data.contacts;truncated=data.truncated===true;updatedAt=data.updatedAt||'';
  }catch(e){if(search.mode==='nickname')return json({ok:false,error:e instanceof Error?e.message:'판매시트 연결 실패'},503);warning='판매시트 닉네임 연결을 확인하지 못해 번호 기준 배송 결과만 표시합니다.';}
  const phones=search.mode==='phone'?[search.query]:contactPhones(contacts);
  if(!phones.length)return json({ok:true,shipments:[],contacts,truncated,updatedAt,warning});
  const since=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
  const {data,error}=await createAdminClient().from('shipments').select('id,shipped_date,tracking_number,recipient_name,phone_normalized,item_name,customs_status').in('phone_normalized',phones).gte('shipped_date',since).order('shipped_date',{ascending:false}).order('id',{ascending:false}).limit(301);
  if(error)throw Error('배송 기록을 조회하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  const shipments=(data||[]).slice(0,300).map(s=>({...s,customers:contactsForPhone(contacts,s.phone_normalized)}));
  return json({ok:true,shipments,contacts,truncated:truncated||(data||[]).length>300,updatedAt,warning});
 }catch{return json({ok:false,error:'배송 기록을 조회하지 못했습니다. 잠시 후 다시 시도해 주세요.'},503);}
}
