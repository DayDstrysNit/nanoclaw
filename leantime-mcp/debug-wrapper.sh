#!/bin/bash
echo "$(date): Starting Leantime MCP Server" >> /tmp/leantime-mcp.log
export LEANTIME_URL="http://localhost:8081"
export LEANTIME_API_KEY="lt_wE10cvHtBhXqSq9e892aKqJbNofcEOMR_S8PagrLZkGaGFPDaT9VNIA0JZBLajB25"
export LEANTIME_USER_ID="1"
/usr/local/bin/node /Volumes/T7/Projects/_tools/leantime/leantime-mcp/dist/index.js >> /tmp/leantime-mcp.log 2>&1
