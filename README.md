# Arc Activity

A simple, private dashboard for understanding Arc community activity and points. Paste a points-history export to see post counts, event attendance, club joins, and the exact points from every activity.

## Use it

Open **index.html** in a modern browser. No installation, account, API key, or internet connection is needed.

1. Copy the full points-history list from your community profile.
2. Select **Import history**, paste the text, or choose a `.txt` / `.csv` file.
3. Select **Read my history**, check the import summary, then open your dashboard.

**Try a demo** uses clearly labeled fictional activity. The public app starts empty and contains no personal history.

## What you can see

- Total recorded points; posts published, events attended, and clubs joined.
- Comments, videos, reading, event registrations, daily active days, and days with any activity.
- Charts by month, week, or day, with separate categories and points/activity-count views.
- Date and category filters, period totals, searchable history, sorting, and pagination.
- CSV history export, a PNG/SVG chart photo for sharing, and a self-contained HTML report with your imported history.
- Responsive layouts and light/dark themes.

**Save chart photo** opens a preview using your current dates, activity filter, and chart view. Choose **Midnight** or **Paper**, edit the title, optionally add your name or @handle, then download a sharp 3200-pixel-wide PNG or a vector SVG. Image height adapts to include the full category summary. The photo style is independent of the dashboard theme. History search affects CSV exports; it does not change the chart photo.

## How the numbers work

Points come directly from the export. An `x3` record counts as three activities; its listed point value is already the record total and is not multiplied again. Zero-point actions and deductions are retained. Event registrations, online attendance, in-person attendance, club joins, and onboarding remain distinct.

**Daily active days** counts distinct dates with a **Daily Active** record. **Days with activity** counts distinct dates with any imported activity, including zero-point actions. Multiple records or an `x` count on the same date do not add extra days. Both counts follow your dashboard filters.

Unknown activity names stay as their own categories. Activity titles do not determine categories. Malformed entries produce line-numbered warnings, so you can review text that was not imported. Exact repeats are flagged and kept by default; removal is an explicit import option because identical records can be valid. Week boundaries are Mondays, calculated in UTC.

This is an independent community tool, not a live Arc profile connection. Totals cover only the history you import. It cannot verify attendance or recover missing profile entries.

## Privacy

The app processes history in browser memory. It uses no analytics, external scripts, remote fonts, network requests, cookies, or browser storage. Reloading the clean app clears the imported history. **Save my report** creates an HTML file containing your history: keep that report private. Do not publish it in place of the clean `index.html`.

The repository includes only synthetic test examples. No personal points-history exports are included.

## Develop

Use Node.js 22.21.1 or newer (Node 24 recommended).

```sh
npm ci
npm run build
npm test
npm run check
```

The browser app itself has no runtime dependencies. `jsdom` is a development dependency used to test UI behavior without network access.

Edit `src/template.html` for HTML/CSS, `src/points-core.js` for parsing and aggregation, `src/share-card.js` for the chart photo, and `src/app.js` for interactions. `npm run build` assembles these into the standalone `index.html`; `npm run check` verifies the committed file matches its sources. Tests cover parsing, counts, zero and signed points, date validation, CSV round trips, duplicate handling, UTC periods, import flows, filters, photo previews, downloads, and saved reports.

## Hosting

On **Vercel**, import the repository using its root directory. The committed `vercel.json` selects the **Other** framework, runs `node scripts/build.cjs --deploy`, and publishes `dist`. It skips dependency installation because this build uses only Node.js built-ins. Development dependencies such as `jsdom` are needed for tests, not deployment.

The deployment build generates `index.html` and `dist/index.html`. Only `dist` is published, keeping source files, tests, and development files outside the served directory. Run the same deployment command locally to prepare the static output for another host.

For any static hosting service, upload the generated `index.html` or serve the contents of `dist`. No server code is required. The same standalone HTML file can also be downloaded and opened locally.
