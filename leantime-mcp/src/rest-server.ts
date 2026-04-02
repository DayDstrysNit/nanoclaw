/**
 * REST API Server
 * Exposes Leantime data via REST for Ollama and other self-hosted AI tools
 */

import express, { Request, Response, NextFunction } from 'express';
import { LeantimeClient } from './leantime-client.js';

const LEANTIME_URL = process.env.LEANTIME_URL || 'http://localhost:8081';
const LEANTIME_API_KEY = process.env.LEANTIME_API_KEY || '';
const USER_ID = parseInt(process.env.LEANTIME_USER_ID || '1', 10);
const REST_PORT = parseInt(process.env.REST_PORT || '3002', 10);

if (!LEANTIME_API_KEY) {
  console.error('Error: LEANTIME_API_KEY environment variable is required');
  process.exit(1);
}

const leantime = new LeantimeClient(LEANTIME_URL, LEANTIME_API_KEY, USER_ID);
const app = express();

app.use(express.json());

// CORS for local development
app.use((req: Request, res: Response, next: NextFunction) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.sendStatus(200);
    return;
  }
  next();
});

// Error handler wrapper
const asyncHandler = (fn: (req: Request, res: Response) => Promise<void>) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res)).catch(next);
  };
};

// ========== Health Check ==========

app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'leantime-mcp-rest' });
});

// ========== Diagnostic: Task Endpoints ==========
// If an agent is confused about which endpoint to use, send them here
app.get('/api/diagnostic/tasks', asyncHandler(async (req: Request, res: Response) => {
  const projectId = 13; // Sirona project for testing
  
  const [filtered, unfiltered, all] = await Promise.all([
    leantime.getTasks(projectId),
    leantime.getOpenTasks(projectId),
    leantime.getAllProjectTasks(projectId),
  ]);
  
  res.json({
    diagnostic: 'Task Endpoint Comparison',
    projectId,
    endpoints: {
      '/api/tasks?projectId=13': {
        description: 'RPC-filtered tasks (uses Leantime filtering)',
        count: filtered.length,
        visibleStatuses: 'Status >= 0 (excludes not-started)',
        includeMilestones: false,
      },
      '/api/tasks?projectId=13&onlyOpen=false': {
        description: 'Open tasks via RPC',
        count: unfiltered.length,
        visibleStatuses: 'Status >= 0',
        includeMilestones: false,
      },
      '/api/tasks/all?projectId=13': {
        description: 'ALL tasks via direct database query (RECOMMENDED)',
        count: all.length,
        visibleStatuses: 'All statuses (0-4, including milestones)',
        includeMilestones: true,
      },
    },
    recommendation: 'Use /api/tasks/all?projectId=<id> for complete project visibility',
  });
}));

// ========== Projects ==========

app.get('/api/projects', asyncHandler(async (req: Request, res: Response) => {
  const projects = await leantime.getProjects();
  res.json(projects);
}));

app.get('/api/projects/:id', asyncHandler(async (req: Request, res: Response) => {
  const project = await leantime.getProject(parseInt(req.params.id, 10));
  res.json(project);
}));

app.post('/api/projects', asyncHandler(async (req: Request, res: Response) => {
  const { name, clientId, hourBudget, dollarBudget, type } = req.body;
  if (!name) {
    res.status(400).json({ error: 'Project name is required' });
    return;
  }
  // Always assign to user 1 (main UI user) so projects appear in the interface
  const projectId = await leantime.createProject({ name, clientId, hourBudget, dollarBudget, type, assignToUserId: 1 });
  res.status(201).json({ id: projectId, message: `Project "${name}" created successfully` });
}));

// ========== Tasks ==========

app.get('/api/tasks', asyncHandler(async (req: Request, res: Response) => {
  const projectId = req.query.projectId ? parseInt(req.query.projectId as string, 10) : undefined;
  const onlyOpen = req.query.onlyOpen !== 'false';
  
  const tasks = onlyOpen 
    ? await leantime.getOpenTasks(projectId)
    : await leantime.getTasks(projectId);
  
  res.json(tasks);
}));

