import '@fontsource/atkinson-hyperlegible/400.css';import '@fontsource/atkinson-hyperlegible/700.css';import '@fontsource/ibm-plex-mono/400.css';import './globals.css';
import { Shell } from '@/components/Shell';
export const metadata={title:'Anumati: prior authorization copilot',description:'Find missing proof before the payer does. Demo with synthetic data.'};
export default function L({children}:{children:React.ReactNode}){return <html lang="en"><body><Shell>{children}</Shell></body></html>}
