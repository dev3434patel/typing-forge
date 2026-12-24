# Google AdSense setup for SparowType

This guide takes you from "no AdSense account" to "ads earning on sparowtype", in order.
The code side is already done. SparowType's publisher ID (`ca-pub-3257664301441929`) is
built in, so every deployment already carries the verification tag and `ads.txt`. Ads
themselves only appear once you add slot IDs (Step 7). `VITE_ADSENSE_DISABLED=true` builds an
ad-free site with no ad code at all.

## What you get

| Placement | Where it shows | Size | Env variable |
|---|---|---|---|
| Left rail | Left page gutter on laptops and desktops (mouse/trackpad), wherever the page leaves room | 160×600, or 120×600 on ordinary laptops | `VITE_ADSENSE_SLOT_RAIL_LEFT` |
| Right rail | Right page gutter, same rules | same | `VITE_ADSENSE_SLOT_RAIL_RIGHT` |
| In-content | Between sections on About, Touch typing, Average typing speed and the Games hub | 300×250 phone, 728×90 tablet and up | `VITE_ADSENSE_SLOT_IN_CONTENT` |
| Results | Below the result after a finished typing test | same | `VITE_ADSENSE_SLOT_RESULTS` |
| Footer band | Above the footer on every page that allows ads, phones included. On typing pages it sits over 150 px below the keyboard, and it steps aside while the results unit shows | same | `VITE_ADSENSE_SLOT_FOOTER` |

Rules the code enforces for you:

- **Rails stay on screen while you type.** They sit in the far side gutters, well away
  from the passage and keyboard, so they keep earning during a test. Ads are never hidden
  with CSS: AdSense forbids hiding ad units (`display:none`).
- **No ads where accidental clicks are likely:** none inside games (`/games/<id>`), race and
  Arena rooms, Ranked, Classroom, Keyboard Lab, sign-in, the offline page, or pages
  without content of their own (Settings, Profile, admin, certificate check, "Page not found"). On typing pages
  (Test, Learn, Lessons, Race lobby, Studio) only the side rails, the post-test results
  unit and the footer unit are allowed. Nothing is ever placed beside the passage or on-screen keyboard.
- **Rails never touch content.** They render only if they fit 24 px clear of the page's main
  column, at 160 px or else 120 px wide; otherwise they don't render at all.
- **No layout shift.** Every slot reserves its final size before the ad loads. Empty
  (unfilled) units collapse, which AdSense explicitly allows.
- **Lazy loading.** Google's script loads only after the opening animation has finished and
  the browser is idle, and each unit is requested only when it is within 300 px of the screen.
- **No refresh spam.** The same placement is never requested again within 30 seconds.
- **Labelled.** Each unit has a small "Advertisement" label (an allowed label).

**Your domain:** `darvikstore.in`. Vercel serves it at `https://www.darvikstore.in/` and
redirects the bare domain there; AdSense accepts that redirect. Every URL below uses it.

## Step 0. Point darvikstore.in at the site (Vercel)

1. Vercel > the `typing-forge` project > **Settings > Domains** > add `darvikstore.in`.
   Also add `www.darvikstore.in`. One redirects to the other (currently the bare domain
   redirects to `www`); one canonical address matters to AdSense and search.
2. At the registrar where you bought the domain, open its DNS settings and create the records
   Vercel shows on that page. Usually that is an `A` record for `@` pointing to Vercel's IP
   and a `CNAME` for `www` pointing to Vercel's DNS name. Copy the exact values from Vercel,
   because they can differ per project.
3. Wait until Vercel shows **Valid Configuration** for both names. HTTPS is issued automatically.
4. The canonical site URL `https://www.darvikstore.in/` is already set in `vercel.json`
   (`--site-url`), so canonical links, `sitemap.xml` and the `Sitemap:` line in `robots.txt`
   use it. If you ever change the domain, change it there.
5. Open <https://darvikstore.in/> and check the site loads over HTTPS.

## Step 1. Before you apply

AdSense reviews the site before approving it. Make sure, on the live domain:

1. The site is on its **own domain**, `darvikstore.in` (Step 0). AdSense needs a
   top-level domain you control, and `ads.txt` must sit at the domain root. Don't apply with a
   `*.vercel.app` or `user.github.io/typing-forge/` address.
2. The **Privacy** page (`/privacy`) and **Terms** page are reachable from the footer
   (they already are).
3. There is enough original text content. The About, Touch typing guide and Average typing
   speed pages help here.
4. `robots.txt` allows Google (it already allows every crawler).

## Step 2. Create the AdSense account

1. Go to <https://adsense.google.com/start/> and sign in with the Google account that
   should own the earnings.
