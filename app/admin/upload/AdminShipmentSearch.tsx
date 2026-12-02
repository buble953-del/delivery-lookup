'use client';
import {useState,type FormEvent} from 'react';
import type {SalesContact} from '@/lib/admin-shipment-search';
type Shipment={id:number;shipped_date:string;tracking_number:string;recipient_name:string|null;phone_normalized:string;item_name:string|null;customs_status:string|null;customers:SalesContact[]};
type Result={shipments:Shipment[];contacts:SalesContact[];truncated:boolean;updatedAt:string;warning:string};
const phone=(p:string)=>p.replace(/^(\d{3})(\d{3,4})(\d{4})$/,'$1-$2-$3');
export default function AdminShipmentSearch(){
 const [mode,setMode]=useState<'phone'|'nickname'>('phone'),[query,setQuery]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<Result|null>(null);
 async function search(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError('');setResult(null);try{const r=await fetch('/api/admin/shipments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode,query}),cache:'no-store'});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'배송조회에 실패했습니다.');setResult(d);}catch(e){setError(e instanceof Error?e.message:'조회에 실패했습니다.');}finally{setBusy(false);}}
 return <section aria-labelledby="shipment-search-title" className="my-8 rounded-2xl border border-gray-200 bg-gray-50 p-5">
  <h2 id="shipment-search-title" className="text-xl font-bold">관리자 배송조회</h2>
  <p className="mt-2 text-sm text-gray-700">전화번호 또는 판매시트 주문자명으로 조회합니다. 닉네임은 한 글자부터 검색할 수 있습니다.</p>
  <form onSubmit={search} className="mt-4 flex flex-wrap gap-2">
   <label className="sr-only" htmlFor="shipment-search-mode">검색 방식</label>
   <select id="shipment-search-mode" value={mode} disabled={busy} onChange={e=>{setMode(e.target.value as 'phone'|'nickname');setResult(null);setError('');}} className="rounded-xl border border-gray-300 bg-white px-3 py-3"><option value="phone">전화번호</option><option value="nickname">닉네임</option></select>
   <label className="sr-only" htmlFor="shipment-search-query">검색어</label>
   <input id="shipment-search-query" value={query} onChange={e=>setQuery(e.target.value)} disabled={busy} placeholder={mode==='phone'?'휴대폰번호 전체 입력':'판매시트 주문자명 일부 입력'} inputMode={mode==='phone'?'tel':'text'} maxLength={80} autoComplete="off" required className="min-w-0 flex-1 basis-48 rounded-xl border border-gray-300 bg-white px-3 py-3"/>
   <button disabled={busy} className="rounded-xl bg-black px-5 py-3 text-white disabled:opacity-50">{busy?'조회 중…':'조회'}</button>
  </form>
  <div aria-live="polite" className="mt-4">
   {error?<p role="alert" className="text-sm text-red-700">{error}</p>:null}
   {result?<>
    {result.warning?<p className="mb-3 text-sm text-amber-800">{result.warning}</p>:null}
    {result.contacts.length?<div className="mb-4 rounded-xl border border-gray-200 bg-white p-3"><h3 className="font-semibold">판매시트 주문자명 · 전화번호</h3><ul className="mt-2 max-h-60 space-y-2 overflow-y-auto">{result.contacts.map(c=><li key={JSON.stringify([c.nickname,c.phone,c.channel])} className="flex flex-wrap justify-between gap-2 text-sm"><span>{c.nickname} <span className="text-gray-500">({c.channel})</span></span><span>{phone(c.phone)}</span></li>)}</ul></div>:null}
    <p className="text-sm font-semibold">최근 30일 출고 기록 {result.shipments.length}건</p>
    {result.truncated?<p className="mt-2 text-sm text-amber-800">결과가 많아 일부만 표시했습니다. 닉네임을 더 입력하거나 전화번호로 조회해 주세요.</p>:null}
    {!result.shipments.length?<p className="mt-2 text-sm text-gray-700">{result.contacts.length?'연결된 번호는 있으나 최근 30일 출고 기록이 없습니다.':'일치하는 조회 결과가 없습니다.'}</p>:null}
    <ul className="mt-3 space-y-3">{result.shipments.map(s=><li key={s.id} className="rounded-xl border border-gray-200 bg-white p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{s.customers.map(c=>c.nickname).filter((v,i,a)=>a.indexOf(v)===i).join(' / ')||'주문자명 미연결'}</strong><span>{phone(s.phone_normalized)}</span></div><p className="mt-1 text-sm text-gray-600">수취인 {s.recipient_name||'미기록'} · 출고 {s.shipped_date}</p><p className="mt-2 break-all font-semibold">송장번호 {s.tracking_number}</p><p className="mt-1 text-sm">{s.item_name||'상품명 미기록'} · {s.customs_status==='到达'?'배송완료':s.customs_status||'상태 미기록'}</p><a href="https://track.shiptrack.co.kr" target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm underline">상세 배송조회 ↗</a></li>)}</ul>
   </>:null}
  </div>
 </section>;
}
