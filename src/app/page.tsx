import Link from 'next/link';
import type { Metadata } from 'next';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleHelp,
  Clock3,
  Inbox,
  LockKeyhole,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';
import { SubZeroLogo } from '@/components/ui/logo';
import { DashboardPreview } from './home-preview';
import styles from './home.module.css';

const pageDescription = 'Find likely subscriptions in Gmail receipts, review recurring costs, and see upcoming renewals in one place.';

export const metadata: Metadata = {
  title: { absolute: 'SubZero — Recurring spend, in plain sight' },
  description: pageDescription,
  openGraph: {
    title: 'SubZero — Recurring spend, in plain sight',
    description: pageDescription,
    type: 'website',
  },
  twitter: {
    title: 'SubZero — Recurring spend, in plain sight',
    description: pageDescription,
  },
};

function HomepageHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.navInner}>
        <Link className={styles.brand} href="/" aria-label="SubZero home">
          <SubZeroLogo className={styles.brandMark} />
          <span>SubZero</span>
        </Link>

        <nav className={styles.navLinks} aria-label="Main navigation">
          <a href="#clarity">How it works</a>
          <a href="#privacy">Privacy</a>
          <Link href="/pricing">Pricing</Link>
        </nav>

        <div className={styles.navActions}>
          <Link className={styles.loginLink} href="/login">Log in</Link>
          <Link className={styles.navCta} href="/register">
            Get started <ArrowUpRight aria-hidden="true" size={15} />
          </Link>
        </div>
      </div>
    </header>
  );
}

function FeatureCard({
  number,
  label,
  title,
  children,
  className = '',
}: {
  number: string;
  label: string;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <article className={`${styles.featureCard} ${className}`}>
      <div className={styles.featureMeta}><span>{number}</span><span>{label}</span></div>
      <h3>{title}</h3>
      {children}
    </article>
  );
}

function HomepageFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <div className={styles.footerBrand}>
          <Link className={styles.brand} href="/" aria-label="SubZero home">
            <SubZeroLogo className={styles.brandMark} />
            <span>SubZero</span>
          </Link>
          <p>Recurring spend, in plain sight.</p>
        </div>
        <nav aria-label="Footer navigation" className={styles.footerLinks}>
          <Link href="/pricing">Pricing</Link>
          <Link href="/docs">Help</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/contact">Contact</Link>
        </nav>
        <span className={styles.copyright}>© {new Date().getFullYear()} SubZero</span>
      </div>
    </footer>
  );
}

