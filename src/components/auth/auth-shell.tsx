import type { ReactNode } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SubZeroLogo } from '@/components/ui/logo';

type AuthShellProps = {
  title: string;
  description: string;
  children: ReactNode;
};

const securityPoints = [
  {
    number: '01',
    title: 'Read-only Gmail OAuth scope',
    description: 'SubZero can scan messages, but cannot send, delete, or change your email.',
  },
  {
    number: '02',
    title: 'AES-256-GCM encrypted refresh tokens',
    description: 'Connected Gmail refresh tokens are encrypted before storage.',
  },
  {
    number: '03',
    title: 'Disconnect in one click; delete your data in Settings',
    description: 'Disconnect a Gmail account at any time, or permanently delete your account and its data from Settings.',
  },
];

function Brand() {
  return (
    <Link href="/" aria-label="SubZero home" className="inline-flex min-h-12 items-center gap-2.5 rounded-md text-[#F5F5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1EE3A8]">
      <SubZeroLogo className="h-8 w-8" />
      <span className="text-xl font-bold tracking-[-0.045em]">SubZero</span>
    </Link>
  );
}

export function AuthShell({ title, description, children }: AuthShellProps) {
  return (
    <main className="min-h-[100svh] w-full overflow-x-clip bg-[#0D0D0D] text-[#F5F5F0] lg:grid lg:grid-cols-12">
      <aside className="relative isolate hidden min-h-[100svh] overflow-hidden bg-[#0A0A0A] px-10 py-9 lg:col-span-6 lg:flex lg:flex-col lg:px-12 lg:py-10 xl:px-20">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(rgba(255,255,255,0.03)_0.8px,transparent_0.8px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_88%_76%_at_50%_26%,#000_18%,transparent_100%)]" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[620px] bg-[radial-gradient(ellipse_at_top,rgba(245,245,240,0.08),transparent_66%)]" />

        <Brand />

        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center py-16">
          <p className="mb-5 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-[#8E8E93]">Personal finance, clearly bounded</p>
          <h1 className="max-w-lg text-5xl font-semibold leading-[0.98] tracking-[-0.045em] text-[#F5F5F0] xl:text-[3.75rem]">
            your recurring ledger, in focus.
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-[#A7A7A1]">
            A considered view of what renews, what it costs, and what you choose to keep.
          </p>

          <section aria-labelledby="security-ledger-title" className="mt-10 rounded-2xl border border-[#262626] bg-[#141414] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 id="security-ledger-title" className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8E8E93]">Security ledger</h2>
              <span className="rounded-full border border-[#1EE3A8]/25 bg-[#1EE3A8]/[0.08] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-[#1EE3A8]">Your account, your call</span>
            </div>
            <ul className="space-y-4">
              {securityPoints.map((point) => (
                <li key={point.number} className="flex gap-3.5">
                  <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#262626] bg-[#1C1C1C] font-mono text-[10px] text-[#1EE3A8]">{point.number}</span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-medium leading-5 text-[#F5F5F0]">{point.title}</h3>
                    <p className="mt-1 text-xs leading-5 text-[#A7A7A1]">{point.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <p className="mt-6 text-xs leading-5 text-[#8E8E93]">Candidate receipt text is processed for extraction. See the <Link href="/privacy" className="text-[#F5F5F0] underline decoration-[#555] underline-offset-4 hover:decoration-[#1EE3A8]">privacy policy</Link> for details.</p>
        </div>

        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#68686B]">Recurring spend, in plain sight.</p>
      </aside>

      <section className="flex min-h-[100svh] flex-col bg-[#0D0D0D] px-4 pb-8 pt-3 sm:px-8 lg:col-span-6 lg:justify-center lg:px-10 lg:py-12 xl:px-16">
        <header className="mx-auto flex w-full max-w-md items-center justify-between lg:hidden">
          <Brand />
          <Link href="/privacy" className="inline-flex min-h-12 items-center rounded-md px-2 text-xs text-[#A7A7A1] underline decoration-[#555] underline-offset-4">Privacy</Link>
        </header>
        <div className="mx-auto mb-3 flex min-h-8 w-full max-w-md items-center justify-between gap-1 overflow-hidden whitespace-nowrap rounded-lg border border-[#262626] bg-[#141414] px-2.5 font-mono text-[8px] uppercase tracking-[0.06em] text-[#A7A7A1] sm:mb-6 sm:justify-center sm:gap-2 sm:text-[9px] lg:hidden">
          <span>Read-only Gmail</span><span aria-hidden="true" className="text-[#1EE3A8]">·</span>
          <span>Encrypted tokens</span><span aria-hidden="true" className="text-[#1EE3A8]">·</span>
          <span>Disconnect anytime</span>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 items-center py-2 lg:flex-none lg:py-0">
          <Card className="w-full border-[#262626] bg-[#141414] text-[#F5F5F0] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <CardHeader className="space-y-2 px-5 pb-4 pt-5 sm:px-8 sm:pt-8">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#8E8E93]">SubZero account</p>
              <CardTitle className="text-2xl font-semibold leading-tight tracking-[-0.04em] text-[#F5F5F0] sm:text-[1.75rem]">{title}</CardTitle>
              <CardDescription className="text-sm leading-6 text-[#A7A7A1]">{description}</CardDescription>
            </CardHeader>
            <CardContent className="px-5 pb-5 sm:px-8 sm:pb-8">{children}</CardContent>
          </Card>
        </div>
      </section>
    </main>
  );
}
