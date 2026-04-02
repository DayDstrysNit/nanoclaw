# Gmail MCP Available Tools for Kal

Once authorized, the Gmail MCP exposes **18+ tools** for Kal to use. Below is the complete reference.

## Message Tools

### `send_message`
Send an email from murph@murphk.com

**Parameters:**
- `to` — Recipient email address(es)
- `subject` — Email subject
- `body` — Email body (plain text or HTML)
- `cc` — (optional) CC recipients
- `bcc` — (optional) BCC recipients
- `reply_to` — (optional) Reply-To address
- `in_reply_to_message_id` — (optional) Message ID to reply to

**Example use case:** "Send an email to john@example.com about the project meeting"

### `create_draft`
Create a draft email without sending

**Parameters:**
- `to`, `subject`, `body`, `cc`, `bcc` — Same as send_message
- Returns draft ID for later sending

**Example use case:** "Draft a response to the feedback but don't send it yet"

### `delete_message`
Permanently delete a message

**Parameters:**
- `message_id` — Gmail message ID

### `trash_message`
Move message to trash (recoverable)

**Parameters:**
- `message_id` — Gmail message ID

### `untrash_message`
Restore message from trash

**Parameters:**
- `message_id` — Gmail message ID

## Thread Tools

### `get_threads`
Retrieve email threads

**Parameters:**
- `query` — (optional) Gmail search query (e.g., "from:john@example.com after:2024/01/01")
- `max_results` — (optional) Limit results (default: 10, max: 100)

Returns: Thread IDs with snippet previews

**Example use case:** "Show me all threads from Alice about the budget"

### `get_thread`
Get full thread with all message content

**Parameters:**
- `thread_id` — Thread ID from get_threads
- `format` — (optional) "minimal" or "full" (default: full)

**Example use case:** "Show me the entire conversation with marketing team"

### `modify_thread`
Add or remove labels from a thread

**Parameters:**
- `thread_id` — Thread ID
- `add_labels` — (optional) Label IDs to add
- `remove_labels` — (optional) Label IDs to remove

**Example use case:** "Label this thread as 'urgent' and remove 'inbox'"

### `trash_thread`
Move entire thread to trash

**Parameters:**
- `thread_id` — Thread ID

### `untrash_thread`
Restore thread from trash

**Parameters:**
- `thread_id` — Thread ID

### `delete_thread`
Permanently delete thread

**Parameters:**
- `thread_id` — Thread ID

## Label Tools

### `get_labels`
List all labels in your Gmail account

Returns: Label IDs and names (INBOX, SENT, DRAFT, custom labels, etc.)

**Example use case:** "What labels do I have?"

### `create_label`
Create a new custom label

**Parameters:**
- `name` — Label name (e.g., "Project-X", "Client-ABC")

**Example use case:** "Create a label called 'Product-Launch'"

### `update_label`
Rename or modify a label

**Parameters:**
- `label_id` — Label ID
- `name` — (optional) New label name
- `label_list_visibility` — (optional) "labelShow" or "labelHide"
- `message_list_visibility` — (optional) "show" or "hide"

### `delete_label`
Delete a custom label

**Parameters:**
- `label_id` — Label ID

**Note:** Cannot delete system labels (INBOX, SENT, etc.)

## Attachment Tools

### `download_attachment`
Download attachment from a message

**Parameters:**
- `message_id` — Message containing the attachment
- `attachment_id` — Attachment ID
- `output_path` — (optional) Where to save locally

Returns: Base64-encoded attachment data + metadata

**Example use case:** "Download the invoice from the latest email from accounting@company.com"

## Filter Tools

### `create_filter`
Create an email filter rule

**Parameters:**
- `criteria` — Filter rules (from, subject, hasAttachment, etc.)
- `action` — Action to apply (addLabel, archive, markAsRead, etc.)

**Example use case:** "Create a filter to automatically label emails from notifications@github.com as 'GitHub'"

### `list_filters`
Get all existing email filters

### `delete_filter`
Remove an email filter

**Parameters:**
- `filter_id` — Filter ID

### `create_filter_from_template`
Create a filter from a preset template

