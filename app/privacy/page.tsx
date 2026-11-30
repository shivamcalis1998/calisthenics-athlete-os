import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Privacy Policy · Calisthenics Athlete OS' }

const UPDATED = '30 November 2026'
const CONTACT = 'shivamswami8899@gmail.com'

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 sm:py-16">
      <Link href="/" className="text-sm font-medium text-lime hover:underline">← Calisthenics Athlete OS</Link>
      <h1 className="mt-5 text-3xl font-bold tracking-tight text-white">Privacy Policy</h1>
      <p className="mt-1 text-sm text-muted">Last updated: {UPDATED}</p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#C8CBCD]">
        <p>Calisthenics Athlete OS (&quot;the app&quot;, &quot;we&quot;) is a personal calisthenics training app. This policy explains what we collect, why, and how it is protected. By using the app you agree to this policy.</p>

        <Section title="Information we collect">
          <ul className="list-disc space-y-1.5 pl-5">
            <li><b className="text-white">Account info</b> — when you sign in with Google we receive your name, email address and profile picture, used to create and identify your account.</li>
            <li><b className="text-white">Training data you enter</b> — your workout plan, exercises, sections, logged sessions, progress metrics, nutrition entries, cardio, recovery check-ins, roadmap and academy notes, and any exercise images you upload.</li>
            <li><b className="text-white">Basic technical data</b> — standard request information needed to run the service (e.g. authentication tokens stored in cookies).</li>
          </ul>
        </Section>

        <Section title="How we use your information">
          <p>Solely to provide the app: to authenticate you, store your training data, and show it back to you across your devices. We do <b className="text-white">not</b> sell your data or use it for advertising.</p>
        </Section>

        <Section title="Where your data is stored & how it is protected">
          <p>Your data is stored in a <b className="text-white">Supabase</b> (PostgreSQL) database and file storage. Every record is protected by <b className="text-white">row-level security</b>, so each account can only read and write its own data — other users cannot access it. Authentication is handled by Google and Supabase Auth; your session is kept in secure cookies.</p>
        </Section>

        <Section title="Sharing">
          <p>We do not sell or rent your personal data. Data is processed only by the infrastructure providers that run the app (Supabase for the database/auth/storage, and the hosting platform). Google provides the sign-in.</p>
        </Section>

        <Section title="Your choices & rights">
          <ul className="list-disc space-y-1.5 pl-5">
            <li><b className="text-white">Export</b> — download a copy of your data anytime from Settings → Export data.</li>
            <li><b className="text-white">Delete</b> — request deletion of your account and all associated data by emailing us; we will remove it promptly.</li>
            <li><b className="text-white">Access/correction</b> — you can view and edit all your data directly in the app.</li>
          </ul>
        </Section>

        <Section title="Children">
          <p>The app is not directed at children under 13, and we do not knowingly collect their data.</p>
        </Section>

        <Section title="Changes">
          <p>We may update this policy; material changes will be reflected by the &quot;last updated&quot; date above.</p>
        </Section>

        <Section title="Contact">
          <p>Questions or data requests: <a href={`mailto:${CONTACT}`} className="text-lime hover:underline">{CONTACT}</a>.</p>
        </Section>
      </div>

      <div className="mt-10 border-t border-line pt-5 text-xs text-muted-soft">
        <Link href="/terms" className="hover:text-white">Terms of Service</Link> · <Link href="/" className="hover:text-white">Home</Link>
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
