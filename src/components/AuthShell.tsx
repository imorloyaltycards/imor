import Link from "next/link";
import { connection } from "next/server";
import { Wordmark } from "./Wordmark";
import { PhotoCarousel, type Photo } from "./PhotoCarousel";

/**
 * Owner sign-in / sign-up / password pages. Desktop: deep-plum brand panel with a real indie-business photo
 * on the left, form on the right. Mobile: the form only.
 */
/** Real local businesses, so iMor doesn't look café-only. They crossfade every 5 seconds, starting on a random one. */
const PHOTOS: Photo[] = [
  {
    src: "/brand/auth/cafe.jpg",
    alt: "A café worker handing a customer their coffee",
    pos: "45% 40%",
  },
  {
    src: "/brand/auth/carwash.jpg",
    alt: "A car wash worker washing a car",
    pos: "45% 40%",
  },
  {
    src: "/brand/auth/nails.jpg",
    alt: "A nail technician with a client in a nail salon",
    pos: "50% 40%",
  },
  {
    src: "/brand/auth/drycleaner.jpg",
    alt: "A dry cleaner owner in his shop",
    pos: "50% 25%",
  },
  {
    src: "/brand/auth/barber.jpg",
    alt: "A barber laughing with a customer in the chair",
    pos: "40% 40%",
  },
  {
    src: "/brand/auth/cafe-owner.jpg",
    alt: "A café owner welcoming customers at the door",
    pos: "50% 40%",
  },
];
const randomStart = () => Math.floor(Math.random() * PHOTOS.length);

export async function AuthShell({ children }: { children: React.ReactNode }) {
  await connection(); // render per request, so each visit starts on a different photo
  const start = randomStart();
  return (
    <main className="grid w-full flex-1 content-start items-start bg-white lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="relative hidden h-svh flex-col gap-8 overflow-hidden bg-plum px-12 py-10 text-white lg:sticky lg:top-0 lg:flex">
        <Wordmark white className="text-[40px]" />
        <h2 className="max-w-md text-4xl font-semibold leading-tight tracking-tight">
          Turn customers into regulars.
        </h2>
        <div className="relative min-h-[200px] w-full flex-1 overflow-hidden rounded-3xl bg-white/5">
          <PhotoCarousel photos={PHOTOS} start={start} sizes="50vw" />
        </div>
        <p className="text-lg text-white/80">
          Reward loyalty. Build relationships. Grow your business.
        </p>
      </aside>
      {/* Portrait tablets: a short brand band with the photos above the form. */}
      <div className="hidden bg-plum px-10 pt-8 pb-10 text-white md:block lg:hidden">
        <Wordmark white className="text-[34px]" />
        <div className="mt-6 flex items-end gap-8">
          <div className="flex-1">
            <h2 className="text-3xl font-semibold leading-tight tracking-tight">
              Turn customers into regulars.
            </h2>
            <p className="mt-3 text-white/80">
              Reward loyalty. Build relationships. Grow your business.
            </p>
          </div>
          <div className="relative h-44 w-72 shrink-0 overflow-hidden rounded-2xl bg-white/5">
            <PhotoCarousel photos={PHOTOS} start={start} sizes="288px" />
          </div>
        </div>
      </div>
      <section className="flex flex-col self-stretch px-6 py-6 sm:px-10 lg:py-8">
        <div className="md:hidden">
          <Wordmark className="text-[34px]" />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col pt-8 pb-10 lg:justify-center lg:py-8">
          {children}
        </div>
        <p className="text-center text-sm text-ink-soft">
          <Link href="/privacy" className="hover:text-ink hover:underline">
            Privacy Policy
          </Link>{" "}
          ·{" "}
          <Link href="/terms" className="hover:text-ink hover:underline">
            Terms of Service
          </Link>
        </p>
      </section>
    </main>
  );
}
