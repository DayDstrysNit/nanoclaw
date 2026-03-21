/**
 * Ollama MCP Server for NanoClaw
 * Exposes local Ollama models as tools for the container agent.
 * Uses host.docker.internal to reach the host's Ollama instance from Docker.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

import fs from 'fs';
import path from 'path';

const OLLAMA_HOST = process.env.OLLAMA_HOST || 'http://host.docker.internal:11434';
const VANE_HOST = process.env.VANE_HOST || 'http://host.docker.internal:3010';
const VANE_OLLAMA_PROVIDER_ID = '6c97224f-f3c1-40b6-9446-a72745f09642';
const VANE_EMBEDDING_MODEL = 'Xenova/all-MiniLM-L6-v2';
const VANE_EMBEDDING_PROVIDER_ID = 'd125a304-a09b-4a5a-aec2-e46b8bc0107f';
const OLLAMA_STATUS_FILE = '/workspace/ipc/ollama_status.json';

function log(msg: string): void {
  console.error(`[OLLAMA] ${msg}`);
}

function writeStatus(status: string, detail?: string): void {
  try {
    const data = { status, detail, timestamp: new Date().toISOString() };
    const tmpPath = `${OLLAMA_STATUS_FILE}.tmp`;
    fs.mkdirSync(path.dirname(OLLAMA_STATUS_FILE), { recursive: true });
    fs.writeFileSync(tmpPath, JSON.stringify(data));
    fs.renameSync(tmpPath, OLLAMA_STATUS_FILE);
  } catch { /* best-effort */ }
}

async function ollamaFetch(path: string, options?: RequestInit): Promise<Response> {
  const url = `${OLLAMA_HOST}${path}`;
  try {
    return await fetch(url, options);
  } catch (err) {
    // Fallback to localhost if host.docker.internal fails
    if (OLLAMA_HOST.includes('host.docker.internal')) {
      const fallbackUrl = url.replace('host.docker.internal', 'localhost');
      return await fetch(fallbackUrl, options);
    }
    throw err;
  }
}

const server = new McpServer({
  name: 'ollama',
  version: '1.0.0',
});

server.tool(
  'ollama_list_models',
  'List all locally installed Ollama models. Use this to see which models are available before calling ollama_generate.',
  {},
  async () => {
    log('Listing models...');
    writeStatus('listing', 'Listing available models');
    try {
      const res = await ollamaFetch('/api/tags');
      if (!res.ok) {
        return {
          content: [{ type: 'text' as const, text: `Ollama API error: ${res.status} ${res.statusText}` }],
          isError: true,
        };
      }

      const data = await res.json() as { models?: Array<{ name: string; size: number; modified_at: string }> };
      const models = data.models || [];

      if (models.length === 0) {
        return { content: [{ type: 'text' as const, text: 'No models installed. Run `ollama pull <model>` on the host to install one.' }] };
      }

      const list = models
        .map(m => `- ${m.name} (${(m.size / 1e9).toFixed(1)}GB)`)
        .join('\n');

      log(`Found ${models.length} models`);
      return { content: [{ type: 'text' as const, text: `Installed models:\n${list}` }] };
    } catch (err) {
      return {
        content: [{ type: 'text' as const, text: `Failed to connect to Ollama at ${OLLAMA_HOST}: ${err instanceof Error ? err.message : String(err)}` }],
        isError: true,
      };
    }
  },
);

