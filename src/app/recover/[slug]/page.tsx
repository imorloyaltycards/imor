import { notFound } from "next/navigation";
import { getBusinessBySlug } from "@/lib/store";
import { CodeForm } from "@/components/CodeForm";
import { recoverAction } from "@/app/c/[id]/actions";

export const metadata = { title: "Get my card back" };

export default async function RecoverPage({ params }: PageProps<"/recover/[slug]">) {
  const { slug } = await params;
  const b = await getBusinessBySlug(slug);
  if (!b) notFound();
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-12">
      <h1 className="font-display text-3xl font-semibold">Get my card back</h1>
      <p className="mb-6 mt-2 text-lg text-ink-soft">
        New phone? Enter the email you saved on your {b.name} card. We&apos;ll send a code and bring all your stamps
        back.
      </p>
      <CodeForm action={recoverAction.bind(null, slug)} doneText="Found it! Opening your card…" redirectOnDone />
      <a href={`/${slug}`} className="mt-8 text-center text-ink-soft underline-offset-4 hover:underline">
        I never added an email. Start a new card
      </a>
    </main>
  );
}