2. Enter your site URL: `darvikstore.in`, choose your country and accept the terms.
3. Fill in **Payments > Payments info**: your name and address exactly as on your bank
   account. Tax information is requested in the same section; fill it in when asked.
4. Copy your **publisher ID**. It appears in **Account > Settings > Account information** as
   `pub-XXXXXXXXXXXXXXXX`. In code it is used as `ca-pub-XXXXXXXXXXXXXXXX` (same 16 digits).

## Step 3. Publisher ID in the build (already done)

`ca-pub-3257664301441929` is the default in `build/ads-config.mjs`, so you don't need to set
anything. To use a different account, set this environment variable where the site is
built, then redeploy:

```
VITE_ADSENSE_CLIENT=ca-pub-XXXXXXXXXXXXXXXX
```

- **Vercel:** Project > Settings > Environment Variables > add it for *Production*, then
  redeploy (Deployments > ⋯ > Redeploy).
- **PHP hosting (`npm run build:hosting`):** put it in a `.env.production.local` file in the
  project root before building, then upload the new `hosting-build/public_html`.
- **Local test:** `VITE_ADSENSE_CLIENT=ca-pub-… npm run dev`. Development builds request
  test ads (`data-adtest="on"`) so you never record fake impressions.

With the publisher ID in place, the build already:

- adds `<meta name="google-adsense-account" content="ca-pub-…">` to every page, which is
  what AdSense's **site verification** reads, and