app.get('/api/tasks/all', asyncHandler(async (req: Request, res: Response) => {
  const projectId = req.query.projectId ? parseInt(req.query.projectId as string, 10) : undefined;
  
  if (!projectId) {
    res.status(400).json({ error: 'projectId is required for /api/tasks/all' });
    return;
  }
  
  // Get ALL tasks for the project, including not-started and milestones
  // This bypasses Leantime RPC filtering via direct database query
  const tasks = await leantime.getAllProjectTasks(projectId);
  res.json(tasks);
}));

app.get('/api/tasks/mine', asyncHandler(async (req: Request, res: Response) => {
  const onlyOpen = req.query.onlyOpen !== 'false';
  let tasks = await leantime.getMyTasks(USER_ID);
  
  if (onlyOpen) {
    tasks = tasks.filter(t => t.status >= 0);
  }
  
  res.json(tasks);
}));

app.get('/api/tasks/:id', asyncHandler(async (req: Request, res: Response) => {
  const task = await leantime.getTask(parseInt(req.params.id, 10));
  res.json(task);
}));

app.post('/api/tasks', asyncHandler(async (req: Request, res: Response) => {
  const { headline, projectId, description, priority, dateToFinish, editFrom, editTo, planHours, tags } = req.body;
  
  if (!headline || !projectId) {
    res.status(400).json({ error: 'headline and projectId are required' });
    return;
  }
  
  const taskId = await leantime.createTask({
    headline,
    projectId,
    description,
    priority,
    dateToFinish,
    editFrom,
    editTo,
    planHours,
    tags,
  });
  
  res.status(201).json({ id: taskId, message: 'Task created successfully' });
}));

app.put('/api/tasks/:id', asyncHandler(async (req: Request, res: Response) => {
  const taskId = parseInt(req.params.id, 10);
  const updates = req.body;
  
  await leantime.updateTask(taskId, updates);
  res.json({ message: 'Task updated successfully' });
}));

// Support PATCH as alias for partial update
app.patch('/api/tasks/:id', asyncHandler(async (req: Request, res: Response) => {
  const taskId = parseInt(req.params.id, 10);
  const updates = req.body;
  await leantime.updateTask(taskId, updates);
  res.json({ message: 'Task updated successfully' });
}));

// Delete a task (hard delete if supported; fallback to close)
app.delete('/api/tasks/:id', asyncHandler(async (req: Request, res: Response) => {
  const taskId = parseInt(req.params.id, 10);
  await leantime.deleteTask(taskId);
  res.json({ message: 'Task deleted successfully' });
}));

// ========== Time Tracking ==========

app.get('/api/timesheets', asyncHandler(async (req: Request, res: Response) => {
  const filters = {
    userId: req.query.userId ? parseInt(req.query.userId as string, 10) : undefined,
    projectId: req.query.projectId ? parseInt(req.query.projectId as string, 10) : undefined,
    startDate: req.query.startDate as string | undefined,
    endDate: req.query.endDate as string | undefined,
  };
  
  const entries = await leantime.getTimesheets(filters);
  res.json(entries);
}));

app.post('/api/time', asyncHandler(async (req: Request, res: Response) => {
  const { taskId, hours, date, description, kind } = req.body;
  
  if (!taskId || !hours) {
    res.status(400).json({ error: 'taskId and hours are required' });
    return;
  }
  
  const today = new Date().toISOString().split('T')[0];
  const entryId = await leantime.logTime({
    ticketId: taskId,
    hours,
    workDate: date || today,
    description,
    kind,
  });
  
  res.status(201).json({ id: entryId, message: 'Time logged successfully' });
}));

// ========== Users ==========

app.get('/api/users', asyncHandler(async (req: Request, res: Response) => {
  const users = await leantime.getUsers();
  res.json(users);
}));

