import Link from "next/link";
import Image from "next/image";
import { LoyaltyCard } from "@/components/LoyaltyCard";
import { HomeDemo } from "@/components/HomeDemo";
import { PRICING } from "@/lib/pricing";

const asset = "/brand/imor-redesign/";
const primary = "inline-flex items-center justify-center rounded-xl bg-[#6826d4] px-6 py-4 font-bold text-white shadow-lg transition hover:bg-[#5420ad] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6826d4]";
const secondary = "inline-flex items-center justify-center rounded-xl border border-[#e6e0eb] bg-white px-6 py-4 font-bold text-[#21152f] hover:border-[#6826d4]";
const wrap = "mx-auto w-full max-w-[1200px] px-5 sm:px-9";
const title = "text-4xl font-extrabold leading-[1.04] tracking-[-0.055em] sm:text-5xl";
const eyebrow = "mb-4 block text-sm font-extrabold tracking-[.12em] text-[#6826d4]";
const look = {name:"Larks Café",logo_url:null,brand_color:"#543623",accent_color:"#f4cd91",reward_text:"Free 10th coffee",mode:"stamps" as const,stamps_required:10,points_required:100};
const industries = [
  ["cafe.jpg","Cafés & restaurants","A free coffee, dessert or meal reward."],
  ["barber.jpg","Barbers & salons","Reward repeat appointments and visits."],
  ["beauty.jpg","Beauty & local services","Offer discounts, treatments or perks."],
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-white text-[#21152f]">
      <header className="sticky top-0 z-20 border-b border-[#efedf2] bg-white">
        <div className={wrap+" flex h-[83px] items-center justify-between gap-3"}>
          <Link href="/" aria-label="iMor home"><Image src={asset+"i.webp"} alt="iMor Digital Loyalty Cards" width={1476} height={652} className="h-auto w-[108px] sm:w-[143px]"/></Link>
          <nav className="hidden items-center gap-7 text-sm font-semibold text-[#625d6b] md:flex"><a href="#how">How it works</a><a href="#businesses">Businesses</a><a href="#pricing">Pricing</a></nav>
          <div className="flex items-center gap-2"><Link href="/portal/login" className="px-2 py-3 font-semibold">Log in</Link><Link href="/portal/login?new=1" className={primary+" !px-4 !py-3"}>Start free</Link></div>
        </div>
      </header>
      <section className={wrap+" grid items-center gap-10 py-14 lg:grid-cols-2 lg:py-20"}>
        <div>
          <span className={eyebrow}>THE SMARTER WAY TO REWARD LOYALTY</span>
          <h1 className="text-[clamp(3rem,6vw,5.2rem)] font-extrabold leading-[1.03] tracking-[-.06em]">Turn customers into <span className="text-[#6826d4]">regulars.</span></h1>
          <p className="mt-6 max-w-lg text-xl leading-relaxed text-[#625d6b]">Digital loyalty cards your customers carry on their phones. Your brand, your rewards, more reasons to return.</p>
          <div className="mt-7 flex flex-wrap gap-3"><Link href="/portal/login?new=1" className={primary}>Start your free trial</Link><a href="#demo" className={secondary}>Try the demo</a></div>
          <p className="mt-4 text-sm text-[#625d6b]">{PRICING.trialDays} days free · No card details · No app to download</p>
          <div className="mt-6 flex flex-wrap gap-2 text-sm font-semibold"><span className="rounded-lg border border-[#e6e0eb] px-3 py-2">Apple Wallet</span><span className="rounded-lg border border-[#e6e0eb] px-3 py-2">Google Wallet</span></div>
        </div>
        <div className="relative mx-auto min-h-[450px] w-full max-w-xl overflow-hidden rounded-[30px] bg-[#eae1f6]">
          <Image src={asset+"hero.jpg"} alt="Barista handing a coffee to a customer" fill sizes="(min-width:1024px) 550px, 100vw" className="object-cover object-[left_36%]" priority/>
          <div className="absolute right-[6%] top-[25px] w-[min(70%,270px)] rotate-[4deg] rounded-[36px] border-[8px] border-[#29222d] bg-white p-3 pt-7 shadow-2xl">
            <div className="absolute left-1/2 top-2 h-2 w-16 -translate-x-1/2 rounded-full bg-[#29222d]"/>
            <p className="mb-3 text-center text-xs font-bold tracking-widest">YOUR LOYALTY CARD</p>
            <LoyaltyCard look={look} firstName="Sam" stamps={7} size="sm"/>
            <p className="my-4 text-center text-sm font-semibold">Show your card at the till</p>
            <Image src={asset+"iMor.webp"} alt="Powered by iMor" width={1099} height={223} className="mx-auto h-auto w-28"/>
          </div>
          <div className="absolute bottom-5 left-3 flex items-center gap-3 rounded-2xl bg-white p-4 shadow-xl"><span className="grid size-9 place-items-center rounded-full bg-[#6826d4] text-xl text-white">✓</span><div><strong>One more reason to return.</strong><p className="text-xs text-[#625d6b]">Your loyalty card, always with you.</p></div></div>
        </div>
      </section>
      <section className="border-y border-[#eee8f5] bg-[#f7f5fa]"><div className={wrap+" flex flex-wrap justify-between gap-4 py-5 text-sm font-semibold"}><span>Built for independent businesses</span><span>Cafés & restaurants</span><span>Barbers</span><span>Beauty & wellness</span><span>Local shops</span></div></section>
      <section id="how" className={wrap+" scroll-mt-24 py-20"}>
        <div className="mx-auto mb-10 max-w-2xl text-center"><span className={eyebrow}>HOW IT WORKS</span><h2 className={title}>Goodbye paper cards. Hello repeat customers.</h2><p className="mt-4 text-lg text-[#625d6b]">Getting started is simple for you, your staff and your customers.</p></div>
        <div className="grid gap-5 md:grid-cols-3">{[["▦","Scan","Customers scan your counter QR code and join with their first name."],["▣","Save","Save the digital card to Apple Wallet or Google Wallet. No separate app."],["✓","Reward","Staff scan their card to add stamps. Customers return to earn rewards."]].map(([icon,heading,copy])=><article key={heading} className="rounded-3xl border border-[#e6e0eb] p-7"><span aria-hidden className="mb-5 grid size-14 place-items-center rounded-2xl bg-[#f5f0fc] text-3xl text-[#6826d4]">{icon}</span><h3 className="text-2xl font-bold">{heading}</h3><p className="mt-3 text-[#625d6b]">{copy}</p></article>)}</div>
      </section>
      <section id="demo" className="scroll-mt-24 bg-[#f5f0fc] py-20"><div className={wrap}><HomeDemo/></div></section>
      <section id="businesses" className={wrap+" scroll-mt-24 py-20"}>
        <div className="mb-10 text-center"><span className={eyebrow}>FOR EVERY KIND OF REGULAR</span><h2 className={title}>Your business. Your rewards.</h2><p className="mt-4 text-lg text-[#625d6b]">Choose a reward that makes sense for your customers.</p></div>
        <div className="grid gap-5 md:grid-cols-3">{industries.map(([src,heading,copy])=><article key={src} className="overflow-hidden rounded-3xl border border-[#e6e0eb]"><div className="relative h-56"><Image src={asset+src} alt={heading} fill sizes="(min-width:768px) 33vw, 100vw" className="object-cover object-[center_34%]"/></div><div className="p-5"><h3 className="text-xl font-bold">{heading}</h3><p className="mt-2 text-[#625d6b]">{copy}</p></div></article>)}</div>
        <div className="mt-11 grid gap-7 md:grid-cols-3">{[["Made to look like your business.","Customise your card with your logo, colours and reward rules."],["Fits around your existing till.","Staff can stamp and redeem using a phone, without changing your payment provider."],["Know your regulars.","See visits, active customers and rewards in one simple dashboard."]].map(([heading,copy])=><div key={heading} className="border-t-2 border-[#6826d4] pt-5"><h3 className="text-xl font-bold">{heading}</h3><p className="mt-3 text-[#625d6b]">{copy}</p></div>)}</div>
      </section>
      <section id="pricing" className="scroll-mt-24 bg-[#f5f0fc] py-20"><div className={wrap+" grid items-center gap-10 md:grid-cols-2"}><div><span className={eyebrow}>SIMPLE PRICING</span><h2 className={title}>More loyalty. Less complexity.</h2><p className="mt-5 text-lg text-[#625d6b]">One straightforward plan for independent businesses.</p><Image src={asset+"iMor-iG-Logo.webp"} alt="iMor seal" width={854} height={851} className="mt-7 size-20 mix-blend-multiply"/></div><article className="rounded-3xl bg-white p-8 shadow-xl"><h3 className="text-2xl font-bold">iMor for business</h3><p className="mt-5 text-6xl font-extrabold tracking-tight text-[#6826d4]">{PRICING.currency}{PRICING.monthly}<span className="text-lg font-medium text-[#625d6b]"> / month</span></p><p className="mt-4 text-[#625d6b]">{PRICING.trialDays}-day free trial. No payment details required to start.</p><ul className="my-6 space-y-3">{PRICING.includes.map(x=><li key={x}><span className="mr-3 font-bold text-[#6826d4]">✓</span>{x}</li>)}</ul><Link href="/portal/login?new=1" className={primary+" w-full"}>Start free</Link></article></div></section>
      <section className={wrap+" grid gap-8 py-20 md:grid-cols-[1fr_1.5fr]"}><div><h2 className={title}>Questions?</h2><p className="mt-3 text-[#625d6b]">Everything you need to get started.</p></div><div>{[["Do my customers need to install an app?","No. They can join by scanning a QR code and save their pass to their phone wallet."],["Can I use my own brand?","Yes. Choose your logo, card colours and reward."],["Do I need a new till?","No. iMor works alongside your existing payment setup."],["Can I use points instead of stamps?","Yes, iMor supports stamp and points-based programmes."]].map(([q,a])=><details key={q} className="border-b border-[#e6e0eb] py-4"><summary className="cursor-pointer font-bold">{q}</summary><p className="mt-3 text-[#625d6b]">{a}</p></details>)}</div></section>
      <section className="bg-[#241334] py-16 text-center text-white"><div className={wrap}><h2 className={title}>Give them a reason to come back.</h2><Link href="/portal/login?new=1" className={primary+" mt-7"}>Start your free trial</Link></div></section>
      <footer className={wrap+" flex flex-wrap items-center justify-between gap-5 py-8 text-sm text-[#625d6b]"}><Image src={asset+"i.webp"} alt="iMor" width={1476} height={652} className="h-auto w-32"/><span>More than loyalty. More reasons to return.</span><span className="flex gap-4"><Link href="/privacy" className="hover:text-[#6826d4]">Privacy</Link><Link href="/terms" className="hover:text-[#6826d4]">Terms</Link><span>© 2026 iMor</span></span></footer>
    </div>
  );
}
