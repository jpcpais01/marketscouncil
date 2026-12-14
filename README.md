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

Launch from the home screen for standalone mode. Use the bottom bar to switch between Explore and Starred or open Filters. The sheet previews the result count. Tap **Show markets** to apply changes or close it to discard them.

The production service worker stores the application shell. When local storage is available, the app also saves the first page from the latest successful feed refresh. Offline, you can reopen that page and filter or star markets. A timestamp identifies saved prices. Current prices, history, additional pages and external links require a connection. Browser and home-screen storage may be separate. Close all open windows of the app to let a waiting update take over.

## Local development

Use Node 22.12 or newer. Run `npm ci`, then `npm run dev`. Use `npm test` for the data and filtering tests. Run `npm run build` and `npm run preview` to check the built UI with local API middleware.

## Data

- The server reads public Gamma events ordered by 24-hour volume, 100 events at a time. Search, themes, sorting and filters work on markets in loaded events. Use the button below results to load more. Refresh returns to the first batch. The first batch refreshes every two minutes while the tab is visible.
- A market qualifies when either outcome is inside the inclusive probability range. Each card shows the matching outcome. If both match, the higher probability wins, with Yes first on a tie. The chart and daily change follow the displayed outcome. The change is in percentage points over 24 hours. History comes from Polymarket CLOB. A simple probability bar appears if history is unavailable.
- All themes are visible by default. Tap a theme to hide it. Hidden themes have an eye-off icon. Tap again to restore one. **Show all** restores hidden themes without clearing other filters.
- The three footer metrics show 24-hour volume, liquidity and time to the listed end date. Actual settlement can be later. Themes are inferred from event tags and titles.
- Explore and Starred share the same active filters, search and sort order. Use **Reset filters** to clear the filters and search.
- Stars and view preferences are stored in this browser for this site. A saved market outside the loaded feed can show its last stored price if it is closed or unavailable.
- If Gamma is unreachable on initial load and no saved page is available, the orange Sample data indicator identifies an illustrative feed with fictional prices and charts. Its links open Polymarket searches. Refresh retries the live API. Sample stars are excluded when live data is available.
- For a deployment check, request `/api/markets?page=0` and confirm JSON items and the green Live data indicator. If it returns 502, check upstream availability and network access to gamma-api.polymarket.com. The history endpoint needs clob.polymarket.com.
