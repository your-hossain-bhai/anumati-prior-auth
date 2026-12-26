'use client';
import { useEffect } from 'react';import { useRouter } from 'next/navigation';import Link from 'next/link';import { useStore } from '@/lib/store';
export default function P(){const {ready,patch}=useStore();const r=useRouter();useEffect(()=>{if(ready){patch({role:'manager'},'Demo entry','session','','manager');r.replace('/admin')}},[ready]);return <><h1>Opening the demo</h1><p>You are entering as Denise Okafor, practice manager. No account is needed.</p><Link className="btn" href="/admin">Continue</Link></>}
