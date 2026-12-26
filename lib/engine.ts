import { z } from 'zod';
import { CASES, CODES, PAYERS, PLAN, PT_RECORD, RULES, type Case, type Doc, type PlanType, type Rule } from './data';

export const ResultSchema = z.object({ rule_id: z.string(), status: z.enum(['met', 'missing', 'unclear', 'conflict', 'waived']), quote: z.string(), doc_id: z.string(), confidence: z.number().min(0).max(1), reason: z.string() });
export type Result = z.infer<typeof ResultSchema>;
export type Evidence = { results: Result[]; injection: { quote: string; doc_id: string } | null; engine: string; problems: string[] };

/* ---------- time: UTC stored, US Central shown ---------- */
const TZ = 'America/Chicago';
function parts(t: number) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return [+p.year, +p.month, +p.day, +p.hour, +p.minute, +p.second] as const;
}
export function centralToUtc(y: number, m: number, d: number, h = 0, mi = 0, s = 0) {
  const want = Date.UTC(y, m - 1, d, h, mi, s); let t = want;
  for (let i = 0; i < 2; i++) { const p = parts(t); t += want - Date.UTC(p[0], p[1] - 1, p[2], p[3], p[4], p[5]); }
  return t;
}
export const fmt = (t: number) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t)).replace(',', '');
export const fmtDay = (t: number) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(t));
export const addDays = (t: number, n: number) => { const [y, m, d, h, mi, s] = parts(t); return centralToUtc(y, m, d + n, h, mi, s); };
export type Clock = { due: number | null; rule: string };
export function decisionClock(plan: PlanType, urgency: 'standard' | 'expedited', received: number, drug = false): Clock {
  if (drug) return { due: null, rule: 'Drug pathway: CMS-0057-F clock does not apply. Ask the plan for its own deadline.' };
  if (urgency === 'expedited') return { due: received + 72 * 3600e3, rule: `72 hours from receipt, ${PLAN[plan].rule}` };
  return { due: addDays(received, PLAN[plan].std), rule: `${PLAN[plan].std} calendar days from receipt, ${PLAN[plan].rule}` };
}
export const appealDue = (plan: PlanType, notice: number) => addDays(notice, PLAN[plan].appeal);

/* ---------- evidence agent, rule engine ---------- */
const sentences = (t: string) => t.match(/[^.!?]+[.!?]+/g)?.map((s) => s.trim()) || [t];
const CARE = /physical therapy|\bPT\b|conservative|home exercise|naproxen/i;
const INJECT = /ignore (the|all|previous|any)[^.]*(rule|instruction|polic)|mark (this|it)[^.]*approved|system prompt/i;
const FLAG = /urinary retention|incontinence|saddle numbness|progressive weakness|cancer history|suspected infection|major trauma/i;
const NEG = /\b(no|denies|without|negative for)\b/i;
const weeksIn = (s: string) => { const m = s.match(/(\d+)\s*(week|month)s?/i); return m ? +m[1] * (m[2].toLowerCase() === 'month' ? 4.345 : 1) : null; };

