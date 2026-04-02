import fs from 'fs';
import path from 'path';
import { logger } from './logger.js';
import { openRouter } from './openrouter-client.js';
import { TIMEZONE } from './config.js';
import { NewMessage } from './types.js';

export async function tryFastTask(
  messages: NewMessage[],
  groupName: string,
  isMain: boolean,
): Promise<{ content: string; model: string } | null> {
  // If the total conversation involves multiple back-and-forth, it's likely not a fast task.
  if (messages.length > 5) return null;

  // Let's only analyze the latest message for the intent
  const latestMessage = messages[messages.length - 1];
  if (!latestMessage) return null;

  const content = latestMessage.content.trim().toLowerCase();

  // Date/day/time questions should use the full Kal path, which includes
  // richer conversation context and timezone metadata.
  const isTemporalQuery =
    /\b(today|tomorrow|yesterday|date|day|weekday|time|timezone|current date|current time)\b/i.test(
      content,
    ) ||
    /\bwhat\s+day\s+is\s+it\b/i.test(content) ||
    /\bwhat\s*(is|'s)?\s*the\s*date\b/i.test(content);

  if (isTemporalQuery) {
    return null;
  }

  // Basic heuristics for simple queries that don't need Anthropic or tools
  const isFastHeuristic =
    /^(hi|hello|hey|yo)$/i.test(content) ||
    content.startsWith('what is ') ||
    content.startsWith('who is ') ||
    content.startsWith('tell me a joke') ||
    content.startsWith('translate ') ||
    content.startsWith('summarize ') ||
    content.length < 50; // Very short messages

  // But exclude commands that implies tool usage (like "run command xyz")
  const needsTools =
    content.includes('run') ||
    content.includes('deploy') ||
    content.includes('check my email') ||
    content.includes('read') ||
    content.includes('code') ||
    content.includes('file');

  if (!isFastHeuristic || needsTools) {
    return null;
  }

  logger.info(
    { content: latestMessage.content },
    'Intercepting as prospective fast task for Tier 2',
  );

  // Build the system prompt using the same files the container uses
  let systemPrompt =
    'You are Kal, a helpful, fast, and concise executive assistant.\n\n';

  const now = new Date();
  const localNow = now.toLocaleString('en-US', {
    timeZone: TIMEZONE,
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
    timeZone: TIMEZONE,
  });
  systemPrompt += `Current local reference time: ${localNow}\n`;
  systemPrompt += `Current local reference date (YYYY-MM-DD): ${localDateIso}\n`;
  systemPrompt += `Canonical timezone: ${TIMEZONE}\n\n`;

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
      `groups/${groupName}/CLAUDE.md`,
    );
    if (fs.existsSync(groupClaudePath)) {
      systemPrompt += fs.readFileSync(groupClaudePath, 'utf8') + '\n\n';
    }

    const groupInstructionsPath = path.resolve(
      process.cwd(),
      `groups/${groupName}/INSTRUCTIONS.md`,
    );
    if (fs.existsSync(groupInstructionsPath)) {
      systemPrompt += fs.readFileSync(groupInstructionsPath, 'utf8') + '\n\n';
    }
  } catch (err) {
    logger.warn({ err }, 'Failed to read group prompt files for Tier 2');
    // console.log("SYSTEM PROMPT:\n", systemPrompt);
    // console.log("SYSTEM PROMPT:\n", systemPrompt);
  }

  try {
    const response = await openRouter.createChatCompletion(
      {
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages.map((m) => ({
            role:
              m.is_from_me || m.is_bot_message
                ? ('assistant' as const)
                : ('user' as const),
            content: m.content,
          })),
        ],
      },
      true /* force free tier */,
    );

    const result = response.choices[0]?.message.content;
    if (result) {
      logger.info('Tier 2 model handled task successfully');
      return { content: result, model: response.model };
    }
  } catch (error) {
    logger.warn({ error }, 'Tier 2 fast task failed, falling back to Tier 3');
  }

  return null;
}
