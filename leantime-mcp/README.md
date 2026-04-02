# Leantime MCP Server

A Model Context Protocol (MCP) server that exposes Leantime project management data to AI assistants like Claude Desktop and VS Code Copilot.

## Features

- **MCP Protocol**: Works with Claude Desktop, VS Code Copilot, and other MCP-compatible clients
- **REST API**: Also exposes endpoints for Ollama and other self-hosted AI tools
- **Full Leantime Access**: Projects, tasks, time tracking, and more

## Available Tools

| Tool | Description |
|------|-------------|
| `leantime_get_projects` | List all projects |
| `leantime_get_tasks` | Get tasks with optional filters |
| `leantime_get_my_tasks` | Get current user's assigned tasks |
| `leantime_create_task` | Create a new task |
| `leantime_update_task` | Update task status/details |
| `leantime_log_time` | Log time against a task |
| `leantime_get_timesheets` | Get time entries |

## Setup

### 1. Install dependencies

```bash
cd leantime-mcp
npm install
```

### 2. Build

```bash
npm run build
```

### 3. Configure environment

Create a `.env` file:

```env
LEANTIME_URL=http://localhost:8081
LEANTIME_API_KEY=your_api_key_here
```

### 4. Run

```bash
npm start
```

## Claude Desktop Configuration

Add to your Claude Desktop config (`~/Library/Application Support/Claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "leantime": {
      "command": "node",
      "args": ["/path/to/leantime-mcp/dist/index.js"],
      "env": {
        "LEANTIME_URL": "http://localhost:8081",
        "LEANTIME_API_KEY": "your_api_key"
      }
    }
  }
}
```

## REST API (for Ollama/self-hosted AI)

The server also exposes REST endpoints on port 3002:

```
GET  /api/projects
GET  /api/tasks?projectId=X&status=open
GET  /api/tasks/mine
POST /api/tasks
PUT  /api/tasks/:id
POST /api/time
GET  /api/timesheets
```

## Docker

The MCP server can be added to your Leantime docker-compose stack. See `docker-compose.leantime.yml` for configuration.
