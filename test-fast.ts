import { test } from 'vitest';
import { tryFastTask } from './src/try-fast-task.js';

async function run() {
  const result = await tryFastTask([
    {
      content: "Who are you?",
      is_from_me: false,
      is_bot_message: false,
      sender: "Test",
      timestamp: Date.now()
    }
  ], "telegram_main", true); // Pass isMain=true like it comes from DB
  console.log("RESULT", result);
}
run();
