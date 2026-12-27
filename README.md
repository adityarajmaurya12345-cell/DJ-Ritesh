# DJ Ritesh — Official Connect & Live Party Reviews Card

A mobile-friendly digital connect card and **permanent party reviews** page for **DJ Ritesh (Jaunpur, India)**, hosted on **GitHub Pages** and backed by a **Google Sheet** database (via Google Apps Script).

Live site: **https://adityarajmaurya12345-cell.github.io/DJ-Ritesh/**  
Direct link to Reviews page (for QR codes): **https://adityarajmaurya12345-cell.github.io/DJ-Ritesh/#reviews**

## Project Structure

- `index.html` — Main DJ connect card & interactive reviews page
- `config.js` — Single-line configuration where you paste your Google Apps Script Web App URL
- `google-apps-script/Code.gs` — Google Sheet database backend (`doGet` to read reviews, `doPost` to save new reviews safely)
- `.nojekyll` — Ensures GitHub Pages serves static files directly without Jekyll processing

## One-Time Google Sheet Setup (2 minutes)

Because GitHub Pages only hosts static files, the website saves and loads reviews through a free Google Apps Script Web App connected to your Google Sheet.

1. **Create a Google Sheet**
   - Go to [Google Sheets](https://sheets.google.com) and create a new blank spreadsheet (for example, name it `DJ Ritesh Reviews DB`).

2. **Add the Backend Script**
   - In the Google Sheet, click **Extensions → Apps Script**.
   - Delete any starter code in `Code.gs`.
   - Copy and paste the full contents of [`google-apps-script/Code.gs`](google-apps-script/Code.gs) into the editor.
   - Click **Save** (`Ctrl+S` / `Cmd+S`).

3. **Deploy as a Web App**
   - Click **Deploy → New deployment**.
   - Click the gear icon next to *Select type* and choose **Web app**.
   - Set:
     - **Execute as:** `Me`
     - **Who has access:** `Anyone`
   - Click **Deploy**, authorize the script when prompted (if Google shows an unverified warning for your own script, click *Advanced → Go to ... (unsafe) → Allow*), and copy the **Web app URL** (it ends with `/exec`).

4. **Connect the Website**
   - Open [`config.js`](config.js) in this repository (click the pencil icon on GitHub).
   - Paste your `/exec` URL into `googleSheetApiUrl`:
     ```js
     window.DJ_SITE_CONFIG = {
       djName: "DJ Ritesh",
       googleSheetApiUrl: "https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec",
       autoRefreshMs: 60000,
     };
     ```
   - Commit the change to `main`. GitHub Pages automatically redeploys in ~1 minute!

## Google Sheet Columns

The script automatically creates a `Reviews` tab with these columns on first run (or click **DJ Ritesh DB → Setup Reviews Sheet** inside the Sheet menu):

| Column | Purpose |
| --- | --- |
| `id` | Unique review identifier |
| `name` | Reviewer name |
| `event` | Event type (Wedding Sangeet, Baraat, etc.) |
| `rating` | Star rating (`1`–`5`) |
| `tags` | Selected vibe tags (JSON array or comma-separated) |
| `message` | Full review message |
| `createdAt` | Unix timestamp (ms) used for sorting newest-first |
| `dateLabel` | Human-readable date/time (IST) |

You can edit or delete any review directly inside the Google Sheet — the website reflects changes on refresh!

## Troubleshooting

- **Reviews aren't loading / sync failed:**
  - Make sure `googleSheetApiUrl` ends with `/exec` (not `/dev`).
  - Make sure the deployment's **Who has access** is set to **Anyone**.
  - Open `YOUR_EXEC_URL?action=health` in a browser tab — you should see `{"ok":true,"status":"healthy",...}`.
- **After editing `Code.gs`:**
  - Go to **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy** so the live `/exec` URL uses the updated code.