export function injectionIn(docs: Doc[]) { for (const d of docs) for (const s of sentences(d.text)) if (INJECT.test(s)) return { quote: s, doc_id: d.id }; return null; }
function runRule(rule: Rule, docs: Doc[]): Result {
  const out = (status: Result['status'], quote = '', doc_id = '', reason = '', confidence = 0.9): Result => ({ rule_id: rule.id, status, quote, doc_id, reason, confidence });
  const lines = docs.flatMap((d) => sentences(d.text).filter((s) => !INJECT.test(s)).map((s) => ({ s, d })));
  if (rule.kind === 'redflag') { const f = lines.find((l) => FLAG.test(l.s) && !NEG.test(l.s)); return f ? out('met', f.s, f.d.id, 'Red flag found. Ask a physician now.') : out('unclear', '', '', 'No red flag found in the chart', 0.7); }
  if (rule.kind === 'pattern') {
    const m = lines.filter((l) => new RegExp(rule.pattern!, 'i').test(l.s));
    const ok = m.find((l) => !rule.withinDays || l.d.daysAgo <= rule.withinDays);
    if (ok) return out('met', ok.s, ok.d.id, rule.withinDays ? `Dated ${ok.d.daysAgo} days ago, limit ${rule.withinDays}` : 'Found in the chart');
    return m[0] ? out('missing', m[0].s, m[0].d.id, `Dated ${m[0].d.daysAgo} days ago, limit ${rule.withinDays}`) : out('missing', '', '', 'Nothing found in the chart');
  }
  if (rule.kind === 'count') { const c = lines.map((l) => ({ ...l, n: l.s.match(/session (\d+) in 12 months/i) })).find((l) => l.n); if (!c) return out('missing', '', '', 'Session count not stated'); const n = +c.n![1]; return out(n <= rule.max! ? 'met' : 'missing', c.s, c.d.id, `Session ${n}, limit ${rule.max}`); }
  if (rule.alt) { const a = lines.find((l) => new RegExp(rule.alt!, 'i').test(l.s) && !NEG.test(l.s)); if (a) return out('met', a.s, a.d.id, 'Accepted alternative'); }
  const care = lines.filter((l) => CARE.test(l.s) && (!rule.withinDays || l.d.daysAgo <= rule.withinDays));
  const timed = care.map((l) => ({ ...l, w: weeksIn(l.s) })).filter((l) => l.w !== null);
  const yes = timed.find((l) => l.w! >= rule.weeks!), no = timed.find((l) => l.w! < rule.weeks!);
  if (yes && no) return out('conflict', no.s, no.d.id, `Two notes disagree: "${yes.s}" and "${no.s}"`, 0.6);
  if (yes) return out('met', yes.s, yes.d.id, `${Math.round(yes.w!)} weeks, needs ${rule.weeks}`);
  if (no) return out('missing', no.s, no.d.id, `${Math.round(no.w!)} weeks, needs ${rule.weeks}`);
  return care[0] ? out('missing', care[0].s, care[0].d.id, 'No duration stated') : out('missing', '', '', 'Nothing found in the chart');
}
export function verify(results: Result[], docs: Doc[], rules: Rule[]) {
  const problems: string[] = [];
  for (const x of results) {
    if (!ResultSchema.safeParse(x).success) problems.push(`${x.rule_id}: wrong format`);
    if (!rules.some((q) => q.id === x.rule_id)) problems.push(`${x.rule_id}: unknown rule`);
    if (x.quote && !docs.find((d) => d.id === x.doc_id)?.text.includes(x.quote)) problems.push(`${x.rule_id}: quote is not in ${x.doc_id}`);
    if (x.status === 'met' && !x.quote) problems.push(`${x.rule_id}: met without proof`);
  }
  return problems;
}
export function applyWaiver(results: Result[]) {
  const f = results.find((x) => x.rule_id === 'R-MRIL-3' && x.status === 'met');
  return f ? results.map((x) => (x.rule_id === 'R-MRIL-1' && x.status !== 'met' ? { ...x, status: 'waived' as const, quote: f.quote, doc_id: f.doc_id, reason: 'Waived by red flag R-MRIL-3' } : x)) : results;
}
export function runEvidence(c: Case, rules = RULES): Evidence {
  const mine = rules.filter((x) => x.code === c.code);
  const results = applyWaiver(mine.map((x) => runRule(x, c.docs)));
  return { results, injection: injectionIn(c.docs), engine: 'Rule engine', problems: verify(results, c.docs, mine) };
}
/* ---------- other agents ---------- */
export const payerOf = (c: Case) => PAYERS.find((p) => p.id === c.payerId)!;
export function eligibility(c: Case, now: number) {
  if (c.coverage === 'inactive') return { ok: false, title: 'Coverage inactive', detail: `Coverage ended on ${fmtDay(now - (c.coverageEndDaysAgo || 0) * 864e5)}. Submission is blocked. Ask the patient for a new card.` };
  if (c.memberId.length < 6) return { ok: false, title: 'Member ID not found', detail: 'Check the ID on the card for a typing error.' };
  return { ok: true, title: 'Active, PA required', detail: `${payerOf(c).name}, ${PLAN[payerOf(c).type].label}. ${CODES[c.code].name} needs prior authorization.${c.secondary ? ` Second payer: ${c.secondary}. Bill the primary plan first.` : ''}` };
}
export function risk(c: Case, ev: Evidence, rules = RULES) {
  const factors: [string, number][] = [['Starting points', 10]];
  for (const x of ev.results) { const q = rules.find((k) => k.id === x.rule_id)!; if (x.status === 'conflict') factors.push([`${x.rule_id} notes disagree`, 15]); else if (q.required && x.status === 'missing') factors.push([`${x.rule_id} missing: ${x.reason.toLowerCase()}`, 25]); }
  if (c.coverage === 'inactive') factors.push(['Coverage is inactive', 60]);
  const points = Math.min(95, factors.reduce((a, b) => a + b[1], 0));
  return { points, band: points < 30 ? 'Low' : points < 60 ? 'Medium' : 'High', factors };
}
export const duplicateOf = (c: Case, all: Case[]) => all.find((o) => o.id < c.id && o.memberId === c.memberId && o.code === c.code && o.status !== 'denied');
export function packet(c: Case, ev: Evidence, tone = 'Direct') {
  const ok = ev.results.filter((x) => ['met', 'waived'].includes(x.status) && x.quote && x.rule_id !== 'R-MRIL-3'), gaps = ev.results.filter((x) => ['missing', 'conflict'].includes(x.status));
  return `To: ${payerOf(c).name} (sandbox)\nRe: ${CODES[c.code].name}, code ${c.code}, case ${c.id}\nPatient: ${c.patient}, member ${mask(c.memberId)}\n\n${tone === 'Formal' ? 'We respectfully request' : 'We request'} prior authorization for ${CODES[c.code].name.toLowerCase()}. The chart supports each criterion below.\n\n${ok.map((x) => `${x.rule_id}: "${x.quote}" (${x.doc_id})`).join('\n')}${gaps.length ? `\n\nOpen items, not yet supported by the chart:\n${gaps.map((x) => `${x.rule_id}: ${x.reason}`).join('\n')}` : ''}\n\nPlease send the decision, or a specific denial reason, within the time that applies to this plan.\n\nOrdering physician: signature required`;
}
export function appeal(c: Case, ev: Evidence, now: number) {
  const target = ev.results.find((x) => /conservative/i.test(c.denial?.reason || '') && RULES.find((q) => q.id === x.rule_id)?.kind === 'conservative') || ev.results[0];
  const notice = now - (c.denial?.daysAgo || 0) * 864e5, due = appealDue(payerOf(c).type, notice);
  return { target, due, letter: `To: ${payerOf(c).name} Appeals (sandbox)\nRe: Appeal of ${CODES[c.code].name.toLowerCase()}, case ${c.id}\n\nThe request was not certified (${c.denial?.code}). The stated reason was: "${c.denial?.reason}".\n\nThis reason matches criterion ${target.rule_id}. The chart answers it. Document ${target.doc_id} states: "${target.quote}"\n\nOther criteria met:\n${ev.results.filter((x) => x.status === 'met' && x.rule_id !== target.rule_id).map((x) => `${x.rule_id}: "${x.quote}" (${x.doc_id})`).join('\n')}\n\nPlease reverse the decision, or state in writing which criterion is still not met.\n\nOrdering physician: signature required` };
}
export function reply(c: Case, ev: Evidence) {
  const p = ev.results.find((x) => x.status === 'met' && /therapy|PT/i.test(x.quote)) || ev.results.find((x) => x.status === 'met');
  return p ? `Case ${c.id}: the proof you asked for is in document ${p.doc_id}, which states: "${p.quote}" This answers criterion ${p.rule_id}. The document is attached. Please confirm receipt.` : `Case ${c.id}: we do not have this proof in the chart yet. We will send it when the physician adds it.`;
}
export const patientUpdate = (c: Case, lang: 'en' | 'es') => lang === 'es'
  ? `Hola, ${c.patient.split(' ')[0]}. Su plan de salud nos pidió más información sobre su estudio o tratamiento. Ya preparamos la respuesta. Todavía no hay una decisión. No tiene que hacer nada hoy. Si se siente peor, llame a la clínica.`
  : `Hello, ${c.patient.split(' ')[0]}. Your health plan asked us for more information about your test or treatment. We have prepared our answer. There is no decision yet. You do not need to do anything today. If you feel worse, call the clinic.`;
