import { readEnvFile } from './env.js';
import { logger } from './logger.js';

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const SITE_REFERER = 'https://murphk.com';
const SITE_NAME = 'NanoClaw';

export interface OpenRouterMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OpenRouterRequest {
  model?: string;
  messages: OpenRouterMessage[];
  temperature?: number;
  max_tokens?: number;
}

export interface OpenRouterResponse {
  id: string;
  model: string;
  choices: Array<{
    message: OpenRouterMessage;
    finish_reason: string;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
    total_cost?: number;
  };
}

export class OpenRouterClient {
  private apiKey: string;
  private defaultModel: string;
  private maxCostPerRequest: number;
  private cachedFreeModels: string[] | null = null;
  private lastModelFetchTime: number = 0;
  private CACHE_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

  constructor() {
    const env = readEnvFile([
      'OPENROUTER_API_KEY',
      'OPENROUTER_DEFAULT_MODEL',
      'OPENROUTER_MAX_COST_PER_REQUEST',
    ]);

    this.apiKey = env.OPENROUTER_API_KEY || '';
    this.defaultModel =
      env.OPENROUTER_DEFAULT_MODEL || 'google/gemini-2.0-flash-lite-001';
    this.maxCostPerRequest = parseFloat(
      env.OPENROUTER_MAX_COST_PER_REQUEST || '0.05',
    );

    if (!this.apiKey) {
      logger.warn(
        'OPENROUTER_API_KEY is missing. OpenRouterClient will fail on requests.',
      );
    }
  }

  /**
   * Fetches and caches the list of models that are currently 100% free on OpenRouter.
   * Caches the list for 24 hours to avoid rate limits on the models endpoint.
   */
  async getFreeModels(): Promise<string[]> {
    if (
      this.cachedFreeModels &&
      Date.now() - this.lastModelFetchTime < this.CACHE_TTL_MS
    ) {
      return this.cachedFreeModels;
    }

    try {
      logger.debug('Fetching current free models from OpenRouter');
      const response = await fetch(`${OPENROUTER_BASE_URL}/models`, {
        headers: { Authorization: `Bearer ${this.apiKey}` },
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch models: ${response.status}`);
      }

      const data = (await response.json()) as {
        data: Array<{
          id: string;
          pricing: { prompt: string; completion: string };
        }>;
      };

      const freeModels = data.data
        .filter((m) => m.pricing.prompt === '0' && m.pricing.completion === '0')
        .map((m) => m.id);

      if (freeModels.length > 0) {
        this.cachedFreeModels = freeModels;
        this.lastModelFetchTime = Date.now();
        logger.info(
          { freeModelCount: freeModels.length },
          'Updated OpenRouter free models cache',
        );
      }

      return freeModels;
    } catch (error) {
      logger.error(
        { error },
        'Failed to fetch free models from OpenRouter, falling back to cache or default',
      );
      return this.cachedFreeModels || ['google/gemini-2.0-flash-lite-001'];
    }
  }

  /**
   * Send a chat completion request to OpenRouter.
   * Tracks cost internally.
   */
  async createChatCompletion(
    req: OpenRouterRequest,
    forceFreeTier: boolean = false,
  ): Promise<OpenRouterResponse> {
    if (!this.apiKey) {
      throw new Error('OPENROUTER_API_KEY is not configured');
    }

    let model = req.model || this.defaultModel;

    if (forceFreeTier) {
      const freeModels = await this.getFreeModels();
      // Try to use the requested model if it's free
      if (!freeModels.includes(model)) {
        // Fallbacks - preferred in order
        const safeFreeModels = [
          'google/gemini-2.0-flash-lite-001', // usually free and very stable
          'meta-llama/llama-3.1-8b-instruct:free',
          'google/gemini-2.0-flash-exp:free',
          'qwen/qwen-2.5-7b-instruct:free',
        ];

        // See if any of our safe defaults are currently in the free list
        const best =
          safeFreeModels.find((m) => freeModels.includes(m)) ||
          freeModels.find((m) => m.includes('gemini')) ||
          freeModels[0];
        model = best || model;
      }
    }

    logger.debug({ model }, 'Sending request to OpenRouter (Tier 2)');

    const response = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'HTTP-Referer': SITE_REFERER,
        'X-Title': SITE_NAME,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: req.messages,
        temperature: req.temperature,
        max_tokens: req.max_tokens,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      logger.error(
        { status: response.status, error: errorText, model },
        'OpenRouter API Error',
      );
      throw new Error(
        `OpenRouter API Error (${response.status}): ${errorText}`,
      );
    }

    const data = (await response.json()) as OpenRouterResponse;
    const cost = data.usage?.total_cost || 0;

    logger.info(
      {
        model,
        promptTokens: data.usage?.prompt_tokens,
        completionTokens: data.usage?.completion_tokens,
        cost,
      },
      `[Tier 2 Cost]: $${cost.toFixed(6)} for ${model}`,
    );

    if (cost > this.maxCostPerRequest) {
      logger.warn(
        { cost, maxCost: this.maxCostPerRequest, model },
        'Request exceeded max configured cost for Tier 2 model',
      );
    }

    return data;
  }
}

// Global singleton so cache stays warm across handles.
export const openRouter = new OpenRouterClient();
