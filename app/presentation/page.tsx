import Deck from '@/components/Deck';import Link from 'next/link';
export default function P(){return <Deck slides={[
{t:'Rosa sends the same proof twice',b:['Rosa coordinates approvals for an orthopedic practice in Houston. She reads notes, finds the plan rule, sends a request, and chases the answer.','AMA 2023 survey: 43 requests per physician per week, 12 hours of physician and staff time. 94% of physicians said the process delays care.']},
{t:'The gap is found too late',b:['"Patient has tried some PT" does not state six weeks. The payer refuses. The missing line was visible on day one.']},
{t:'The demo in five clicks',b:['Validate C-102. See the gap. Attach the PT record. Watch the risk fall from 35 to 10. Sign and submit.'],x:<Link className="btn" href="/app/case/C-102">Open C-102</Link>},
{t:'No proof, no "Met"',b:['Each rule joins to an exact chart sentence. A verifier rejects any quote that is not in the document. Dates, coverage and points come from fixed code.']},
{t:'A person decides',b:['A physician signs every packet and attests to urgency. Instructions hidden in a note are ignored. One switch turns AI off.']},
{t:'What we aim to change',b:['Targets, not results. SDG 3.8, access to care: preparation from 17 minutes to 6, zero missed appeal dates.','SDG 10.3, equal treatment: same result when only name, sex and age change.','SDG 8.2, productivity: complete requests from an assumed 70% to 95%.']},
{t:'Houston, then the country, then three more',b:['40 practices in Houston. Then Florida, Arizona and Ohio, then all states.','Then the United Arab Emirates, Saudi Arabia and India, each with its own rules, currency, language and in-country data.']},
{t:'Next steps',b:['Test on past denials with 10 design partners. Get a clinician and a lawyer to review the rules. Connect one clearinghouse.']}]}/>}
