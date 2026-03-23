/**
 * ============================================================================
 * 🛡️ ADVANCED SPAM TRACKER SETTINGS
 * ============================================================================
 * Please configure the following parameters before running the script.
 */

// 1. [Optional] Enter your real email address below IF you want to receive summary reports.
// Otherwise, no modifications are needed.
const REPORT_EMAIL = "YOUR_EMAIL_ADDRESS@example.com";

// 2. Define your search query here
// By default, it scans all emails in the past 7 days.
// You can customize it to narrow down the search (e.g., "in:spam newer_than:2d", "label:phishing")
const SEARCH_QUERY = "newer_than:7d in:anywhere";

/**
 * ============================================================================
 * END OF SETTINGS 
 * ============================================================================
 */

function analyzeSpamUserIds() {
  const threads = GmailApp.search(SEARCH_QUERY);

  if (threads.length === 0) {
    console.log(`No emails matching the query '${SEARCH_QUERY}' were found.`);
    return;
  }

  const userIds = {};
  const campaignIds = {};

  // Helper function to dynamically get or create a Label
  const getOrCreateLabel = (labelName) => {
    let label = GmailApp.getUserLabelByName(labelName);
    if (!label) {
      label = GmailApp.createLabel(labelName);
    }
    return label;
  };

  // Used to match URL patterns like https://storage.googleapis.com/.../eranewmar.html#?Z28...
  const urlRegex = /googleapis\.com\/[^"'\s<>]+#(?:!|\?)([A-Za-z0-9+/]+={0,2})/gi;

  let matchCount = 0;

  // Iterate through all searched threads
  for (const thread of threads) {
    const messages = thread.getMessages();
    const threadUserIds = new Set(); // Record all tracking User IDs contained in this thread

    for (const msg of messages) {
      const htmlBody = msg.getBody();

      let match;
      while ((match = urlRegex.exec(htmlBody)) !== null) {
        matchCount++;
        const base64Data = match[1];
        try {
          const decodedBytes = Utilities.base64Decode(base64Data);
          const decodedStr = Utilities.newBlob(decodedBytes).getDataAsString();

          const params = {};
          decodedStr.split('&').forEach(pair => {
            const parts = pair.split('=');
            if (parts.length === 2) {
              params[parts[0]] = parts[1];
            }
          });

          // Corrected analysis:
          // - s1 is highly likely an auto-incrementing phishing campaign batch number (Campaign ID)
          // - s2 is highly likely the victim's unique tracking code mapped in the database (User ID)
          const campaignId = params['s1'] || "Unparsed s1 (Campaign ID)";
          const userId = params['s2'] || "Unparsed s2 (User ID)";

          // Record this extracted ID for later use when labeling
          const labelUid = params['s2'] ? params['s2'] : "Unknown";
          threadUserIds.add(labelUid);

          userIds[userId] = (userIds[userId] || 0) + 1;
          campaignIds[campaignId] = (campaignIds[campaignId] || 0) + 1;

        } catch (e) {
          console.log("Decoding failed, the base64 format might be corrupted: " + base64Data + " | Error message: " + e.message);
        }
      }
    }

    // Task 1: Label threads containing tracking payloads with [Victim_ID] or [Victim_Unknown], and move them to trash
    if (threadUserIds.size > 0) {
      for (const uid of threadUserIds) {
        const labelName = `Victim_${uid}`;
        const label = getOrCreateLabel(labelName);
        thread.addLabel(label);
      }
      // Regardless of the ID, if it contains a tracking base, move it to trash
      thread.moveToTrash();
    }
  }

  // ======== Task 2: Generate the summary report email to send ========
  let reportBodyHtml = `<div style="font-family: sans-serif; line-height: 1.6;">`;
  reportBodyHtml += `<h3>Good morning, here are the latest anti-tracking analysis results</h3>`;
  reportBodyHtml += `<p>A total of <b>${matchCount}</b> emails containing malicious base64 parameters in cloud storage links were detected in the past 7 days.</p>`;

  let uniqueUserIds = Object.keys(userIds).filter(uid => !uid.includes("Unparsed"));

  reportBodyHtml += `<h4>📌 [Personal Identity / Victim Identifier (User ID / s2) Summary]</h4><ul>`;
  for (const [uid, count] of Object.entries(userIds)) {
    reportBodyHtml += `<li>Victim ID <b>${uid}</b> intercepted ${count} campaign batches</li>`;
  }
  reportBodyHtml += `</ul>`;

  reportBodyHtml += `<h4>🚀 [Hacker Phishing Campaign Batch Number (Campaign ID / s1) Frequency]</h4><ul>`;
  for (const [cid, count] of Object.entries(campaignIds)) {
    reportBodyHtml += `<li>Batch number <b>${cid}</b> received ${count} emails</li>`;
  }
  reportBodyHtml += `</ul>`;

  reportBodyHtml += `<br><p style="color: #666; font-size: 13px;">* All detected malicious emails containing tracking parameters have been automatically labeled with [Victim_ID] or [Victim_Unknown] for archiving, and moved to the trash.</p>`;
  reportBodyHtml += `</div>`;

  // Also print out in the execution log
  console.log(reportBodyHtml.replace(/<[^>]+>/g, '\n').replace(/\n\n+/g, '\n').trim());

  // If data is found, report to the specified email address
  if (matchCount > 0) {
    if (REPORT_EMAIL === "YOUR_EMAIL_ADDRESS@example.com") {
      console.log("⚠️ Warning: You haven't set your REPORT_EMAIL at the top of the script. The summary email was NOT sent.");
      return;
    }

    try {
      MailApp.sendEmail({
        to: REPORT_EMAIL,
        subject: `[Advanced Spam Analysis] Base64 Hidden Cloud Phishing Link Tracking Report (Intercepted ${matchCount} tracking events)`,
        htmlBody: reportBodyHtml
      });
      console.log(`Summary email successfully sent to the specified address: ${REPORT_EMAIL}`);
    } catch (e) {
      console.log("Error occurred while sending the summary email: " + e.message);
    }
  }
}
