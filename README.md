# iMor

Digital loyalty cards that live in Apple Wallet and Google Wallet. No customer app.
Pilot: Larks Cafe, Aldershot. Target launch: first week of January 2027.

**Design rule:** ridiculously simple for customers, staff and owners (big buttons, few words),
but it should look premium.

## Run it locally

```bash
npm install
npm run seed      # demo Larks Cafe
npm run dev       # http://localhost:3000
npm test
```

Demo logins (local only): owner `demo@imor.co.uk` / `larks-demo-2027`, staff PIN `1234`.
Set `ADMIN_EMAILS=demo@imor.co.uk` to see `/admin`.

## Where things are

| URL | Who | What |
| --- | --- | --- |
| `/` | shop owners | marketing page |
| `/<shop>` | customers | join page (the counter QR code points here) |
| `/c/<card>` | customers | their card, Add to Wallet, QR, "protect your stamps" |
| `/recover/<shop>` | customers | new phone: email code brings the card back |
| `/staff/<shop>` → `/staff` | staff | PIN pad, then camera scanner: scan = stamp, Undo, Give reward |
| `/portal` | owners | dashboard, card designer, staff PINs, customers, QR poster |
| `/admin` | Asif | every shop and the deal offered to each |

Code: `src/lib/loyalty.ts` (rules, tested), `src/lib/store.ts` (all database work),
`src/lib/wallet/` (Google + Apple passes), `src/lib/schema.ts` (tables).

## Rules built in

- First name only to join. Email optional, offered after the first visit.
- Stamps are kept on the server. Max stamps per day per card (default 1), in UK time.
- Google cards show a QR that changes every 30 seconds; screenshots stop working.
- Changing the rules never removes earned progress (lower target = reward now; stamps ↔ points converted).
- Trial / free customer cap / price are set per shop in `/admin`. When a plan lapses, existing cards keep
  working but new customers can't join.

See `SETUP.md` for accounts and keys.
