'use client';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { sha256 } from 'js-sha256';
import { CASES, RULES, USERS, type Case, type Role, type Rule } from './data';
import type { Evidence } from './engine';
export type CaseState = Partial<Case> & { evidence?: Evidence; risked?: boolean; attested?: boolean; packet?: string; signed?: string; ref?: string; due?: number | null; dueRule?: string; appeal?: string; appealSent?: boolean; manual?: Record<string, boolean> };
export type Log = { n: number; at: number; actor: string; role: Role; action: string; entity: string; before: string; after: string; engine: string; prev: string; hash: string };
type S = { role: Role; ai: boolean; tone: string; cases: Record<string, CaseState>; rules: Rule[]; ruleHistory: Rule[]; log: Log[]; runs: { at: number; agent: string; entity: string; engine: string; ms: number; ok: boolean }[]; feedback: { id: string; text: string; state: string }[]; corrections: string[]; sent: string[]; toured: boolean; evalRun?: { at: number; pass: number; total: number } };
const h = (l: Omit<Log, 'hash'>) => sha256(JSON.stringify([l.n, l.at, l.actor, l.role, l.action, l.entity, l.before, l.after, l.engine, l.prev]));
const fresh = (): S => ({ role: 'coordinator', ai: true, tone: 'Direct', cases: {}, rules: RULES, ruleHistory: [], log: [], runs: [], feedback: [], corrections: [], sent: [], toured: false });
const KEY = 'anumati-v1';
const Ctx = createContext<any>(null);
export const verifyChain = (log: Log[]) => log.every((l, i) => { const { hash, ...x } = l; return hash === h(x) && l.prev === (i ? log[i - 1].hash : 'start'); });
export function Store({ children }: { children: ReactNode }) {
  const [s, set] = useState<S>(fresh); const [ready, setReady] = useState(false); const [now, setNow] = useState(0);
  useEffect(() => { try { const x = localStorage.getItem(KEY); if (x) set({ ...fresh(), ...JSON.parse(x) }); } catch {} setNow(Date.now()); setReady(true); const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t); }, []);
  useEffect(() => { if (ready) try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }, [s, ready]);
  const api = useMemo(() => {
    const actor = (r: Role) => USERS.find((u) => u.role === r)!.name;
    const add = (o: S, action: string, entity: string, before = '', after = '', engine = 'Person'): S => { const p = o.log.at(-1); const x = { n: (p?.n || 0) + 1, at: Date.now(), actor: actor(o.role), role: o.role, action, entity, before, after, engine, prev: p?.hash || 'start' }; return { ...o, log: [...o.log, { ...x, hash: h(x) }] }; };
    return { log: (a: string, e: string, b?: string, c?: string, g?: string) => set((o) => add(o, a, e, b, c, g)),
      patch: (x: Partial<S>, a?: string, e = 'settings', b = '', c = '') => set((o) => { const n = { ...o, ...x }; return a ? add(n, a, e, b, c) : n; }),
      patchCase: (id: string, x: CaseState, a?: string, b = '', c = '', g?: string) => set((o) => { const n = { ...o, cases: { ...o.cases, [id]: { ...o.cases[id], ...x } } }; return a ? add(n, a, id, b, c, g) : n; }),
      run: (agent: string, entity: string, engine: string, ms: number, ok = true) => set((o) => ({ ...o, runs: [...o.runs, { at: Date.now(), agent, entity, engine, ms, ok }].slice(-200) })),
      reset: () => set({ ...fresh(), toured: true }) };
  }, []);
  const cases = useMemo(() => CASES.map((c) => ({ ...c, ...s.cases[c.id] })) as (Case & CaseState)[], [s.cases]);
  return <Ctx.Provider value={{ s, ready, now, cases, user: USERS.find((u) => u.role === s.role), ...api }}>{children}</Ctx.Provider>;
}
export type StoreApi = { s: S; ready: boolean; now: number; cases: (Case & CaseState)[]; user: (typeof USERS)[number]; log: (a: string, e: string, b?: string, c?: string, g?: string) => void; patch: (x: Partial<S>, a?: string, e?: string, b?: string, c?: string) => void; patchCase: (id: string, x: CaseState, a?: string, b?: string, c?: string, g?: string) => void; run: (agent: string, entity: string, engine: string, ms: number, ok?: boolean) => void; reset: () => void };
export const useStore = () => useContext(Ctx) as StoreApi;
