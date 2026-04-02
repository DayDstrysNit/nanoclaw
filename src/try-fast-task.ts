import { logger } from './logger.js';
import { openRouter } from './openrouter-client.js';
import { ASSISTANT_NAME, TIMEZONE } from './config.js';
import { buildOpenRouterSystemPrompt } from './openrouter-prompt.js';
import { formatMessages } from './router.js';
import { isSafeNoToolsOpenRouterRequest } from './try-openrouter-conversation.js';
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

  if (
    !isSafeNoToolsOpenRouterRequest(messages, {
      maxMessages: 5,
      maxChars: 4000,
    })
  ) {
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

  if (!isFastHeuristic) {
    return null;
  }

  logger.info(
    { content: latestMessage.content },
    'Intercepting as prospective fast task for Tier 2',
  );

  const systemPrompt =
    buildOpenRouterSystemPrompt({
      groupFolder: groupName,
      isMain,
      assistantName: ASSISTANT_NAME,
      timezone: TIMEZONE,
      toolsAvailable: false,
    }) +
    '\nFocus on the latest user request. Treat earlier messages only as supporting context.\n';

  try {
    const response = await openRouter.createChatCompletion(
      {
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content:
              'Respond to the latest user need using only the provided conversation context. If the request requires tools or external verification, say that briefly instead of inventing work.\n\nConversation context:\n' +
              formatMessages(messages, TIMEZONE),
          },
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