server.tool(
  'ollama_generate',
  'Send a prompt to a local Ollama model and get a response. Good for cheaper/faster tasks like summarization, translation, or general queries. Use ollama_list_models first to see available models.',
  {
    model: z.string().describe('The model name (e.g., "llama3.1:8b", "qwen3.5:9b", "codestral")'),
    prompt: z.string().describe('The prompt to send to the model'),
    system: z.string().optional().describe('Optional system prompt to set model behavior'),
  },
  async (args) => {
    log(`>>> Generating with ${args.model} (${args.prompt.length} chars)...`);
    writeStatus('generating', `Generating with ${args.model}`);
    try {
      const body: Record<string, unknown> = {
        model: args.model,
        prompt: args.prompt,
        stream: false,
      };
      if (args.system) {
        body.system = args.system;
      }

      const res = await ollamaFetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errorText = await res.text();
        return {
          content: [{ type: 'text' as const, text: `Ollama error (${res.status}): ${errorText}` }],
          isError: true,
        };
      }

      const data = await res.json() as { response: string; total_duration?: number; eval_count?: number };

      let meta = '';
      if (data.total_duration) {
        const secs = (data.total_duration / 1e9).toFixed(1);
        meta = `\n\n[${args.model} | ${secs}s${data.eval_count ? ` | ${data.eval_count} tokens` : ''}]`;
        log(`<<< Done: ${args.model} | ${secs}s | ${data.eval_count || '?'} tokens | ${data.response.length} chars`);
        writeStatus('done', `${args.model} | ${secs}s | ${data.eval_count || '?'} tokens`);
      } else {
        log(`<<< Done: ${args.model} | ${data.response.length} chars`);
        writeStatus('done', `${args.model} | ${data.response.length} chars`);
      }

      return { content: [{ type: 'text' as const, text: data.response + meta }] };
    } catch (err) {
      return {
        content: [{ type: 'text' as const, text: `Failed to call Ollama: ${err instanceof Error ? err.message : String(err)}` }],
        isError: true,
      };
    }
  },
);

server.tool(
  'vane_search',
  'Search the web using Vane (Perplexica) with a local Ollama model to synthesize results. Returns an AI-written answer plus source URLs. Use this to research current information, news, or anything requiring web access.',
  {
    query: z.string().describe('The search query or question to research'),
    model: z.string().optional().describe('Ollama model to use for synthesis (e.g. "llama3.1:8b", "nemotron-3-nano:latest"). Defaults to llama3.1:8b. Use ollama_list_models to see available options.'),
    optimizationMode: z.enum(['speed', 'balanced', 'quality']).optional().describe('Search optimization: speed (fastest, default), balanced, quality (most thorough)'),
  },
  async (args) => {
    const model = args.model || 'llama3.1:8b';
    const mode = args.optimizationMode || 'speed';
    log(`>>> Vane search: "${args.query}" with ${model} (${mode})`);
    writeStatus('searching', `Vane search: ${args.query}`);

    try {
      const body = {
        query: args.query,
        sources: ['web'],
        chatModel: {
          providerId: VANE_OLLAMA_PROVIDER_ID,
          key: model,
        },
        embeddingModel: {
          providerId: VANE_EMBEDDING_PROVIDER_ID,
          key: VANE_EMBEDDING_MODEL,
        },
        history: [],
        optimizationMode: mode,
        stream: false,
      };

      const res = await fetch(`${VANE_HOST}/api/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errText = await res.text();
        return {
          content: [{ type: 'text' as const, text: `Vane search error (${res.status}): ${errText}` }],
          isError: true,
        };
      }

      const data = await res.json() as {
        message?: string;
        sources?: Array<{ metadata?: { url?: string; title?: string } }>;
      };
      const answer = data.message || '(no answer returned)';
      const sourcesText = (data.sources || [])
        .slice(0, 5)
        .map((s, i) => `[${i + 1}] ${s.metadata?.title || 'Source'}\n    ${s.metadata?.url || ''}`)
        .join('\n');

      log(`<<< Vane search done: ${answer.length} chars, ${data.sources?.length || 0} sources`);
      writeStatus('done', `Vane search completed (${data.sources?.length || 0} sources)`);

      return {
        content: [{
          type: 'text' as const,
          text: `**Search Results**\n\n${answer}${sourcesText ? `\n\n**Sources:**\n${sourcesText}` : ''}\n\n[via Vane/${model}]`,
        }],
      };
    } catch (err) {
      return {
        content: [{
          type: 'text' as const,
          text: `Failed to reach Vane at ${VANE_HOST}: ${err instanceof Error ? err.message : String(err)}`,
        }],
        isError: true,
      };
    }
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
