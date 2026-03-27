import { OpenRouterClient } from './src/openrouter-client.js';
import { logger } from './src/logger.js';

async function main() {
  logger.info('Starting OpenRouter standalone test (Phase 1)');
  
  const client = new OpenRouterClient();
  
  try {
    const response = await client.createChatCompletion({
      messages: [
        { role: 'system', content: 'You are a helpful test assistant.' },
        { role: 'user', content: 'Say "OpenRouter dynamic free tier integration successful!" and then tell me a joke about free samples.' }
      ]
    }, true /* forceFreeTier */);
    
    logger.info('Received response:');
    console.log(response.choices[0]?.message.content);
    
  } catch (error) {
    logger.error({ error }, 'Test failed');
    process.exit(1);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
