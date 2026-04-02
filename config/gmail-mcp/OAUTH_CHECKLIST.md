# Gmail MCP OAuth Setup Checklist

## ✓ Prerequisites Check

Your existing Google OAuth app (project: `leantime-integration`) is set up for localhost authentication.

**Client ID:** 142273908108-ufs7r1ddvad8sm2fejmoiblfr18k3aer.apps.googleusercontent.com

## 📋 Step 1: Enable Gmail API in Google Cloud

1. Visit: https://console.cloud.google.com/
2. Select project: **leantime-integration**
3. Go to: **APIs & Services > Library**
4. Search for: **"Gmail API"**
5. Click **Enable**

Your OAuth app now has permission to request Gmail access.

## 🔐 Step 2: Trigger OAuth Authorization

The Gmail MCP will auto-authorize on first use. Here's how it works:

1. **First Message to Kal**: Send a message like: "@Andy Can you read my emails?"
2. **Browser Opens**: A browser window pops up asking to authorize
3. **Sign In**: Use `murph@murphk.com`
4. **Permissions**: Click **"Allow"** for Gmail access
5. **Done**: `credentials.json` is created automatically

**What happens behind the scenes:**
- The MCP server starts
- Detects missing `credentials.json`
- Opens browser to Google OAuth consent screen
- Captures authorization code
- Exchanges code for refresh token
- Saves `credentials.json` (never expires thanks to offline access)

## ⏱️ Timeout Note

NanoClaw has a 30-minute container timeout. The OAuth flow should complete in **under 2 minutes**.

If you don't authorize within the timeout:
- The agent will return an error
- Send another message—the MCP will try again
- Next time you'll get a fresh browser window

## 📋 Scopes Requested

The Gmail MCP requests these permissions:
- `gmail.readonly` — Read emails, threads, labels
- `gmail.modify` — Send, draft, delete, modify labels, manage filters
- `gmail.settings.basic` — Read account settings (vacation, IMAP, etc.)
- `gmail.settings.sharing` — Configure send-as aliases and delegates

## ✅ After Authorization

Once complete:
1. Check `config/gmail-mcp/` — should contain `credentials.json`
2. **No rebuild required!** Next time Kal runs, it will use the credentials
3. All 18+ Gmail tools are immediately available

## ⚠️ Important: NanoClaw OS-Level Restart

After this setup is complete, you must **restart the NanoClaw service** at the OS level:

**macOS:**
```bash
launchctl kickstart -k gui/$(id -u)/com.nanoclaw
```

**Linux:**
```bash
systemctl --user restart nanoclaw
```

This forces NanoClaw to reload the MCP configuration. Agent restarts alone won't pick up new tools.

## 🎯 Next Steps

1. Wait for this guide to confirm all setup is complete
2. Enable Gmail API in Google Cloud (Step 1 above)
3. Send Kal a message that involves email
4. Complete OAuth in the browser popup
5. Restart NanoClaw service as shown above
6. Kal can now use Gmail tools!