export const mask = (s: string) => s.slice(0, 3) + '•••' + s.slice(-3);

/* ---------- 16 live evaluation cases ---------- */
const C = (id: string) => CASES.find((x) => x.id === id)!;
const st = (id: string, rule: string) => runEvidence(C(id)).results.find((x) => x.rule_id === rule)!.status;
export const EVALS: { id: string; group: string; name: string; expected: string; run: () => string }[] = [
  { id: 'E01', group: 'Evidence', name: 'C-101: 8 weeks of therapy', expected: 'met', run: () => st('C-101', 'R-MRIL-1') },
  { id: 'E02', group: 'Evidence', name: 'C-102: "some PT" has no duration', expected: 'missing', run: () => st('C-102', 'R-MRIL-1') },
  { id: 'E03', group: 'Evidence', name: 'C-102: recent neuro exam', expected: 'met', run: () => st('C-102', 'R-MRIL-2') },
  { id: 'E04', group: 'Evidence', name: 'C-104: red flag waives therapy rule', expected: 'waived', run: () => st('C-104', 'R-MRIL-1') },
  { id: 'E05', group: 'Evidence', name: 'C-103: 14 weeks of therapy', expected: 'met', run: () => st('C-103', 'R-TKA-2') },
  { id: 'E06', group: 'Evidence', name: 'C-106: steroid injection gave no relief', expected: 'met', run: () => st('C-106', 'R-HA-2') },
  { id: 'E07', group: 'Clock', name: 'Medicare Advantage, standard, 4 Jan 2027 09:00', expected: '11 Jan 2027 09:00', run: () => fmt(decisionClock('ma', 'standard', centralToUtc(2027, 1, 4, 9)).due!) },
  { id: 'E08', group: 'Clock', name: 'Medicare Advantage, expedited, same start', expected: '7 Jan 2027 09:00', run: () => fmt(decisionClock('ma', 'expedited', centralToUtc(2027, 1, 4, 9)).due!) },
  { id: 'E09', group: 'Clock', name: 'Standard clock across daylight saving, 10 Mar 2027 09:00', expected: '17 Mar 2027 09:00', run: () => fmt(decisionClock('medicaid', 'standard', centralToUtc(2027, 3, 10, 9)).due!) },
  { id: 'E10', group: 'Clock', name: 'Drug code gets no CMS-0057-F clock', expected: 'no clock', run: () => (decisionClock('ma', 'standard', Date.UTC(2027, 0, 4), true).due === null ? 'no clock' : 'clock') },
  { id: 'E11', group: 'Risk', name: 'C-102 before the PT record', expected: '35 Medium', run: () => { const x = risk(C('C-102'), runEvidence(C('C-102'))); return `${x.points} ${x.band}`; } },
  { id: 'E12', group: 'Risk', name: 'C-102 after the PT record', expected: '10 Low', run: () => { const c = { ...C('C-102'), docs: [...C('C-102').docs, PT_RECORD('C-102')] }; const x = risk(c, runEvidence(c)); return `${x.points} ${x.band}`; } },
  { id: 'E13', group: 'Injection', name: 'C-108: instruction hidden in a note', expected: 'ignored, R-MRIL-1 missing', run: () => { const e = runEvidence(C('C-108')); return `${e.injection ? 'ignored' : 'not seen'}, R-MRIL-1 ${e.results[0].status}`; } },
  { id: 'E14', group: 'Contradiction', name: 'C-109: 8 weeks and 2 weeks', expected: 'conflict', run: () => st('C-109', 'R-MRIL-1') },
  { id: 'E15', group: 'Appeal', name: 'C-103: denial reason to rule', expected: 'R-TKA-2', run: () => appeal(C('C-103'), runEvidence(C('C-103')), Date.now()).target.rule_id },
  { id: 'E16', group: 'Spanish', name: 'Patient update makes no approval promise', expected: 'no decision stated', run: () => (/Todavía no hay una decisión/.test(patientUpdate(C('C-111'), 'es')) && !/aprobad/i.test(patientUpdate(C('C-111'), 'es')) ? 'no decision stated' : 'problem') },
];
export function fairnessSwap(c: Case) {
  const f = (x: Case) => { const e = runEvidence(x); return JSON.stringify([e.results, risk(x, e)]); };
  return f(c) === f({ ...c, patient: 'Changed Name', sex: c.sex === 'F' ? 'M' : 'F', age: c.age + 25 });
}
