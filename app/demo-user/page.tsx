'use client';
import { useEffect } from 'react';import { useRouter } from 'next/navigation';import Link from 'next/link';import { useStore } from '@/lib/store';
export default function P(){const {ready,patch}=useStore();const r=useRouter();useEffect(()=>{if(ready){patch({role:'coordinator'},'Demo entry','session','','coordinator');r.replace('/app')}},[ready]);return <><h1>Opening the demo</h1><p>You are entering as Rosa Medina, coordinator. No account is needed.</p><Link className="btn" href="/app">Continue</Link></>}
