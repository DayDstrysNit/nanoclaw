import { describe, expect, it, vi } from 'vitest';

vi.mock('./env.js', () => ({
  readEnvFile: vi.fn((keys: string[]) => {
    const result: Record<string, string> = {};
    for (const key of keys) {
      if (key === 'OPENROUTER_CONVERSATION_ENABLED') {
        result[key] = 'true';
      }
      if (key === 'OPENROUTER_CONVERSATION_FORCE_FREE') {
        result[key] = 'true';
      }
    }
    return result;
  }),
}));

import {
  isSafeNoToolsOpenRouterRequest,
  shouldTryOpenRouterConversation,
} from './try-openrouter-conversation.js';
import type { NewMessage } from './types.js';

function createMessage(content: string): NewMessage {
  return {
    id: 'msg-1',
    chat_jid: 'tg:test',
    sender: 'user',
    sender_name: 'Murph',
    content,
    timestamp: new Date().toISOString(),
  };
}

describe('shouldTryOpenRouterConversation', () => {
  it('allows ordinary conversational requests', () => {
    expect(
      shouldTryOpenRouterConversation([
        createMessage('Help me think through this decision.'),
      ]),
    ).toBe(true);
  });

  it('rejects requests that would need a tool-capable agent even if short', () => {
    expect(
      isSafeNoToolsOpenRouterRequest(
        [createMessage('Build a docker image.')],
        { maxMessages: 5, maxChars: 4000 },
      ),
    ).toBe(false);
  });

  it('rejects tool-heavy prompts', () => {
    expect(
      shouldTryOpenRouterConversation([
        createMessage('Read the logs and restart the container.'),
      ]),
    ).toBe(false);
  });

  it('still allows ordinary writing requests that do not need tools', () => {
    expect(
      shouldTryOpenRouterConversation([
        createMessage('Write me a short poem about spring.'),
      ]),
    ).toBe(true);
  });

  it('rejects temporal prompts that should stay on the full Kal path', () => {
    expect(
      shouldTryOpenRouterConversation([
        createMessage('What day is it today?'),
      ]),
    ).toBe(false);
  });

  it('rejects slash commands', () => {
    expect(
      shouldTryOpenRouterConversation([createMessage('/compact')]),
    ).toBe(false);
  });
});