app.get('/api/users/me', asyncHandler(async (req: Request, res: Response) => {
  const user = await leantime.getCurrentUser();
  if (user) {
    res.json(user);
  } else {
    res.status(404).json({ error: 'Current user not found (API key is service account)' });
  }
}));

// ========== AI Context Endpoint ==========
// This endpoint returns a summary of current work state, useful for AI context injection

app.get('/api/context', asyncHandler(async (req: Request, res: Response) => {
  const [projects, myTasks] = await Promise.all([
    leantime.getProjects(),
    leantime.getMyTasks(USER_ID),
  ]);
  
  const openTasks = myTasks.filter(t => t.status >= 0);
  const today = new Date().toISOString().split('T')[0];
  const overdueTasks = openTasks.filter(t => t.dateToFinish && t.dateToFinish < today);
  const upcomingTasks = openTasks
    .filter(t => t.dateToFinish && t.dateToFinish >= today)
    .sort((a, b) => (a.dateToFinish || '').localeCompare(b.dateToFinish || ''))
    .slice(0, 5);
  
  res.json({
    summary: {
      totalProjects: projects.length,
      myOpenTasks: openTasks.length,
      overdueTasks: overdueTasks.length,
    },
    overdue: overdueTasks.map(t => ({
      id: t.id,
      headline: t.headline,
      dueDate: t.dateToFinish,
      projectId: t.projectId,
    })),
    upcoming: upcomingTasks.map(t => ({
      id: t.id,
      headline: t.headline,
      dueDate: t.dateToFinish,
      projectId: t.projectId,
    })),
    projects: projects.map(p => ({
      id: p.id,
      name: p.name,
    })),
  });
}));

// ========== Milestones ==========

// List milestones, optionally by project
app.get('/api/milestones', asyncHandler(async (req: Request, res: Response) => {
  const projectId = req.query.projectId ? parseInt(req.query.projectId as string, 10) : undefined;
  const onlyOpen = req.query.onlyOpen !== 'false';
  let milestones = await leantime.getMilestones(projectId);
  if (onlyOpen) {
    milestones = milestones.filter(m => (m.status ?? 0) >= 0);
  }
  res.json(milestones);
}));

// Get milestone by id
app.get('/api/milestones/:id', asyncHandler(async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  const milestone = await leantime.getMilestone(id);
  if (!milestone) {
    res.status(404).json({ error: 'Milestone not found' });
    return;
  }
  res.json(milestone);
}));

// Create milestone
app.post('/api/milestones', asyncHandler(async (req: Request, res: Response) => {
  const { headline, name, projectId, description, dateToFinish, planHours, tags } = req.body;
  const title = headline || name;
  if (!title || !projectId) {
    res.status(400).json({ error: 'headline (or name) and projectId are required' });
    return;
  }
  const id = await leantime.createMilestone({
    headline: title,
    projectId,
    description,
    dateToFinish,
    planHours,
    tags,
  });
  res.status(201).json({ id, message: 'Milestone created successfully' });
}));

// Update milestone
app.put('/api/milestones/:id', asyncHandler(async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  await leantime.updateMilestone(id, req.body);
  res.json({ message: 'Milestone updated successfully' });
}));

// Patch milestone
app.patch('/api/milestones/:id', asyncHandler(async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  await leantime.updateMilestone(id, req.body);
  res.json({ message: 'Milestone updated successfully' });
}));

// Delete milestone
app.delete('/api/milestones/:id', asyncHandler(async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  await leantime.deleteMilestone(id);
  res.json({ message: 'Milestone deleted successfully' });
}));

// ========== Error Handler ==========

app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Error:', err.message);
  res.status(500).json({ error: err.message });
});

// Start server
export function startRestServer(): void {
  app.listen(REST_PORT, () => {
    console.error(`Leantime REST API listening on port ${REST_PORT}`);
  });
}

export { app };
