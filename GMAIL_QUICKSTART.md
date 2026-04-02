# Gmail MCP Quick Start

## Status ✅

Gmail MCP integration is **installed and configured**. Ready to use after 2 quick steps.

## TL;DR Setup (5 minutes)

```bash
# 1. Enable Gmail API in Google Cloud
# Go to: https://console.cloud.google.com/
# Project: "leantime-integration"
# Enable "Gmail API" from APIs & Services → Library

# 2. Build and restart NanoClaw
cd /Volumes/RAID5/Projects/_tools/nanoclaw
npm run build

# macOS:
launchctl kickstart -k gui/$(id -u)/com.nanoclaw

# Linux:
systemctl --user restart nanoclaw

# 3. Send Kal a message → OAuth popup appears → Authorize → Done!
# Example: "@Andy Can you check my emails?"
```

## What Kal Can Do

| Task | Example |
|------|---------|
| Read emails | "@Andy What emails do I have from Alice?" |
| Search emails | "@Andy Find unread messages from last week" |
| Send emails | "@Andy Send an email to bob@example.com saying..." |
| Draft emails | "@Andy Draft a response to John's email" |
| Manage labels | "@Andy Create a label called 'Urgent'" |
| Auto-organize | "@Andy Create a filter to label GitHub emails" |
| Vacation mode | "@Andy Enable vacation mode for next week" |
| IMAP/POP | "@Andy Enable IMAP access for Apple Mail" |

## Available Tools

**18+ tools** including:
- `send_message` — Send email
- `create_draft` — Draft email for review
- `get_threads` — Search/read email threads
- `get_labels`, `create_label`, `update_label`, `delete_label`
- `create_filter`, `list_filters` — Auto-organize mail
- `download_attachment` — Get files from emails
- `update_vacation_settings` — Out-of-office
- And 10+ more settings, thread, and filter operations

See [TOOLS.md](config/gmail-mcp/TOOLS.md) for complete list.

## OAuth Flow (One-Time Setup)

1. Send Kal an email-related message
2. Browser popup opens automatically
3. Sign in with `murph@murphk.com`
4. Click "Allow"
5. Browser redirects → Done!
6. `config/gmail-mcp/credentials.json` created
7. Kal's next response includes email results

**Auto-refreshes.** Refresh token stored locally—never expires or needs re-authorization.

## Files Changed

```
.mcp.json                                    # Added Gmail MCP section
.gitignore                                   # Added credentials.json ignore rule
container/agent-runner/src/index.ts          # Added Gmail MCP to agent config
config/gmail-mcp/                            # New directory
  ├── OAUTH_CHECKLIST.md                     # Step-by-step guide
  ├── TOOLS.md                               # Complete tool reference
  ├── SETUP.md                               # Detailed setup info
  └── credentials.json                       # Auto-generated on first use
GMAIL_SETUP.md                               # This integration's full guide
```

## Build was Successful ✓

```
npm run build → TypeScript compiled successfully
```

## What's Next

1. **Enable Gmail API** in Google Cloud Console (link above)
2. **Build & Restart NanoClaw** (commands in TL;DR above)
3. **Message Kal about email** → OAuth popup → Authorize
4. **Kal can now read/send/manage emails**

## Troubleshooting

**Gmail API not enabled?**
- Go to https://console.cloud.google.com/
- Project: "leantime-integration"
- APIs & Services → Library
- Search "Gmail API"
- Click "Enable"

**OAuth popup doesn't appear?**
- Check http://localhost is in OAuth credentials' redirect URIs
- If missing, add it in Google Cloud Console

**Kal can't find tools after OAuth?**
- Restart NanoClaw again (config reload required)

**More help?** See [GMAIL_SETUP.md](GMAIL_SETUP.md) for complete guide.

---

You're ready to go! Let me know once Gmail API is enabled and when you trigger the OAuth flow.
