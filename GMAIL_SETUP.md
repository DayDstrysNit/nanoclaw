# Gmail MCP Integration - Complete Setup Summary

## ✅ What's Been Installed

The Gmail MCP server (`@gongrzhe/server-gmail-autoauth-mcp`) has been integrated into NanoClaw. This gives Kal the ability to:

- **Read & Search Emails** — Search threads, get message content, filter by from/subject/date
- **Send & Draft** — Compose emails, create drafts for your approval before sending
- **Manage Labels** — Create custom labels, organize threads
- **Manage Filters** — Auto-organize incoming mail with rules
- **Attachment Handling** — Download files from emails
- **Settings Management** — Vacation responder, forwarding, IMAP/POP access, language
- **Thread Operations** — Modify, trash, delete entire conversations

**18+ Tools** available once authorized.

## 📋 Setup Steps (You Need to Do)

### Step 1: Enable Gmail API in Google Cloud Console

Your Google OAuth app (`leantime-integration`) needs Gmail API enabled:

1. Go to: https://console.cloud.google.com/
2. Make sure you're on project: **leantime-integration**
3. Left sidebar → **APIs & Services** → **Library**
4. Search: "Gmail API"
5. Click the Gmail API result
6. Click **Enable**

**Done in ~30 seconds.** No configuration needed beyond enabling.

### Step 2: Build and Restart NanoClaw

```bash
cd /Volumes/RAID5/Projects/_tools/nanoclaw
npm run build
```

Then restart the NanoClaw service:

**macOS (using launchd):**
```bash
launchctl kickstart -k gui/$(id -u)/com.nanoclaw
```

**Linux (using systemd):**
```bash
systemctl --user restart nanoclaw
```

Wait 3-5 seconds for the service to fully restart. You'll know it's ready when:
- The terminal shows the service is running
- You can send Kal a message without errors

### Step 3: Trigger OAuth Authorization

Send Kal any message that involves email:

```
@Andy Can you check my unread emails?
```

**What happens:**
1. Kal's container starts the Gmail MCP
2. The MCP detects missing credentials
3. A browser window automatically opens
4. You'll see the Google OAuth consent screen
5. Sign in with: **murph@murphk.com**
6. Click **"Allow"** for Gmail permissions
7. The browser redirects to `localhost`

**Behind the scenes:**
- MCP captures the auth code
- Exchanges it for a refresh token
- Saves `credentials.json` in `config/gmail-mcp/`
- Connection closes
- Your agent message continues and succeeds

**⏱️ Timeout:** This should take under 2 minutes. NanoClaw has a 30-minute container timeout, so you have plenty of time.

### Step 4: Confirm It Works

After OAuth completes, Kal will respond to your original message (e.g., showing unread emails). Try:

```
@Andy What emails do I have from alice@example.com from the last week?
```

Kal will use the Gmail `get_threads` tool and show results.

## 📂 Configuration Files

### New Directory
```
config/gmail-mcp/
├── SETUP.md                  # Detailed setup guide
├── OAUTH_CHECKLIST.md        # OAuth step-by-step checklist
├── TOOLS.md                  # Complete tool reference
├── credentials.json          # ⚠️ Generated on first auth (DO NOT COMMIT)
```

### Modified Files

1. **.mcp.json** — Added Gmail MCP server definition
2. **container/agent-runner/src/index.ts** — Added Gmail to agent's MCP config

Both built successfully—no manual edits needed.

## 🔐 Security & Privacy

- **Local Credentials** — `credentials.json` stored only on your machine
- **Offline Access** — Uses refresh token; never requires re-authentication
- **Scopes** — Limited to Gmail API; no other Google services accessed
- **Isolation** — Credentials mounted only inside containers, not accessible to host
- **Never Exposed** — Credentials never appear in logs or messages

## 🛠️ Troubleshooting

### OAuth Browser Doesn't Open
- Check that `http://localhost` is an authorized OAuth redirect URI in Google Cloud Console:
  - Go to APIs & Services → Credentials
  - Click your OAuth 2.0 Client ID (Desktop app)
  - Verify `http://localhost` in Authorized redirect URIs
  - If missing, add it and save

### "Credentials not found in config/gmail-mcp"
- Hasn't completed OAuth yet
- Send another message to trigger the browser popup
- Complete the authorization flow

### Gmail API Shows as Not Enabled
- Go back to Step 1
- In Google Cloud Console Library, search "Gmail API"
- Make sure you clicked "Enable" (button should change to "Manage")

### Tools Seem Unavailable to Kal
- Restart NanoClaw again:
  ```bash
  launchctl kickstart -k gui/$(id -u)/com.nanoclaw  # macOS
  systemctl --user restart nanoclaw                 # Linux
  ```
- Process restarts are required for new MCP tools to load; agent restarts don't suffice

## 📚 Next Steps

1. **Enable Gmail API** (Step 1 above)
2. **Rebuild and restart NanoClaw** (Step 2 above)
3. **Send Kal an email-related message** to trigger OAuth (Step 3 above)
4. **Complete OAuth in the popup**
5. **Test with queries like:** "@Andy search for emails from John about the project"

## ✨ What Kal Can Now Do

### Examples

**"@Andy, did anyone send me an invoice last week?"**
- Kal uses `get_threads` to search for recent threads
- Returns matching emails with sender info

**"@Andy, draft a response to the meeting request but don't send it yet"**
- Kal uses `create_draft` 
- You review the draft
- You can ask Kal to modify before sending
- Or ask Kal to `send_message` to actually send it

**"@Andy, label all my GitHub notifications with a 'GitHub' label"**
- Kal uses `create_label` to create the label
- Kal uses `create_filter` to auto-apply it to future emails
- Or manually applies labels to existing threads

**"@Andy, set up a vacation auto-responder for next week"**
- Kal uses `update_vacation_settings`
- Returns confirmation once enabled

## 📖 For Reference

See [TOOLS.md](./TOOLS.md) for the complete list of 18+ available tools and their parameters.

---

**Questions?** Check the docs in `config/gmail-mcp/`:
- [SETUP.md](./SETUP.md) — General setup info
- [OAUTH_CHECKLIST.md](./OAUTH_CHECKLIST.md) — Step-by-step OAuth walkthrough  
- [TOOLS.md](./TOOLS.md) — Complete tool reference for Kal
