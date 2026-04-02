# Gestalt MCP — Copy dist to NanoClaw

Run this in terminal:

```
mkdir -p /Volumes/RAID5/Projects/_tools/nanoclaw/mcp-servers/gestalt && cp -r /Volumes/Nova/Projects/_me/gestalt/mcp/dist /Volumes/RAID5/Projects/_tools/nanoclaw/mcp-servers/gestalt/dist && ls /Volumes/RAID5/Projects/_tools/nanoclaw/mcp-servers/gestalt/dist/index.js
```

Then add this to `mcp/package.json` scripts:

```
"deploy": "npm run build && cp -r dist /Volumes/RAID5/Projects/_tools/nanoclaw/mcp-servers/gestalt/dist"
```

Once the first command prints the path without error, let the NanoClaw admin agent know — it will wire up the server and restart.
