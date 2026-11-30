export const metadata = { title: "Privacy notice" };
export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16 text-[15px] leading-relaxed">
      <h1 className="text-2xl font-semibold">Privacy notice (draft)</h1>
      <p className="mt-2 text-sm text-muted">Draft for legal review before commercial launch.</p>
      <h2 className="mt-8 font-semibold">What we process</h2>
      <p className="mt-2">Account data (name, email), organisation data you enter, documents you upload, and product usage events. Documents are processed to extract requirements and company information for your organisation only.</p>
      <h2 className="mt-6 font-semibold">AI processing</h2>
      <p className="mt-2">When AI features are enabled, relevant document excerpts are sent to the configured AI provider (Anthropic and/or OpenAI) under their API data-use terms, which exclude training on API data by default. Each AI call is logged in your workspace’s AI audit log.</p>
      <h2 className="mt-6 font-semibold">Retention and your rights</h2>
      <p className="mt-2">Owners set a retention period for logs. You can export all organisation data at any time (Settings → Data & privacy) and request deletion. GDPR rights of access, rectification, erasure, restriction, portability and objection apply.</p>
    </main>
  );
}
