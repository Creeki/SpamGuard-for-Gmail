# Advanced Spam Tracker for Gmail 🛡️

**Tired of feeling like your inbox is watching you?** 
Every day, scammers and sophisticated marketers send you "invisible" tracking links disguised as normal emails. The moment you open them or click a link, they know exactly who you are—leading to an endless avalanche of targeted spam. 

**Spam Tracker** is your personal, open-source privacy bodyguard. It acts as an automated security shield built exclusively for Gmail. It silently intercepts, labels, and tosses malicious tracking emails into the trash *before* they can harvest your digital footprint. 

### 🧠 Under the Hood (For the Tech-Savvy)
This tool specifically targets advanced threat actors abusing cloud infrastructure. It automatically detects, extracts, and decodes hidden **Base64 phishing payloads** embedded inside legitimate-looking URLs (e.g., `googleapis.com` links). By analyzing the attacker's query parameters, it exposes the hidden **Campaign Batch ID (s1)** and the unique **Victim User ID (s2)** they assigned to you. It then dynamically quarantines the threat into custom labels (e.g., `Victim_ID_12345`) and generates a comprehensive summary report.

*(Tags: Gmail anti-spam, phishing detection, block email trackers, open source cybersecurity, automated spam filter, Base64 payload decoder, email privacy shield, Google Apps Script spam blocker, Chrome Extension).*

---

## 🚀 1. Google Apps Script (Recommended for Everyone)
The **easiest and officially recommended** way to run Spam Tracker. It runs automatically in the background on Google's servers, requires zero maintenance, and handles Google OAuth permissions seamlessly with a single click.

### ⚙️ Quick Start (Simplest Setup)
1.  **Open Google Apps Script:** Go to [script.google.com](https://script.google.com/) and create a new project.
2.  **Copy the Code:** Select your `.gs` code file (usually `Code.gs`) and paste the entire contents of `google_apps_scripts/extract_googleapis.js` into the script editor.
3.  **Save & Authorize:** Save the project. Click the "Run" button to execute `analyzeSpamUserIds` once manually. Google will ask you to authorize the script (Click "Review Permissions" -> "Advanced" -> "Go to script").
4.  **Set a Trigger:** Click the **Triggers** icon (clock shape) on the left sidebar, then click **Add Trigger** at the bottom right:
    *   **Function to run:** `analyzeSpamUserIds`
    *   **Event source:** Time-driven
    *   **Select type of time based trigger:** Specify your preferred interval (e.g., Weekly, Daily) to automatically scan in the background.

*That's it! The script will now automatically quarantine malicious emails in the background.* By default, it scans emails from the past 7 days.

### 📧 Optional: Receive Email Summary Reports
If you also want to receive a clean summary email report in your inbox after every scan, follow these two extra steps:

1. **Set Your Email:** Find the `REPORT_EMAIL` constant at the very top of your script file and change it to your actual email address.
2. **Configure Permissions (`appsscript.json`):** 
    - Click the **Gear icon (Project Settings)** on the left sidebar.
    - Check the box **"Show 'appsscript.json' manifest file in editor"**.
    - Go back to the **Editor** (`< >` icon) and click on the newly appeared `appsscript.json` file.
    - Replace its contents entirely with the code from our `google_apps_scripts/appsscript.json` file. This explicitly grants the script permission to send emails on your behalf.

---

## 🧩 2. Chrome Extension (For Developers & Geeks)

We also provide a full-featured Chrome Extension in the `chrome_extension` folder. It offers a beautiful, highly interactive frontend UI (with custom time range settings, popup progress bars, and visual summaries) that runs locally in your browser.

**⚠️ Note:** Because modifying Gmail via a standalone extension requires restricted API scopes, this version requires you to manually configure your own Google Cloud Console project and OAuth credentials. It is intended for developers and tech-savvy users.

### ✨ Extension Features
*   **🎣 One-Click Scan:** Scans your recent emails directly from the extension UI.
*   **⏱️ Custom Time Range:** Choose to scan the past 24 hours, 7 days, 30 days, or unlimited.
*   **🗑️ Auto-Quarantine:** Instantly labels and tosses the malicious threads into the trash.

### 🛠️ Geek Setup Guide
1. Go to the [Google Cloud Console](https://console.cloud.google.com/) and create a new project.
2. Search for and **enable the Gmail API**.
3. Go to **APIs & Services -> OAuth consent screen**.
   - Select **External** and fill in the required app details.
   - **Crucial step:** Add your own email address to the **Test users** section.
4. Go to **Credentials -> Create Credentials -> OAuth client ID**.
5. Choose **Chrome Extension** as the Application type. 
6. Before continuing, get your extension Item ID by loading it in Chrome:
   - Go to `chrome://extensions/` -> Enable **Developer mode** -> Click **Load unpacked** and select the `chrome_extension` folder.
   - Copy the generated Extension ID.
7. Paste the Extension ID into the Cloud Console and create the OAuth client.
8. Copy the generated **Client ID** and paste it into `chrome_extension/manifest.json` under `"oauth2": { "client_id": "YOUR_CLIENT_ID_HERE" }`.
9. Go back to `chrome://extensions/` and click the refresh icon 🔁.
10. Click the extension icon in your toolbar, authorize it, and start scanning!

---

## 🕵️ Use Cases
- Cybersecurity researchers analyzing large-scale phishing email blasts.
- System administrators attempting to correlate and mitigate phishing attempts.
- Advanced Gmail users who receive persistent tracking spam and want to trace campaign identifiers.

## 📝 License

This project is licensed under the [MIT License](LICENSE). Feel free to use, modify, and distribute it as you see fit!

---

Contributions, issues, and feature requests are welcome!
