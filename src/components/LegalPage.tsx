import Link from "next/link";
import { Wordmark } from "./Wordmark";

/** Simple, readable layout for Privacy and Terms. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-white">
      <header className="border-b border-line">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-4">
          <Wordmark className="text-[34px]" />
          <Link href="/" className="font-semibold text-ink-soft hover:text-violet">Home</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl px-5 py-12">
        <h1 className="font-display text-4xl font-extrabold">{title}</h1>
        <p className="mt-2 text-ink-soft">Last updated {updated}</p>
        <div className="legal mt-8 space-y-4 text-lg leading-relaxed text-ink [&_a]:text-violet [&_a]:underline [&_h2]:mt-10 [&_h2]:text-2xl [&_h2]:font-bold [&_li]:ml-6 [&_li]:list-disc">
          {children}
        </div>
      </main>
    </div>
  );
}
