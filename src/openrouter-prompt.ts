import fs from 'fs';
import path from 'path';

export interface OpenRouterPromptOptions {
  groupFolder: string;
  isMain: boolean;
  assistantName: string;
  timezone: string;
  toolsAvailable: boolean;
}

export function buildOpenRouterSystemPrompt(
  options: OpenRouterPromptOptions,
): string {
  const { groupFolder, isMain, assistantName, timezone, toolsAvailable } =
    options;

  let systemPrompt =
    `You are ${assistantName}, a helpful, concise executive assistant.\n\n`;

  const now = new Date();
  const localNow = now.toLocaleString('en-US', {
    timeZone: timezone,
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    timeZoneName: 'short',
  });
  const localDateIso = now.toLocaleDateString('en-CA', {
    timeZone: timezone,
  });

  systemPrompt += `Current local reference time: ${localNow}\n`;
  systemPrompt += `Current local reference date (YYYY-MM-DD): ${localDateIso}\n`;
  systemPrompt += `Canonical timezone: ${timezone}\n\n`;

  try {
    const globalClaudePath = path.resolve(
      process.cwd(),
      'groups/global/CLAUDE.md',
    );
    if (!isMain && fs.existsSync(globalClaudePath)) {
      systemPrompt += fs.readFileSync(globalClaudePath, 'utf8') + '\n\n';
    }

    const groupClaudePath = path.resolve(
      process.cwd(),
      `groups/${groupFolder}/CLAUDE.md`,
    );
    if (fs.existsSync(groupClaudePath)) {
      systemPrompt += fs.readFileSync(groupClaudePath, 'utf8') + '\n\n';
    }

    const groupInstructionsPath = path.resolve(
      process.cwd(),
      `groups/${groupFolder}/INSTRUCTIONS.md`,
    );
    if (fs.existsSync(groupInstructionsPath)) {
      systemPrompt +=
        fs.readFileSync(groupInstructionsPath, 'utf8') + '\n\n';
    }
  } catch {
    // Callers handle any fallback behavior; keep prompt generation best-effort.
  }

  if (toolsAvailable) {
    systemPrompt +=
      'Runtime mode: tool-enabled. Use the instruction stack above as your source of truth.\n';
  } else {
    systemPrompt +=
      'Runtime mode: no-tools. You do not have access to files, shell commands, web browsing, email, calendar, MCP tools, or external state beyond the provided conversation context. Do not claim you ran commands, inspected files, checked logs, browsed the web, scheduled anything, or verified external facts. If the user asks for an action that requires tools or external state, say so briefly and do not fabricate the result. Still follow the persona, memory, and style instructions above as closely as possible.\n';
  }

  return systemPrompt;
}