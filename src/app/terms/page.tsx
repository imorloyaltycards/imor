import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Terms" };

const CONTACT = "imorcards@gmail.com";

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" updated="18 December 2026">
      <h2>For customers</h2>
      <ul>
        <li>Your loyalty card is free. Each shop sets its own rewards and rules and is responsible for honouring them.</li>
        <li>Cards are personal and can&apos;t be sold or swapped. Shops may limit stamps (for example one per day) to keep things fair.</li>
        <li>If a shop changes its rules, you won&apos;t lose stamps you have already earned.</li>
        <li>Rewards have no cash value unless the shop says otherwise.</li>
      </ul>

      <h2>For businesses</h2>
      <ul>
        <li>New businesses get a free trial. After that, the plan shown on our pricing page applies, paid monthly. You can cancel any time.</li>
        <li>You are responsible for the rewards you offer, for your staff&apos;s use of iMor, and for telling customers about your scheme.</li>
        <li>You are the controller of your customers&apos; information and iMor processes it for you, as described in our privacy policy.</li>
        <li>If a payment fails, existing customer cards keep working, but new sign-ups may be paused until it is sorted.</li>
        <li>Don&apos;t misuse the service, for example by creating fake cards or stamps.</li>
      </ul>

      <h2>The service</h2>
      <p>
        We work hard to keep iMor running and your data safe, but we can&apos;t promise it will never be interrupted. We may update these terms and
        will give businesses notice of important changes.
      </p>

      <h2>Contact</h2>
      <p>
        Questions? Email <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. These terms are governed by the laws of England and Wales.
      </p>
    </LegalPage>
  );
}
