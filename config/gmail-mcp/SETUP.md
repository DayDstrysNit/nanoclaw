# Gmail MCP Setup Guide

This directory contains credentials and configuration for the Gmail MCP server used by NanoClaw's Kal agent.

## Credentials

- `credentials.json` — Generated automatically on first use (DO NOT CHECK INTO GIT)
- `gcp-oauth.keys.json` — Google OAuth application credentials (optional, for reusing existing app)

## First-Time Setup

The Gmail MCP uses auto-auth, which means:

1. **First Trigger**: On the first agent message using Gmail tools, the MCP will detect missing credentials
2. **Auto Browser Launch**: A browser window will open asking you to authorize `murph@murphk.com` 
3. **Exchange Code**: The MCP captures the auth code and stores it as `credentials.json`
4. **Offline Access**: You're prompted for "offline access"—accept this so the agent can use email without re-authenticating

### Email Authorization Scopes

The Gmail MCP requests:
- `https://www.googleapis.com/auth/gmail.readonly` — Read email
- `https://www.googleapis.com/auth/gmail.modify` — Send, draft, label operations

## Reusing Your Google OAuth App

If you want Kal to share your existing Google OAuth app (same as Calendar MCP):

1. Check your Google Cloud Console: https://console.cloud.google.com/
2. Verify the project `leantime-integration` has these APIs enabled:
   - ✓ Google Calendar API (for calendar)
   - ✓ Gmail API (currently might be disabled)

3. To enable Gmail API:
   - Click "Enable APIs and Services"
   - Search for "Gmail API"
   - Click "Enable"

4. Done! The same credentials.json will work for both Calendar and Gmail.

## Manual Trigger (Testing)

To manually trigger OAuth setup before running the agent:

```bash
# Inside a NanoClaw container context (advanced)
npx @gongrzhe/server-gmail-autoauth-mcp
# When prompted, authorize murph@murphk.com
```

## Troubleshooting

**Credentials not being generated?**
- Ensure `GMAIL_CREDENTIALS_DIR` environment variable points to this directory
- Check file permissions: `chmod 755 /path/to/config/gmail-mcp`

**Authorization fails?**
- Make sure Gmail API is enabled in Google Cloud Console
- Delete any corrupted `credentials.json` and try again
- Check that your browser can reach `http://localhost` (redirect URI)

**"Unknown origin" error?**
- The OAuth app's redirect URIs might not include `http://localhost`
- In Google Cloud Console, update the OAuth app's authorized redirect URIs

## After Setup

Once authorized:
- `credentials.json` is created with your refresh token
- Kal can now send, read, search, and manage emails from `murph@murphk.com`
- No further pairing needed—credentials are persistent
