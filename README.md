# Tokenlens: a trading coach for Solana, on your phone

Tokenlens reads your real Solana swaps through the CoinGecko onchain API and shows the habits that cost you money:
keeping tokens that are down instead of selling, buying pools that are minutes old, buying after the price has
already doubled, revenge trades right after a loss, night trading, oversized bets. You turn a habit into a personal
rule, sign the rules with your wallet over Mobile Wallet Adapter, and the app checks your later trades against them.

[Download the APK](https://github.com/timurid-dev/tokenlens/releases/latest/download/tokenlens.apk) ·
[Demo video, 2.5 min](https://youtu.be/jt9iq60r7Rk)

<p>
  <img src="docs/1-report.png" width="200" alt="Report with the costliest habit" />
  <img src="docs/2-trade.png" width="200" alt="Trade context, tags and a note" />
  <img src="docs/3-rules.png" width="200" alt="Rules signed with the wallet and verified" />
  <img src="docs/4-wallet.png" width="200" alt="Wallet shows the app identity as verified" />
</p>

## What it does

- **Report for any wallet.** Analyze your own wallet after connecting it, paste an address, scan a wallet QR code, or
  try one of three public trader wallets. All-time PnL appears in about a second; the last 90 days of swaps load next.
- **Habits, not tips.** Each finding compares a group of your trades with the rest, for example "Buying pools less
  than an hour old: median result -68% vs -19% on your other trades". A finding is shown only when both sides have at
  least 5 trades and a Mann-Whitney rank test on the trade returns gives p < 0.05 with a clear effect size (a trade
  from the group beats a trade from the rest less than 35% or more than 65% of the time). The number of trades is
  always shown, and groups under 10 trades are marked as a small sample.
- **The money you are still sitting on.** In three of the four human-run wallets we tested, most of the loss sat in
  tokens that were never sold. Tokenlens values every open position at today's price and says it plainly, for
  example "You still hold 23 tokens bought more than a day ago that are now down a median 88%. Together they are
  -$3.4K, 74% of what you lost on these trades."
- **Trade diary.** Every trade has a context card (24-hour price change before your buy, pool age, whether it came
  right after a loss), tags such as FOMO, Tip or Revenge, and a note. Tags feed back into the findings. Notes, tags and
  rules stay on the phone.
- **Signed rules.** "No buying from a pool younger than 24 hours", "Sell a token once it is 50% below what I paid"
  and four more. The wallet signs a plain-text message with the rules; the app verifies the Ed25519 signature on the
  phone and lists every later trade of that wallet that breaks a rule, including tokens still held below the
  stop-loss.
- **Token check before you buy.** Scan or paste a token: supply and freeze authority, honeypot flag, liquidity, pool age,
  holder concentration, recent flow and an exit quote. If you have analyzed your own wallet, the check adds your own
  history, for example how your earlier buys of pools under 24 hours old ended.
- **New since last time.** The report marks trades made after your last visit.

## How CoinGecko API is used

The app talks to a small Cloudflare Worker (`proxy/`). The Worker holds the CoinGecko key as a secret, accepts only
fixed routes with validated Solana addresses, trims responses to the fields the app needs and caches them.

| CoinGecko endpoint                                                                 | Used for                                                                                              |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `/onchain/wallets/{address}/pnl`                                                   | All-time realized and unrealized PnL per token, shown first                                           |
| `/onchain/networks/solana/wallets/{address}/trades`                                | Every swap of the last 90 days (3 windows of 30 days, cursor pages of 300)                            |
| `/onchain/networks/solana/pools/multi/{pools}`                                     | Pool creation time and base and quote tokens, so the app knows the pool age at the moment of each buy |
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour?before_timestamp=`               | 25 hourly candles before each buy, to measure the price run-up you bought into                        |
| `/onchain/simple/networks/solana/token_price/{mints}`                              | Current prices to value positions that are still open                                                 |
| `/onchain/networks/solana/tokens/{mint}/info`, `/pools`, `/top_holders`, `/trades` | Token check: authorities, honeypot flag, liquidity, holders, recent flow                              |

How a report is computed (`src/features/coach/util`, covered by `npm test`):

1. Swaps are netted per transaction and token, so routing hops through intermediate tokens disappear. SOL, stablecoins
   and liquid staking tokens count as cash.
2. Buys and sells form positions at average cost. A position is closed when less than 1% of the tokens bought is left.
3. Closed positions use realized PnL. Open positions are valued at the current price and count only after 24 hours.
4. Each buy gets its context from historical data only: candles before the buy and the pool creation time.
5. "Keeping tokens that are down" is shown when at least 5 open positions older than 24 hours are losing and together
   carry at least 20% of the losses in the report.

Limits that the app states on screen:

- Up to 1,000 trades per report; candles are loaded for the 60 newest positions.
- Sells with no buy in the window (tokens bought earlier, on a launchpad curve or received by transfer) are left out
  and counted in a footnote. Rows that CoinGecko marks as anomalous are dropped. Because of this, per-token PnL can
  differ from the CoinGecko PnL endpoint for those tokens.
- Wallets with more than 50 trades per active day get a "looks like a bot" warning.

## How Solana Mobile is used

- **Mobile Wallet Adapter** (`@wallet-ui/react-native-kit`): connect, and `signMessages` for the rules. The signature
  is checked on the phone with `@solana/kit` `verifySignature`. Signing costs nothing and works with an empty wallet.
- **Verified app identity:** the app presents itself to the wallet with the Worker's https address and icon, and the
  Worker serves `/.well-known/assetlinks.json` with the app package and signing certificate, so wallets that check
  Digital Asset Links can verify who is asking for a signature.
- **Seeker identity:** the home screen shows the connected wallet's primary `.skr` domain and a "Seeker Genesis
  holder" badge when the wallet holds a Seeker Genesis Token (read from mainnet).
- **Phone-first flows:** camera QR scan for wallets and tokens, haptics on findings and signing, local storage for the
  diary and the Android share sheet.

## Setup

Requirements: Node 24, Android SDK, JDK 17, a CoinGecko API key with onchain wallet endpoints (the demo runs on the
Analyst plan).

1. Proxy:

   ```bash
   cd proxy
   npm install
   npx wrangler secret put CG_KEY
   npx wrangler deploy
   ```

   For local runs copy `proxy/.dev.vars.example` to `proxy/.dev.vars` and run `npx wrangler dev`.

   In `proxy/wrangler.toml`, set `APP_PACKAGE` to your Android package and `APP_CERTS` to the SHA-256 fingerprint of
   the certificate that signs your APK. The Worker serves them in `/.well-known/assetlinks.json`, which wallets use to
   verify the app.

2. App:

   ```bash
   npm install
   cp .env.example .env
   ```

   Set `EXPO_PUBLIC_PROXY_URL` in `.env` to your Worker URL.

3. Build and run:

   ```bash
   npx expo prebuild -p android
   cd android && ./gradlew assembleRelease
   ```

   On Windows, long C++ paths can break the native build; set `TL_CXX_DIR` to a short folder such as `D:/cx`.

   Gradle signs this build with the debug key. Sign it with your own release key:

   ```bash
   apksigner sign --ks release.jks --out tokenlens.apk android/app/build/outputs/apk/release/app-release.apk
   ```

   The published APK is signed with the project's release key, certificate SHA-256
   `59:3E:EA:99:AD:8D:B4:36:55:76:6F:30:6A:C9:6A:A0:9C:6D:7D:F7:7E:EF:9A:1F:9E:FE:92:A9:72:1F:14:39`.

4. Tests: `npm test` runs the engine and proxy tests on recorded CoinGecko responses.

## Built during the hackathon

The project started on 5 December 2026 from the Solana Mobile Expo wallet template, which provided wallet connection,
the cluster settings, the wallet tab, the wallet tools screens (hidden in this app) and the hooks that read the `.skr` domain and the Seeker Genesis
Token. Everything else was written during the hackathon: the Cloudflare proxy, the trade engine and its tests, the
Coach screens (report, trade diary, rules with signing, wallet QR scan), the token check, the link between the token
check and your own trade history, the verified app identity and the app icon.

## What was tested

- Unit tests: `npm test`, 47 tests on the engine, the statistics, address parsing, the trending list and the proxy, run on recorded CoinGecko responses.
- Release APK on an Android emulator (Android 15, x86_64) with the Mobile Wallet Adapter Fake Wallet: connect, app
  identity shown as verified, sign rules and verify the signature, add a rule from a finding and sign the updated set,
  analyze the three public wallets, open a trade and save a tag and a note, empty wallet with a sample report, token
  check, reopen a cached report and see new trades since the last visit.
- Release APK on a Realme RMX3710 phone (Android 15, arm64, 360 dp wide screen) with the Fake Wallet: connect with
  the app identity shown as verified, sign rules and verify the signature, analyze the public wallets, write a trade
  note with the keyboard open, token check.
- The engine's per-token realized PnL was compared with the CoinGecko PnL endpoint on the public wallets. Tokens
  whose full history is inside the window match within 5% or $1 in most cases, and the differences we inspected come
  from the limits above.
- Not tested: a Seeker device, Phantom, Solflare or Seed Vault, and wallet QR scanning with a real camera.

## Known issue

On realme, OPPO and OnePlus phones (ColorOS), the system can freeze an app that sits in the background. In our test on
the Realme phone this happened after about 10 seconds in the wallet: the wallet kept showing its waiting screen
because Tokenlens could not read the answer. Switching back to Tokenlens from the recent apps finished the connection.
The freeze comes from the system, not from Tokenlens, so other apps that wait for a wallet over Mobile Wallet Adapter
can run into it too.

## Data attribution

Trades, prices and pool data are powered by [CoinGecko API](https://www.coingecko.com/en/api) and
[GeckoTerminal](https://www.geckoterminal.com). Exit quotes come from Jupiter.

## License

Apache-2.0, see [LICENSE](LICENSE).
