import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Wordmark } from "./Wordmark";

/**
 * Owner sign-in / sign-up / password pages. Desktop: deep-plum brand panel with a real indie-business photo
 * on the left, form on the right. Mobile: the form only.
 */
/** Real local businesses, so iMor doesn't look café-only. One is picked per page load (no slideshow). */
const PHOTOS = [
  {
    src: "/brand/auth/nails.jpg",
    alt: "A nail technician with a client in a nail salon",
    pos: "50% 40%",
  },
  {
    src: "/brand/auth/barber.jpg",
    alt: "A barber laughing with a customer in the chair",
    pos: "40% 40%",
  },
  {
    src: "/brand/auth/cafe.jpg",
    alt: "A café worker handing a customer their coffee",
    pos: "45% 40%",
  },
  {
    src: "/brand/auth/cafe-owner.jpg",
    alt: "A café owner welcoming customers at the door",
    pos: "50% 40%",
  },
  {
    src: "/brand/auth/drycleaner.jpg",
    alt: "A dry cleaner owner in his shop",
    pos: "50% 25%",
  },
  {
    src: "/brand/auth/carwash.jpg",
    alt: "A car wash worker washing a car",
    pos: "45% 40%",
  },
];
const pickPhoto = () => PHOTOS[Math.floor(Math.random() * PHOTOS.length)];

export async function AuthShell({ children }: { children: React.ReactNode }) {
  await connection(); // render per request, so the photo changes on each visit
  const photo = pickPhoto();
  return (
    <main className="grid w-full flex-1 items-start bg-white lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="relative hidden h-svh flex-col gap-8 overflow-hidden bg-plum px-12 py-10 text-white lg:sticky lg:top-0 lg:flex">
        <Wordmark white className="text-[40px]" />
        <h2 className="max-w-md text-4xl font-semibold leading-tight tracking-tight">
          Turn customers into regulars.
        </h2>
        <div className="relative min-h-[200px] w-full flex-1 overflow-hidden rounded-3xl">
          <Image
            src={photo.src}
            alt={photo.alt}
            fill
            sizes="(min-width: 1024px) 50vw, 1px"
            className="object-cover"
            style={{ objectPosition: photo.pos }}
            priority
          />
        </div>
        <p className="text-lg text-white/80">
          Reward loyalty. Build relationships. Grow your business.
        </p>
      </aside>
      <section className="flex flex-col self-stretch px-6 py-6 sm:px-10 lg:py-8">
        <div className="lg:hidden">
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
