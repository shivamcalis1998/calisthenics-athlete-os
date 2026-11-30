import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Terms of Service · Calisthenics Athlete OS' }

const UPDATED = '30 November 2026'
const CONTACT = 'shivamswami8899@gmail.com'

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 sm:py-16">
      <Link href="/" className="text-sm font-medium text-lime hover:underline">← Calisthenics Athlete OS</Link>
      <h1 className="mt-5 text-3xl font-bold tracking-tight text-white">Terms of Service</h1>
      <p className="mt-1 text-sm text-muted">Last updated: {UPDATED}</p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#C8CBCD]">
        <p>By accessing or using Calisthenics Athlete OS (&quot;the app&quot;) you agree to these Terms. If you do not agree, please do not use the app.</p>

        <Section title="The service">
          <p>The app is a personal tool for planning and tracking calisthenics training (workouts, skills, progress, nutrition, recovery and related notes). It is provided for your own use.</p>
        </Section>

        <Section title="Your account">
          <p>You sign in with Google and are responsible for activity under your account. Keep your Google account secure. You must provide accurate information and use the app lawfully.</p>
        </Section>

        <Section title="Not medical or professional advice">
          <p><b className="text-white">The app does not provide medical, health, or professional fitness advice.</b> Exercise content, suggested sets/reps, targets and progressions are informational only. Training carries risk of injury — consult a qualified professional before starting any programme, and stop if you feel unwell. You use the app and perform any exercises at your own risk.</p>
        </Section>

        <Section title="Your content">
          <p>You retain ownership of the data and images you add. You grant us only the permission needed to store and display that content back to you within the app. Do not upload content you do not have the right to use, or anything unlawful or offensive.</p>
        </Section>

        <Section title="Availability & changes">
          <p>The app is provided &quot;as is&quot; and &quot;as available&quot;. We may modify, suspend, or discontinue features at any time, and these Terms may be updated (shown by the &quot;last updated&quot; date).</p>
        </Section>

        <Section title="Limitation of liability">
          <p>To the maximum extent permitted by law, we are not liable for any injury, loss, or damages arising from your use of the app, including reliance on any training content or loss of data.</p>
        </Section>

        <Section title="Contact">
          <p>Questions: <a href={`mailto:${CONTACT}`} className="text-lime hover:underline">{CONTACT}</a>.</p>
        </Section>
      </div>

      <div className="mt-10 border-t border-line pt-5 text-xs text-muted-soft">
        <Link href="/privacy" className="hover:text-white">Privacy Policy</Link> · <Link href="/" className="hover:text-white">Home</Link>
      </div>
    </main>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold text-white">{title}</h2>
      {children}
    </section>
  )
}