- publishes `/ads.txt` containing
  `google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0`
  (`f08c47fec0942fa0` is Google's fixed certification ID).
  If you later join another ad network, create `public/ads.txt` by hand with *all* lines;
  the build then uses your file instead of generating one.

Check both after deploying: open <https://www.darvikstore.in/ads.txt> and view the page
source of <https://www.darvikstore.in/> (look for `google-adsense-account`).

## Step 4. Verify the site and request review

1. In AdSense open **Sites**, click `darvikstore.in`, choose **Meta tag** as the verification
   method (the tag is already on every page), tick **I've placed the HTML meta tag** and click
   **Verify**. The **Ads.txt snippet** method also works, because `/ads.txt` is live too.
2. Tick **I've placed the code** / **Request review**.
3. Review usually takes from a few days to a few weeks. You get an email. While waiting,
   don't change the domain and keep the site online.
4. `ads.txt` status in **Sites** may say "Not found" for a day or two after deploying;
   that's normal while Google re-crawls.

## Step 5. Set up consent (EEA, UK, Switzerland) and US privacy messages

Google requires a **Google-certified consent management platform (CMP)** for visitors in the
EEA and UK (since 16 January 2024) and Switzerland (since 31 July 2024). Without one,
those visitors get only limited or no ads. Google's own **Privacy & messaging** CMP is
certified and free, and it is served by the same AdSense script the app already loads,
so no code is needed:

1. AdSense > **Privacy & messaging** > **European regulations** > **Create message**.
2. Select your site, set the language, and paste your privacy policy URL:
   `https://www.darvikstore.in/privacy`.
3. Choose **Consent** and **Manage options** buttons (keep "Do not consent" available if you
   want the cleanest compliance). Style it to match the dark theme if you like.
4. Leave Google's **"Privacy and cookie settings" link** on. The app also adds a
   **"Privacy and cookie choices"** button to the footer and the Privacy page for visitors
   in the EEA, UK and Switzerland; it reopens Google's message so they can change or
   withdraw consent.
5. **Publish** the message.
6. Optional but recommended: **Privacy & messaging > US state regulations** > create and
   publish the "Do not sell or share my personal information" message.

## Step 6. Privacy policy

Already done in code: when a publisher ID is set, `/privacy` gains an **Advertising and
cookies** section that discloses Google AdSense, third-party vendor cookies, personalised
ads, the opt-outs (Google My Ad Center, aboutads.info), Google's partner-sites policy link
and the consent controls. Builds without ads keep the original text. If you add
another ad or analytics vendor later, add it to that section.

## Step 7. Create the ad units and add their IDs

In AdSense > **Ads** > **By ad unit** > **Display ads**, create one unit per placement:

| Name it | Ad size | Then set | SparowType's unit (built in) |
|---|---|---|---|
| `sparow-rail-left` | **Responsive** | `VITE_ADSENSE_SLOT_RAIL_LEFT` | `9746899907` |
| `sparow-rail-right` | **Responsive** | `VITE_ADSENSE_SLOT_RAIL_RIGHT` | `8761121298` |
| `sparow-in-content` | **Responsive** | `VITE_ADSENSE_SLOT_IN_CONTENT` | `5141440482` |
| `sparow-results` | **Responsive** | `VITE_ADSENSE_SLOT_RESULTS` | `7120736568` |
| `sparow-footer` | **Responsive** | `VITE_ADSENSE_SLOT_FOOTER` | `2515277144` |

SparowType's own units were created on 23 Dec 2026 and are built in as defaults
(`build/ads-config.mjs`), so no environment variables are needed for darvikstore.in.
A set variable overrides its default, and setting one to an empty value turns that
placement off. A build with a different `VITE_ADSENSE_CLIENT` gets none of these IDs and
needs its own.

After creating each unit, AdSense shows code containing `data-ad-slot="1234567890"`.
Copy only that number into the matching variable. You do **not** paste Google's code
anywhere: the app builds the correct `<ins>` element itself (responsive units are given
an exact size with CSS, the method Google documents for responsive units).

Optional: `VITE_ADSENSE_STICKY_RAIL=right` makes the right rail stay in view while
scrolling. AdSense allows only **one** sticky manual unit, desktop only, 300 px wide or
less, so only one side can be sticky; the setting accepts `left`, `right` or `none`.

Redeploy after adding the IDs. Ads appear once the site is approved; before that, units
show blank space that collapses.

## Step 8. Auto ads versus manual units (read this before turning Auto ads on)

The masterarc.com screenshots show Google **Auto ads** overlay formats: the collapsible
**side rails** and the **bottom anchor** with the ⌃/⌄ handle. They look great on a blog,
but on a typing app they have two problems:

1. **The app can't control where they land.** Auto ads are placed by Google, and hiding
   them yourself breaks AdSense policy. The anchor would sit over the bottom of the
   screen, next to the keyboard, during every test.
2. **They float over content**, including the on-screen keyboard on smaller screens.
   That is exactly the accidental-click risk that gets accounts limited.

SparowType's manual rails give you the same left/right look while staying clear of the
typing area. Recommended settings in AdSense > **Ads** > **By site** > your site > ✏️:

- **Auto ads: off** (recommended), or
- if you want extra inventory: Auto ads **on**, but under **Overlay formats** switch
  **Anchor ads**, **Side rail ads** and **Vignette ads** **off**, keep **Ad load** low, and
  under **Page exclusions** exclude the typing pages (`/`, `/typing-test`, `/lessons`,
  `/learn`, `/race`, `/ranked`, `/games/*`, `/arena/*`, `/keyboard-lab`). Note that page
  exclusions only apply to the page that was first loaded; in-app navigation is not
  re-checked, which is another reason to prefer Auto ads off.

If you still decide to enable the anchor, do it knowing it sits beside the keyboard.

## Step 9. Check it is working

1. Visit the live site on a laptop or desktop window about 1530 px or wider. Rails appear in the
   side gutters after a moment and stay there while you type. Finish the test: a unit
   appears under the result.
2. Visit `/about` on a phone: one unit between sections, one above the footer. The test
   page has the footer unit too.
3. Open a game: no ads at all.
4. Browser DevTools console should show no "Content Security Policy" errors. The app's
   security headers (`vercel.json`, `public/_headers`, and the generated PHP `.htaccess`)
   already allow Google's ad and consent scripts. Builds without a publisher ID add a
   strict `<meta>` policy, so they keep the original lockdown.
5. In AdSense > **Sites**, `ads.txt` should show **Authorised** within a few days.

## Policy do's and don'ts (keep the account safe)

- Never click your own ads, and don't ask anyone to click them ("support us by clicking").
- Don't move an ad slot next to the typing area, the keyboard, game controls or the
  Next test / Restart buttons. Keep the placement rules in `src/lib/ads/placement-policy.ts`.
- Don't hide, cover or overlap ads, and don't add more than one sticky manual unit.
- Don't put ads in emails, the PWA's offline page or pop-ups.
- Keep total ad space smaller than content on every page.
- Use `VITE_ADSENSE_TEST_MODE=true` for any staging or preview deployment.
- Kill switch: `VITE_ADSENSE_DISABLED=true` turns every ad off without deleting the IDs.

## Reference

- AdSense program policies: <https://support.google.com/adsense/answer/48182>
- Ad implementation policies (no hidden ads): <https://support.google.com/adsense/answer/1354736>
- Sticky ad rules for manual units: <https://support.google.com/adsense/answer/10734935>
- Certified CMP requirement: <https://support.google.com/adsense/answer/13554116>
- AdSense and Content Security Policy: <https://support.google.com/adsense/answer/16283098>

Code: `src/lib/ads/` (config, placement policy, loader),
`src/components/ads/` (slots, rails, consent link), `build/ads-config.mjs` and
`build/ads-plugin.ts` (ads.txt, verification tag, CSP).
