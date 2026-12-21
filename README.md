# Auto24 Motors — Used Car Dealership Web App (Google Sheets + Apps Script)

A production-ready, zero-server Cars24-style used car dealership web app designed for GitHub Pages, Netlify, or Vercel.

## Features
- **Zero dummy data**: Inventory loads live from your Google Sheet (empty state shown cleanly until you list your first car).
- **Instant Language Toggle (EN / हिंदी)**: Always visible in the top header so local/rural customers can switch the entire interface to Hindi with one tap.
- **Single-File Dealer Config (`config/dealer.json`)**: Set your showroom name, address (English & Hindi), phone, WhatsApp, Google Maps link, Apps Script URL, and optional Google Form URL in one place.
- **Full Showroom Experience**: Search, city/budget/fuel/transmission/body-type filters, sort, shortlist, 3-car side-by-side compare, interactive EMI calculator, test drive booking, and callback form.
- **Google Drive Photo Support**: Paste standard Google Drive share links in your Sheet (`Anyone with the link`) and the app automatically converts them into direct images.

## Folder Structure
```text
auto24-dealer-portal/
├── index.html                    # Main responsive web app
├── css/styles.css                # Custom styles & animations
├── js/
│   ├── i18n.js                   # Complete English & Hindi dictionary
│   └── app.js                    # App logic, Google Sheet sync, filters, EMI
├── config/
│   └── dealer.json               # Dealer contact, location & Apps Script URL
├── apps-script/
│   └── Code.gs                   # Google Apps Script backend (doGet & doPost)
└── templates/
    └── cars_sheet_template.csv   # Blank Google Sheet header template
```

## Quick Setup (3 Steps)

### 1. Set Up Google Sheet & Apps Script
1. Create a new Google Sheet (or import `templates/cars_sheet_template.csv`).
2. Go to **Extensions → Apps Script**.
3. Copy and paste the full code from `apps-script/Code.gs` and save.
4. (Optional) Select `setupSheets` in the toolbar and click **Run** once to auto-create the `Cars` and `Inquiries` tabs with bold headers.
5. Click **Deploy → New deployment → Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
6. Authorize and copy the generated Web App URL (`https://script.google.com/macros/s/.../exec`).

### 2. Configure Dealer Details (`config/dealer.json`)
Edit `config/dealer.json` with your real showroom details:
- `brandName`, `ownerName`, `phone`, `whatsapp` (digits with country code, e.g. `919876543210`)
- `city`, `addressEn`, `addressHi`, `googleMapsUrl`
- `appsScriptUrl`: paste your deployed `/exec` URL
- `googleFormUrl` (optional): paste a Google Form link if you also want to add cars via Google Forms

### 3. Deploy Free on GitHub Pages
1. Create a new GitHub repository and upload all files from this folder.
2. Go to **Settings → Pages → Source: Deploy from a branch (`main` / root)**.
3. Your live dealership website will be ready in ~1 minute.