export default function LandingPage() {
  return (
    <div className={styles.page}>
      <a className={styles.skipLink} href="#main">Skip to content</a>
      <HomepageHeader />

      <main id="main">
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow}><span className={styles.eyebrowDot} /> PERSONAL FINANCE, CLEARLY BOUNDED</p>
              <h1 id="hero-title">Your recurring spend. <em>In plain sight.</em></h1>
              <p className={styles.heroDescription}>
                Find likely subscriptions in Gmail receipts. See recurring costs and upcoming renewals, then review every match before it joins your list.
              </p>
              <div className={styles.heroActions}>
                <Link className={styles.primaryButton} href="/register">
                  Audit my subscriptions <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <a className={styles.textButton} href="#clarity">
                  See how it works <ArrowDownRight size={17} aria-hidden="true" />
                </a>
              </div>
              <div className={styles.proofStrip} aria-label="Privacy and security">
                <span><LockKeyhole size={14} aria-hidden="true" /> AES-256-GCM encrypted</span>
                <i aria-hidden="true" />
                <span>Read-only OAuth</span>
                <i aria-hidden="true" />
                <span>Revoke anytime</span>
              </div>
            </div>
            <DashboardPreview />
          </div>
          <div className={styles.heroFootnote}>
            <ShieldCheck size={15} aria-hidden="true" />
            <span>Your inbox stays yours. SubZero cannot send, delete, or change your mail.</span>
          </div>
        </section>

        <section id="clarity" className={styles.claritySection} aria-labelledby="clarity-title">
          <div className={styles.sectionContainer}>
            <div className={styles.sectionIntro}>
              <p className={styles.sectionLabel}>BUILT FOR FINANCIAL CLARITY</p>
              <h2 id="clarity-title">A clearer view of what keeps coming back.</h2>
              <p>From inbox receipts to upcoming renewals, see the details that make recurring spend easier to manage.</p>
            </div>

            <div className={styles.featureGrid}>
              <FeatureCard number="01" label="INBOX → LEDGER" title="Receipts become a list you can review." className={styles.inboxCard}>
                <p>Connect Gmail with read-only access. Review likely matches, then correct or dismiss each one.</p>
                <div className={styles.inboxFlow} aria-label="Illustrative receipt review flow">
                  <div><span className={styles.flowIcon}><Inbox size={17} aria-hidden="true" /></span><span><small>INBOX</small><strong>Receipt found</strong></span></div>
                  <ArrowRight className={styles.flowArrow} size={16} aria-hidden="true" />
                  <div><span className={styles.flowIcon}><MailCheck size={17} aria-hidden="true" /></span><span><small>YOUR LIST</small><strong>Review details</strong></span></div>
                </div>
              </FeatureCard>

              <FeatureCard number="02" label="RENEWAL TIMING" title="72-Hour Renewal Shield" className={styles.renewalCard}>
                <p>Renewals due within three days stand out in amber, giving you time to decide what to keep.</p>
                <div className={styles.renewalShield}>
                  <span className={styles.amberIndicator}><Clock3 size={17} aria-hidden="true" /></span>
                  <span><small>UP NEXT</small><strong>Within 72 hours</strong></span>
                  <span className={styles.amberPip} aria-label="Amber renewal indicator" />
                </div>
              </FeatureCard>

              <FeatureCard number="03" label="SPEND OUTLOOK" title="Plan with a 12-month view." className={styles.outlookCard}>
                <p>See an arithmetic run-rate estimate based on the subscriptions you track—not a prediction of actual transactions.</p>
                <div className={styles.outlookPreview} aria-label="Illustrative twelve-month run-rate estimate">
                  <div className={styles.outlookHeader}><span>RUN-RATE ESTIMATE</span><span>12 MONTHS</span></div>
                  <div className={styles.outlookBars} aria-hidden="true">
                    {Array.from({ length: 12 }, (_, index) => <i key={index} />)}
                  </div>
                  <div className={styles.outlookLegend}><span /> Monthly equivalent, annualized</div>
                </div>
              </FeatureCard>
            </div>
          </div>
        </section>

        <section id="privacy" className={styles.privacySection} aria-labelledby="privacy-title">
          <div className={styles.privacyInner}>
            <div className={styles.privacyIntro}>
              <p className={styles.sectionLabel}>SECURITY & PRIVACY LEDGER</p>
              <h2 id="privacy-title">Clear boundaries. Clear choices.</h2>
              <p>Know what SubZero can access, how connected tokens are protected, and what happens when a receipt is processed.</p>
              <Link className={styles.privacyLink} href="/privacy">Read the privacy policy <ArrowUpRight size={16} aria-hidden="true" /></Link>
            </div>
            <div className={styles.privacyLedger}>
              <article>
                <span className={styles.ledgerIcon}><ShieldCheck size={19} aria-hidden="true" /></span>
                <div><small>01 / ACCESS</small><h3>Read-only Gmail OAuth scope</h3><p>SubZero can scan messages; it cannot send, delete, or change your email.</p></div>
                <Check className={styles.ledgerCheck} size={17} aria-hidden="true" />
              </article>
              <article>
                <span className={styles.ledgerIcon}><LockKeyhole size={19} aria-hidden="true" /></span>
                <div><small>02 / STORAGE</small><h3>AES-256-GCM encrypted refresh tokens</h3><p>Connected Gmail refresh tokens are encrypted before storage.</p></div>
                <Check className={styles.ledgerCheck} size={17} aria-hidden="true" />
              </article>
              <article>
                <span className={styles.ledgerIcon}><CircleHelp size={19} aria-hidden="true" /></span>
                <div><small>03 / PROCESSING</small><h3>Candidate receipt text parsed via Gemini</h3><p>Candidate text is sent for extraction. Personal information in a matching message may be processed too.</p></div>
                <ArrowUpRight className={styles.ledgerCheck} size={17} aria-hidden="true" />
              </article>
            </div>
          </div>
        </section>

        <section className={styles.faqSection} aria-labelledby="faq-title">
          <div className={styles.faqInner}>
            <div className={styles.faqIntro}>
              <p className={styles.sectionLabel}>NO FINE PRINT GAMES</p>
              <h2 id="faq-title">Straight answers.</h2>
              <p>Know what connecting an inbox means before you do it.</p>
            </div>
            <div className={styles.faqList}>
              <details><summary>Can SubZero change or delete my email?<span aria-hidden="true">+</span></summary><p>No. Gmail access is read-only. SubZero cannot send, delete, or change messages.</p></details>
              <details><summary>What receipt information is processed?<span aria-hidden="true">+</span></summary><p>Candidate receipt text is sent to Google Gemini to extract likely subscription details. Personal information included in a matching message may be processed too. You review, correct, or dismiss each candidate.</p></details>
              <details><summary>How are connected Gmail tokens protected?<span aria-hidden="true">+</span></summary><p>OAuth refresh tokens are encrypted with AES-256-GCM before they are stored. You can disconnect Gmail from your dashboard.</p></details>
              <details><summary>Can I add a subscription manually?<span aria-hidden="true">+</span></summary><p>Yes. Add or edit subscriptions from your dashboard without connecting Gmail.</p></details>
            </div>
          </div>
        </section>

        <section className={styles.finalCta} aria-labelledby="final-title">
          <div className={styles.finalInner}>
            <p className={styles.sectionLabel}>A BETTER VIEW STARTS HERE</p>
            <h2 id="final-title">Make recurring spend visible.</h2>
            <p>Connect Gmail or add a subscription yourself. Review the list, then keep it current on your terms.</p>
            <div className={styles.finalActions}>
              <Link className={styles.primaryButton} href="/register">Audit my subscriptions <ArrowRight size={18} aria-hidden="true" /></Link>
              <span>Already have an account? <Link href="/login">Log in</Link></span>
            </div>
          </div>
        </section>
      </main>

      <HomepageFooter />

      <nav className={styles.mobileActionBar} aria-label="Quick account actions">
        <Link href="/login">Log in</Link>
        <Link className={styles.mobilePrimary} href="/register">Audit my subscriptions <ArrowRight size={17} aria-hidden="true" /></Link>
      </nav>
    </div>
  );
}
