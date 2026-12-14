# MarketLens

A black, glass-style dashboard for discovering and saving Polymarket markets. Built with React, Vite and two Vercel functions. No account, API key, or database is required.

## Deploy on Vercel

1. In [Vercel](https://vercel.com/new), select **Add New → Project** and import `jpcpais01/marketscouncil` from GitHub.
2. Keep the root directory at `./` and the Vite defaults. Vercel runs `npm run build`, serves `dist`, and deploys the two functions in `api/`. Leave environment variables empty.
3. Select **Deploy**. Check for the green **Live data** indicator. Subsequent pushes to `main` trigger production deployments with the default Git integration.

## Install on your phone

Open the deployed HTTPS site once while connected. Tap the download icon beside Refresh, or install through the browser.

- **iPhone** — In Safari, tap **Share → Add to Home Screen**. Enable **Open as Web App** if offered and tap **Add**.
- **Android** — In Chrome, use **⋮ → Add to Home screen → Install**.

Launch from the home screen. MarketLens requests fullscreen and keeps its controls clear of camera cutouts. Some browsers and iOS retain system indicators. Android may take time to update an existing installation’s display mode. If an older installation still uses standalone mode and supports fullscreen, tap the expand icon beside Refresh. Use the bottom bar to switch between Explore and Starred or open Filters. The sheet previews the result count. Tap **Show markets** to apply changes or close it to discard them.

The production service worker stores the application shell. When local storage is available, the app also saves the last complete market list. Offline, you can reopen that list and filter or star markets. A timestamp identifies saved prices. Current prices, history and external links require a connection. Browser and home-screen storage may be separate. Close all open windows of the app to let a waiting update take over.

## Android APK

The Android app runs the bundled React dashboard in a native WebView on Android 9 or later. Use an up-to-date Android System WebView. The app hides the system bars until you swipe from the edge. Android Back closes the filter sheet, dismisses a menu, clears a search or returns to Explore before sending the app to the background.

The APK only requests Internet access. Its Android activity serves bundled files and reads public Polymarket data over HTTPS. Links open outside the app. It has separate local stars, preferences and offline storage from the PWA. Vercel deployments update the PWA. APK updates require installing a new build with the same signing key and a higher version code.

### Build a signed APK

1. Install Node, a JDK (17 or 21), Android SDK Platform 35, Build Tools 35.0.0 and `zip`. Set `ANDROID_HOME` to the SDK root and run `npm ci`.
2. Set `LENS_KEYSTORE` to a private path outside the repo and provide `LENS_KEY_PASS` through your environment. For a first build only, create a key with `keytool -genkeypair -alias marketlens -keyalg RSA -keysize 3072 -validity 12000 -storetype PKCS12 -keystore "$LENS_KEYSTORE" -storepass:env LENS_KEY_PASS`. Back up the key and password securely.
3. Run `android/build.sh`. The output is `android/out/MarketLens.apk`. The build verifies the signature and keeps generated files out of source control.

## Local development

Use Node 22.12 or newer. Run `npm ci`, then `npm run dev`. Use `npm test` for the data and filtering tests. Run `npm run build` and `npm run preview` to check the built UI with local API middleware.

## Browsing markets

- The default preset matches **either side at 80–95%** ending in the **next 30 days**, with no liquidity limits. It hides **Sports, Crypto, Tweets and Weather**. On upgrade, the device keeps any extra themes and muted phrases previously hidden under **More** as part of its preset.
- **Hide themes** lets you toggle individual categories. Tap **Tweets** to control post-count markets independently of **Culture**. **More** includes Mentions, Esports, Stocks, Elections and other categories. Categories are estimates based on titles, tags and event metadata. Each market gets one category.
- **Hide words or phrases** under **More** accepts comma-separated terms. Type part of a tag for suggestions from loaded markets. Muted phrases match whole words in titles, options, categories and tags. **Show all** restores hidden themes and words. Tap any active filter above the results to remove it individually.
- **Either side** checks both probabilities against the inclusive range. For example, 80–95% includes 85% Yes and 85% No. If both sides qualify, the higher probability wins, with Yes first on a tie. Select **Yes** or **No** to limit the results to that outcome.
- The dashboard filters individual markets, then groups matching options from the same event. Single results with the same question ending in different “by Month Day” deadlines can also share a card. Tap an option to switch its chart, 24-hour volume, liquidity, time left, copy button and external link. Star each option separately. The listed end date can precede settlement.
- Explore and Starred share filters, search and sorting. Filters, stars, view and sort preferences are saved in this browser for this site. Search clears on reload. **Reset filters** above the results restores the preset and clears search. With the preset active, **Clear filters** requests the entire active list.

## Data

- On startup, MarketLens sends your saved end-date and liquidity bounds to Polymarket before downloading results. The default window is 30 days with no liquidity floor. The dashboard follows Gamma’s `/markets/keyset` cursors for both protocol versions until the last page. It includes open, active, tradable two-outcome markets with valid prices and removes duplicate market IDs. The loading screen reports the number collected. The list is assembled over time, so individual prices can change during loading.
- The app checks the exact date limits, probabilities, themes, volume, search terms and other filters locally. Narrowing a loaded range is instant. Widening beyond its coverage requests a new set, which you can cancel with **Use loaded range**. With both time and liquidity unrestricted, a full download can be large. Scrolling reveals 18 cards at a time before you reach the bottom, without fetching another market page. Starred searches saved markets only. A saved market outside the active list may be closed and show its last stored price.
- A completed snapshot less than two minutes old can be reused on startup if it covers the selected range. The visible app refreshes the selected range in the background after ten minutes, or on demand with Refresh. It only replaces the previous list when every page has loaded.
- The chart and daily change follow the displayed outcome. Change is in percentage points over 24 hours. History comes from Polymarket CLOB. A simple probability bar appears if history is unavailable.
- If the download fails and no complete snapshot is available, use Retry or choose Browse sample data to see illustrative prices and charts. Its links open Polymarket searches. Refresh retries the live API. Sample stars are excluded when live data is available.
- For a deployment check, request `/api/markets?catalog=1` and confirm JSON items and the green Live data indicator. If it returns 502, check upstream availability and network access to gamma-api.polymarket.com. The history endpoint needs clob.polymarket.com.
