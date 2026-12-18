import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Privacy policy" };

const CONTACT = "imorcards@gmail.com";

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="18 December 2026">
      <p>
        iMor provides digital loyalty cards for local businesses. This page explains what information we hold, why, and your rights. We keep it short
        and in plain English.
      </p>

      <h2>Who we are</h2>
      <p>
        iMor is run from Aldershot, UK. Contact us about anything on this page at <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>

      <h2>If you are a customer with a loyalty card</h2>
      <p>The shop you joined decides how its loyalty scheme works. The shop is the controller of your information, and iMor processes it for them.</p>
      <ul>
        <li>Your first name, so staff can greet you and check the card is yours.</li>
        <li>Your mobile number, so your card is yours, to spot duplicate cards and misuse, and to help you get your card back on a new phone. We may later send you a one-time code by text or WhatsApp to confirm the number. We don&apos;t use it for marketing unless you say yes.</li>
        <li>Whether you&apos;d like the odd offer from the shop (optional, and you can change your mind on your card page).</li>
        <li>Your email address, only if you choose to add it, so you can get your card back on a new phone.</li>
        <li>Your stamps, points, rewards and the dates of your visits.</li>
        <li>A card number and, if you add the card to your phone, a technical link to Apple Wallet or Google Wallet so your card can update.</li>
      </ul>
      <p>We don&apos;t ask for your surname, address, age or payment details, and we don&apos;t sell your information or use it for advertising.</p>

      <h2>If you run a business on iMor</h2>
      <ul>
        <li>Your name, email address and a scrambled (hashed) password, or your Google account email if you sign in with Google.</li>
        <li>Your business name, logo, card design, reward rules and staff names (staff PINs are stored scrambled).</li>
        <li>Billing details are handled by our payment provider. iMor never sees or stores card numbers.</li>
      </ul>

      <h2>Why we use it</h2>
      <p>
        To run the loyalty card service you or your shop signed up for (contract), to keep it secure and stop fraud such as shared or copied cards
        (legitimate interests), and to meet legal duties such as keeping accounts.
      </p>

      <h2>Who else handles it</h2>
      <ul>
        <li>Google Cloud and Supabase host the service and database in London, UK.</li>
        <li>Google Wallet and Apple Wallet, if you add your card to your phone.</li>
        <li>An email provider, to send sign-in or recovery codes, and offers only if you said yes.</li>
        <li>A text or WhatsApp provider, only to send one-time codes, once we switch number checks on.</li>
        <li>Stripe, for business subscriptions.</li>
      </ul>

      <h2>Cookies</h2>
      <p>
        We only use cookies the service needs to work: keeping owners and staff signed in, and remembering which card is yours on this phone. No
        advertising or tracking cookies.
      </p>

      <h2>How long we keep it</h2>
      <p>
        Card information is kept while the shop uses iMor. If a shop leaves, we delete its customer information within 90 days unless the law needs us
        to keep something longer. You can ask for your card to be deleted at any time.
      </p>

      <h2>Your rights</h2>
      <p>
        You can ask to see, correct or delete your information, or object to how it is used. Email <a href={`mailto:${CONTACT}`}>{CONTACT}</a> or ask
        the shop. If you are unhappy with how we handle your information, you can complain to the Information Commissioner&apos;s Office (ico.org.uk).
      </p>
    </LegalPage>
  );
}
