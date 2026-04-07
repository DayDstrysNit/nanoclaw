import { readEnvFile } from './env.js';
import { logger } from './logger.js';
import { openRouter } from './openrouter-client.js';
import { buildOpenRouterSystemPrompt } from './openrouter-prompt.js';
import { formatMessages } from './router.js';
import { TIMEZONE, ASSISTANT_NAME } from './config.js';
import { NewMessage } from './types.js';

function isOpenRouterConversationEnabled(): boolean {
  const env = readEnvFile([
    'OPENROUTER_CONVERSATION_ENABLED',
    'OPENROUTER_CONVERSATION_FORCE_FREE',
  ]);
  return (env.OPENROUTER_CONVERSATION_ENABLED || 'true') !== 'false';
}

function shouldForceFreeTier(): boolean {
  const env = readEnvFile(['OPENROUTER_CONVERSATION_FORCE_FREE']);
  return (env.OPENROUTER_CONVERSATION_FORCE_FREE || 'true') !== 'false';
}

export interface OpenRouterNoToolsLimits {
  maxMessages: number;
  maxChars: number;
}

export function isSafeNoToolsOpenRouterRequest(
  messages: NewMessage[],
  limits: OpenRouterNoToolsLimits,
): boolean {
  if (messages.length === 0 || messages.length > limits.maxMessages) {
    return false;
  }

  const totalChars = messages.reduce(
    (sum, message) => sum + message.content.length,
    0,
  );
  if (totalChars > limits.maxChars) return false;

  const latestMessage = messages[messages.length - 1];
  if (!latestMessage) return false;

  const content = latestMessage.content.trim().toLowerCase();
  if (!content || content.startsWith('/')) return false;

  const isTemporalQuery =
    /\b(today|tomorrow|yesterday|date|day|weekday|time|timezone|current date|current time)\b/i.test(
      content,
    ) ||
    /\bwhat\s+day\s+is\s+it\b/i.test(content) ||
    /\bwhat\s*(is|'s)?\s*the\s*date\b/i.test(content);

  if (isTemporalQuery) return false;

  const directToolTerms =
    /\b(run|command|terminal|shell|bash|zsh|script|deploy|build|compile|test|implement|refactor|patch|generate code|setup|configure|grep|search the repo|search code|git|commit|branch|merge|diff|docker|container|restart|start|stop|kill|install|browser|browse|open url|fetch|web|email|gmail|calendar|schedule|remind|task|todo|database|sql|mcp|server|logs?)\b/i.test(
      content,
    );

  const pairedToolTerms =
    /\b(read|write|edit|create|fix)\b.{0,24}\b(file|files|code|bug|repo|repository|branch|commit|task|calendar|schedule|log|logs|container|docker|database|sql)\b/i.test(
      content,
    );

  return !(directToolTerms || pairedToolTerms);
}

export function shouldTryOpenRouterConversation(
  messages: NewMessage[],
): boolean {
  if (!isOpenRouterConversationEnabled()) return false;

  return isSafeNoToolsOpenRouterRequest(messages, {
    maxMessages: 12,
    maxChars: 12000,
  });
}

export async function tryOpenRouterConversation(
  messages: NewMessage[],
  groupFolder: string,
  isMain: boolean,
): Promise<{ content: string; model: string } | null> {
  if (!shouldTryOpenRouterConversation(messages)) {
    return null;
  }

  logger.info(
    { groupFolder, messageCount: messages.length },
    'Attempting broader OpenRouter conversation route before container',
  );

  const systemPrompt = buildOpenRouterSystemPrompt({
    groupFolder,
    isMain,
    assistantName: ASSISTANT_NAME,
    timezone: TIMEZONE,
    toolsAvailable: false,
  });

  const conversationContext = formatMessages(messages, TIMEZONE);

  try {
    const response = await openRouter.createChatCompletion(
      {
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content:
              'Respond to the latest user need using only the provided conversation context. If the request requires tools or external verification, say that briefly instead of inventing work.\n\nConversation context:\n' +
              conversationContext,
          },
        ],
      },
      shouldForceFreeTier(),
    );

    const result = response.choices[0]?.message.content?.trim();
    if (!result) {
      return null;
    }

    logger.info(
      { groupFolder, model: response.model },
      'OpenRouter conversation route handled request successfully',
    );

    return { content: result, model: response.model };
  } catch (error) {
    logger.warn(
      { error, groupFolder },
      'OpenRouter conversation route failed, falling back to container',
    );
    return null;
  }
}
