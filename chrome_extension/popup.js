document.addEventListener('DOMContentLoaded', () => {
  const analyzeBtn = document.getElementById('analyzeBtn');
  const actionSection = document.getElementById('actionSection');
  const statusArea = document.getElementById('statusArea');
  const statusText = document.getElementById('statusText');
  const progressBar = document.getElementById('progressBar');
  const resultsArea = document.getElementById('resultsArea');
  const errorArea = document.getElementById('errorArea');
  const errorText = document.getElementById('errorText');
  const retryBtn = document.getElementById('retryBtn');
  const daysSelect = document.getElementById('daysSelect');

  const urlRegex = /googleapis\.com\/[^"'\s<>]+#(?:!|\?)([A-Za-z0-9+/]+={0,2})/gi;

  let accessToken = null;

  analyzeBtn.addEventListener('click', startAnalysis);
  retryBtn.addEventListener('click', resetUI);

  function resetUI() {
    errorArea.classList.add('hidden');
    resultsArea.classList.add('hidden');
    statusArea.classList.add('hidden');
    actionSection.classList.remove('hidden');
    progressBar.style.width = '0%';
  }

  function updateStatus(text, progressPercentage) {
    statusText.textContent = text;
    progressBar.style.width = `${progressPercentage}%`;
  }

  function showError(msg) {
    statusArea.classList.add('hidden');
    errorArea.classList.remove('hidden');
    errorText.textContent = msg;
    console.error(msg);
  }

  async function startAnalysis() {
    actionSection.classList.add('hidden');
    statusArea.classList.remove('hidden');
    errorArea.classList.add('hidden');
    
    updateStatus('Requesting authorization...', 10);

    try {
      // 1. Get Auth Token
      chrome.identity.getAuthToken({ interactive: true }, async function(token) {
        if (chrome.runtime.lastError) {
          showError(chrome.runtime.lastError.message);
          return;
        }
        accessToken = token;
        
        try {
          // 2. Search for messages
          const days = parseInt(daysSelect.value);
          const query = days === 0 ? "in:anywhere" : `newer_than:${days}d in:anywhere`;
          updateStatus(`Searching emails (${days === 0 ? 'All time' : 'Past ' + days + ' days'})...`, 20);
          const messages = await searchMessages(query);
          
          if (!messages || messages.length === 0) {
            showSuccessReport(0, {}, {});
            return;
          }

          // 3. Process each message (fetch thread, parse, label, trash)
          updateStatus(`Found ${messages.length} potential messages. Analyzing...`, 40);
          await processMessages(messages);
          
        } catch (e) {
          showError(`Failed to process emails: ${e.message}`);
        }
      });
    } catch (e) {
      showError(`Authentication error: ${e.message}`);
    }
  }

  async function apiCall(endpoint, method = 'GET', body = null) {
    const options = {
      method,
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      }
    };
    if (body) {
      options.body = JSON.stringify(body);
    }

    const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${endpoint}`, options);
    if (!response.ok) {
      throw new Error(`Gmail API Error: ${response.status} ${response.statusText}`);
    }
    
    // Some endpoints (like trash) return 204 No Content
    if (response.status === 204) return null;
    return response.json();
  }

  async function searchMessages(query) {
    let allMessages = [];
    let pageToken = '';
    
    do {
      const qs = new URLSearchParams({ q: query, maxResults: '100' });
      if (pageToken) qs.append('pageToken', pageToken);
      
      const res = await apiCall(`messages?${qs.toString()}`);
      if (res.messages) {
        allMessages = allMessages.concat(res.messages);
      }
      pageToken = res.nextPageToken;
    } while (pageToken);

    return allMessages;
  }

  async function processMessages(messages) {
    let matchCount = 0;
    const userIds = {};
    const campaignIds = {};
    const processedThreads = new Set();
    
    let processedCount = 0;

    // To process threads efficiently within limits, we fetch raw payload
    for (const msgBasic of messages) {
      processedCount++;
      updateStatus(`Analyzing ${processedCount} / ${messages.length}...`, 40 + (processedCount / messages.length) * 40);
      
      const threadId = msgBasic.threadId;
      if (processedThreads.has(threadId)) continue;
      
      const thread = await apiCall(`threads/${threadId}`);
      processedThreads.add(threadId);
      
      const threadUserIds = new Set();
      
      if (!thread.messages) continue;

      for (const msg of thread.messages) {
        // We need to get the raw body or parts
        const htmlBody = extractEmailBody(msg.payload);
        if (!htmlBody) continue;

        let match;
        // reset regex lastIndex
        urlRegex.lastIndex = 0;
        
        while ((match = urlRegex.exec(htmlBody)) !== null) {
          matchCount++;
          const base64Data = match[1];
          try {
            // Decode base64
            const decodedStr = atob(base64Data);
            const params = {};
            decodedStr.split('&').forEach(pair => {
              const parts = pair.split('=');
              if (parts.length === 2) {
                params[parts[0]] = parts[1];
              }
            });

            const campaignId = params['s1'] || "Unparsed s1 (Campaign ID)";
            const userId = params['s2'] || "Unparsed s2 (User ID)";
            const labelUid = params['s2'] ? params['s2'] : "Unknown";

            threadUserIds.add(labelUid);

            userIds[userId] = (userIds[userId] || 0) + 1;
            campaignIds[campaignId] = (campaignIds[campaignId] || 0) + 1;

          } catch (e) {
            console.warn("Decoding failed for base64:", base64Data, e);
          }
        }
      }

      if (threadUserIds.size > 0) {
        // Quarantine this thread
        updateStatus(`Quarantining thread ${threadId}...`, 80);
        for (const uid of threadUserIds) {
          const labelName = `Victim_${uid}`;
          const labelId = await getOrCreateLabel(labelName);
          await apiCall(`threads/${threadId}/modify`, 'POST', { addLabelIds: [labelId] });
        }
        await apiCall(`threads/${threadId}/trash`, 'POST');
      }
    }

    updateStatus('Finalizing results...', 95);
    showSuccessReport(matchCount, userIds, campaignIds);
  }

  function extractEmailBody(payload) {
    if (!payload) return "";
    let bodyData = "";
    
    if (payload.body && payload.body.size > 0) {
      bodyData = payload.body.data;
    } else if (payload.parts) {
      for (const part of payload.parts) {
        if (part.mimeType === "text/html") {
          bodyData = part.body.data;
          break;
        } else if (part.mimeType === "text/plain" && !bodyData) {
          bodyData = part.body.data;
        } else if (part.parts) {
          const nestedBody = extractEmailBody(part);
          if (nestedBody) bodyData = nestedBody;
        }
      }
    }

    if (bodyData) {
      // Decode base64url to string
      try {
        const base64 = bodyData.replace(/-/g, '+').replace(/_/g, '/');
        // Handle utf-8 string containing non-latin correctly:
        const decoded = decodeURIComponent(escape(window.atob(base64)));
        return decoded;
      } catch (e) {
        return "";
      }
    }
    return "";
  }

  const labelCache = {};
  async function getOrCreateLabel(name) {
    if (labelCache[name]) return labelCache[name];

    // Get all labels
    const res = await apiCall('labels');
    const existing = res.labels.find(l => l.name === name);
    
    if (existing) {
      labelCache[name] = existing.id;
      return existing.id;
    }

    // Create label if not found
    const created = await apiCall('labels', 'POST', {
      name: name,
      labelListVisibility: 'labelShow',
      messageListVisibility: 'show'
    });
    
    labelCache[name] = created.id;
    return created.id;
  }

  function showSuccessReport(matchCount, userIds, campaignIds) {
    statusArea.classList.add('hidden');
    resultsArea.classList.remove('hidden');

    if (matchCount === 0) {
      resultsArea.innerHTML = `
        <h3 class="success-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg> No Threats Found</h3>
        <p style="font-size: 0.9rem; color: var(--text-muted); margin-top: 8px;">Your inbox is clean for the past 7 days.</p>
        <button id="closeBtn" class="primary-btn" style="margin-top: 16px;">Done</button>
      `;
    } else {
      let html = `
        <h3 class="success-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg> Analysis Complete</h3>
        <p style="font-size: 0.9rem; color: var(--text-muted); margin-bottom: 12px;">Detected <b>${matchCount}</b> tracking payloads.</p>
      `;

      html += `<h4>Victim IDs (s2)</h4><ul>`;
      for (const [uid, count] of Object.entries(userIds)) {
        html += `<li><span>${uid}</span> <span class="count-badge">${count}</span></li>`;
      }
      html += `</ul>`;

      html += `<h4>Campaign Batches (s1)</h4><ul>`;
      for (const [cid, count] of Object.entries(campaignIds)) {
        html += `<li><span>${cid}</span> <span class="count-badge">${count}</span></li>`;
      }
      html += `</ul>`;

      html += `
        <p style="font-size: 0.8rem; color: var(--success); margin-top: 16px;">
          ✓ Automatically labeled and moved to Trash.
        </p>
        <button id="closeBtn" class="secondary-btn" style="width: 100%; margin-top: 16px;">Close</button>
      `;
      
      resultsArea.innerHTML = html;
    }

    document.getElementById('closeBtn').addEventListener('click', () => {
      window.close();
    });
  }

});
