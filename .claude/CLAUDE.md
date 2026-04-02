# NanoClaw Architecture Reference

You are assisting with customizations to NanoClaw, a personal Claude agent system running Node.js on a Mac host, spawning Docker containers for agent execution.

## Critical Architecture Rules

### 1. **Agent-Runner is Dual-Sourced**
- **Template source**: `/workspace/project/container/agent-runner/src/index.ts` — the canonical version
- **Running copy**: `/Volumes/RAID5/Projects/_tools/nanoclaw/data/sessions/telegram_main/agent-runner-src/index.ts` — what actually executes in containers
- **Rule**: Changes to the template do NOT auto-propagate to running copies. You must:
  1. Edit the template
  2. Manually sync to the per-group copy (usually via sed on Mac)
  3. Restart NanoClaw with: `launchctl kickstart -k gui/$(id -u)/com.nanoclaw`

### 2. **MCP Server Configuration is Split**
- **`.mcp.json`**: Defines *which* MCP servers to run and how
- **`settings.local.json`** (path: `.claude/settings.local.json`): Allowlist of *which* servers are actually loaded
- **Rule**: A server must be in BOTH files to work. If it's only in `.mcp.json`, it fails silently.

### 3. **Path Resolution: Docker vs Mac Host**
- Paths in `.mcp.json` are evaluated **inside Docker containers**
- Mac host paths like `/usr/local/lib` don't exist inside containers
- RAID5 volumes ARE mounted inside containers at `/Volumes/RAID5`
- **Rule**: If installing packages globally on Mac (`npm install -g`), mount them from RAID5 or install inside the container, not Mac host paths

### 4. **Restart Procedure**
- Simple change? Edit files and run: `launchctl kickstart -k gui/$(id -u)/com.nanoclaw)`
- The launchd service will kill NanoClaw, garbage-collect old containers, and restart fresh
- Wait ~10 seconds for startup

## Common Patterns

**Adding a new MCP server:**
1. Add entry to `.mcp.json` with correct Docker-accessible path
2. Add server name to `enabledMcpjsonServers` array in `settings.local.json`
3. If using global npm packages, install to RAID5: `npm install --prefix /Volumes/RAID5/...`
4. Restart NanoClaw

**Changing agent-runner behavior (models, tools, routing):**
1. Edit `/workspace/project/container/agent-runner/src/index.ts` (the template)
2. Sync to per-group copy with sed or direct edit
3. Restart NanoClaw
4. Verify change with: `docker exec <container> grep "your-change" /tmp/dist/index.js`

## Key Files

- `.mcp.json` — MCP server definitions
- `.claude/settings.local.json` — MCP allowlist + permissions
- `container/agent-runner/src/index.ts` — agent runtime config (template)
- `data/sessions/telegram_main/agent-runner-src/index.ts` — running per-group copy
- `config/` subdirectories — credentials for MCP servers (Gmail, Google Calendar, etc.)

## Restart Command (Full Orchestration)
bash
launchctl kickstart -k gui/$(id -u)/com.nanoclaw
This is the master reset. Use it every time you change:
- Agent-runner source
- `.mcp.json` 
- Settings or config files