**Parameters:**
- `sender_email` — Email to filter from
- `template_type` — "archive", "label", "trash", etc.

## Settings Tools

### `get_vacation_settings`
Check current vacation auto-responder status

Returns: Enabled/disabled, message text, start/end dates

### `update_vacation_settings`
Enable or disable vacation auto-responder

**Parameters:**
- `enabled` — true/false
- `start_time` — (optional) ISO date when auto-responder starts
- `end_time` — (optional) ISO date when auto-responder ends
- `response_subject` — (optional) Vacation email subject
- `response_body` — (optional) Vacation email message
- `restrict_to_contacts` — (optional) Only send to contacts

**Example use case:** "Enable vacation mode with this message while I'm away"

### `get_pop_imap_settings`
Check POP/IMAP access configuration

### `update_pop_imap_settings`
Enable or disable POP/IMAP

**Parameters:**
- `enable_imap` — true/false
- `enable_pop` — true/false
- `pop_behavior` — "archive", "delete", or "leave_in_inbox"

### `get_forwarding_settings`
Check email forwarding configuration

### `update_forwarding_settings`
Set up email auto-forwarding

**Parameters:**
- `forward_to` — Email address to forward to
- `disposition` — "archive", "delete", or "leave_in_inbox"

### `get_language_settings`
Get account language/display settings

### `update_language_settings`
Change account language

**Parameters:**
- `display_language` — Language code (e.g., "en", "fr", "de")

## Search Capabilities

Most read tools support Gmail search syntax:
- `from:sender@example.com` — From specific sender
- `to:recipient@example.com` — To specific recipient
- `subject:keywords` — Subject contains keywords
- `after:2024/01/01`, `before:2025/12/31` — Date range
- `has:attachment` — Messages with attachments
- `is:unread`, `is:starred`, `is:important` — Message status
- `label:LabelName` — Messages with specific label
- Combine with AND/OR: `from:alice OR from:bob`

**Example use case:** "Find all unread messages from 2025 with attachments"

## Common Workflows Kal Can Handle

1. **Email Triage**
   - Read incoming threads
   - Search by sender/subject/date
   - Apply labels and filters
   - Archive or delete

2. **Drafting Assistance**
   - Create draft responses
   - Review before sending
   - You approve before Kal sends

3. **Auto-Responder Management**
   - Enable vacation mode
   - Set start/end dates
   - Customize response message

4. **Email Organization**
   - Create and manage labels
   - Set up automatic filters
   - Move threads to appropriate folders

5. **Forwarding & Access**
   - Configure POP/IMAP for mail clients
   - Set up auto-forwarding
   - Delegate inbox to team members (via settings)

## Tool Availability

All 18+ tools are available once `credentials.json` is generated via OAuth. Tools are invoked by Kal naturally in response to your requests—no special syntax needed.

**Example conversation:**
- You: "@Andy Can you check if I got any emails about the Q2 budget?"
- Kal: Uses `get_threads` with query="subject:Q2 budget"
- Kal: Returns matching threads
- You: "@Andy Send a response saying we'll discuss next week"
- Kal: Uses `send_message` to draft and send

## Credentials Location

- **Production:** `config/gmail-mcp/credentials.json` (auto-generated)
- **Scopes:** `gmail.readonly`, `gmail.modify`, `gmail.settings.basic`, `gmail.settings.sharing`
- **Access:** Offline (refresh token, never expires)

## Troubleshooting Tool Failures

If a tool returns an error:

1. **"Credentials not found"** → OAuth not completed yet
   - Send a message to trigger auth
   - Authorize in the browser popup
   - Try again

2. **"Invalid label ID"** → Call `get_labels` first to find correct ID
   - Labels have internal IDs different from display names
   - Use the ID returned by `get_labels`

3. **"Permission denied"** → Scopes mismatch
   - Delete `credentials.json` and re-authorize
   - Scopes should include `gmail.modify`

4. **"Unknown origin"** → OAuth redirect mismatch
   - Check Google Cloud Console OAuth settings
   - Ensure `http://localhost` is an authorized redirect URI

---

**Ready to authorize?** Follow OAUTH_CHECKLIST.md to enable Gmail API and trigger the OAuth flow.
