import CaseView from '@/components/CaseView';import { CASES } from '@/lib/data';import { notFound } from 'next/navigation';
export default async function P({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{tab?:string}>}){const {id}=await params;const {tab}=await searchParams;if(!CASES.some(c=>c.id===id))notFound();return <CaseView key={id} id={id} initial={tab||'Proof'}/>}
