
import { LeantimeClient } from './src/leantime-client.js';

const LEANTIME_URL = 'http://localhost:8081';
const LEANTIME_API_KEY = 'lt_GisOLQhBOIcsCKtrXqHeXZOU6vRwl1mr_AIJJCCCxwD851lJdbNZK4rmfdhxyteYZ';
const USER_ID = 4;

async function test() {
  console.log('Testing LeantimeClient...');
  const client = new LeantimeClient(LEANTIME_URL, LEANTIME_API_KEY, USER_ID);

  try {
    console.log('Calling getProjects()...');
    const projects = await client.getProjects();
    console.log('Projects found:', JSON.stringify(projects, null, 2));
  } catch (error) {
    console.error('Error calling getProjects():', error);
  }

  try {
    console.log('\nCalling getMyTasks()...');
    const tasks = await client.getMyTasks(USER_ID);
    console.log('My Tasks found:', tasks.length);
    if (tasks.length > 0) {
        console.log('First task:', JSON.stringify(tasks[0], null, 2));
    }
  } catch (error) {
    console.error('Error calling getMyTasks():', error);
  }
}

test();
