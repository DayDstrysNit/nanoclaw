/**
 * Leantime API Client
 * Wraps the Leantime JSON-RPC API for use by MCP tools
 */

import mysql from 'mysql2/promise';

interface JsonRpcRequest {
  jsonrpc: '2.0';
  method: string;
  params: Record<string, unknown>;
  id: number;
}

interface JsonRpcResponse<T> {
  jsonrpc: '2.0';
  result?: T;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
  id: number;
}

export interface Project {
  id: number;
  name: string;
  clientId: number;
  state: number;
  hourBudget?: number;
  dollarBudget?: number;
}

export interface Task {
  id: number;
  headline: string;
  description?: string;
  projectId: number;
  status: number;
  priority?: string;
  dateToFinish?: string;
  editFrom?: string;
  editTo?: string;
  planHours?: number;
  hourRemaining?: number;
  userId?: number;
  editorId?: number;
  tags?: string;
  type?: string;
}

export interface TimeEntry {
  id: number;
  userId: number;
  ticketId: number;
  workDate: string;
  hours: number;
  description?: string;
  kind?: string;
  invoicedEmpl?: number;
  invoicedComp?: number;
  invoicedEmplDate?: string;
  invoicedCompDate?: string;
  rate?: number;
}

export interface User {
  id: number;
  username: string;
  firstname: string;
  lastname: string;
  role: string;
}

export interface Client {
  id: number;
  name: string;
  state?: number;
}

export interface Milestone {
  id: number;
  headline?: string;
  description?: string;
  projectId: number;
  status?: number;
  dateToFinish?: string;
  planHours?: number;
  type?: string; // should be 'milestone'
}

export class LeantimeClient {
  private baseUrl: string;
  private apiKey: string;
  private requestId = 0;
  private userId: number;
  private dbPool: mysql.Pool | null = null;

  constructor(baseUrl: string, apiKey: string, userId: number = 1) {
    this.baseUrl = baseUrl.replace(/\/$/, ''); // Remove trailing slash
    this.apiKey = apiKey;
    this.userId = userId;
    this.initializeDatabase();
  }

  private initializeDatabase(): void {
    // Initialize database connection pool for direct queries
    // This allows bypassing Leantime RPC layer limitations
    const dbHost = process.env.LEANTIME_DB_HOST || 'leantime_db';
    const dbUser = process.env.LEANTIME_DB_USER || 'leantime';
    const dbPassword = process.env.LEANTIME_DB_PASSWORD || 'leantime_password';
    const dbName = process.env.LEANTIME_DB_NAME || 'leantime';

    try {
      this.dbPool = mysql.createPool({
        host: dbHost,
        user: dbUser,
        password: dbPassword,
        database: dbName,
        connectionLimit: 2,
        waitForConnections: true,
        enableKeepAlive: true,
      });
      console.log(`[LeantimeClient] Database pool initialized: ${dbHost}/${dbName}`);
    } catch (e) {
      console.warn('[LeantimeClient] Database pool initialization failed (will use RPC only):', e);
      this.dbPool = null;
    }
  }

  private async rpc<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const request: JsonRpcRequest = {
      jsonrpc: '2.0',
      method,
      params,
      id: ++this.requestId,
    };

    const response = await fetch(`${this.baseUrl}/api/jsonrpc`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
      },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status} ${response.statusText}`);
    }

    const data = (await response.json()) as JsonRpcResponse<T>;

    if (data.error) {
      throw new Error(`RPC error: ${data.error.message} (code: ${data.error.code})`);
    }

    return this.cleanResponse(data.result) as T;
  }

  private cleanResponse(data: any): any {
    if (Array.isArray(data)) {
      return data.map(item => this.cleanResponse(item));
    } else if (data !== null && typeof data === 'object') {
      const cleaned: any = {};
      for (const key in data) {
        // Skip numeric keys (0, 1, 2...) which are often returned by PDO
        if (!/^\d+$/.test(key)) {
          cleaned[key] = data[key];
        }
      }
      return cleaned;
    }
    return data;
  }

  // ========== Projects ==========

  async getProjects(): Promise<Project[]> {
    // Use getAllProjects for single-user systems
    return this.rpc<Project[]>('leantime.rpc.Projects.Projects.getAllProjects');
  }

  async getProject(id: number): Promise<Project> {
    return this.rpc<Project>('leantime.rpc.Projects.Projects.getProject', { id });
  }

  async createProject(params: {
    name: string;
    clientId?: number;
    hourBudget?: number;
    dollarBudget?: number;
    psettings?: string;
    type?: string;
    assignToUserId?: number;
  }): Promise<number> {
    // Create the project
    const projectIdResult = await this.rpc<number | number[]>('leantime.rpc.Projects.Projects.addProject', {
      values: {
        name: params.name,
        clientId: params.clientId || 0,
        hourBudget: params.hourBudget || 0,
        dollarBudget: params.dollarBudget || 0,
        psettings: params.psettings || 'restricted',
        type: params.type || 'project',
      },
    });
    
    const projectId = Array.isArray(projectIdResult) ? projectIdResult[0] : projectIdResult;

    // Also assign the main user (user 1) if we're using a service account
    // Use editUserProjectRelations which adds projects to a user
    if (params.assignToUserId && params.assignToUserId !== this.userId) {
      try {
        // Get user's current projects and add the new one
        const existingProjects = await this.rpc<{ id: number }[]>(
          'leantime.rpc.Projects.Projects.getProjectsAssignedToUser',
          { userId: params.assignToUserId }
        );
        const projectIds = existingProjects.map(p => p.id);
        projectIds.push(projectId);
        
        await this.rpc('leantime.rpc.Projects.Projects.editUserProjectRelations', {
          id: params.assignToUserId,
          projects: projectIds,
        });
      } catch (e) {
        // If RPC method doesn't exist, that's okay - project was still created
        console.warn('Could not assign additional user to project:', e);
      }
    }

    return projectId;
  }

  // ========== Tasks/Tickets ==========

  async getTasks(projectId?: number): Promise<Task[]> {
    // Get all tasks for user across all their projects
    const projects = projectId 
      ? [{ id: projectId }] 
      : await this.getProjects();
    
    const allTasks: Task[] = [];
    for (const project of projects) {
      try {
        const result = await this.rpc<{ [key: string]: { tickets?: Task[] } }>(
          'leantime.rpc.Tickets.Tickets.getOpenUserTicketsThisWeekAndLater',
          { userId: this.userId, projectId: project.id }
        );
        // Extract tickets from the grouped response
        for (const group of Object.values(result)) {
          if (group.tickets) {
            allTasks.push(...group.tickets);
          }
        }
      } catch (e) {
        // Some projects might not have tasks, continue
      }
    }
    return allTasks;
  }

  async getTask(id: number): Promise<Task | null> {
    const result = await this.rpc<Task | false>('leantime.rpc.Tickets.Tickets.getTicket', { id });
    return result === false ? null : result;
  }

  async getOpenTasks(projectId?: number): Promise<Task[]> {
    const tasks = await this.getTasks(projectId);
    // Status >= 0 means open (negative statuses are closed/done)
    return tasks.filter(t => t.status >= 0);
  }

  async getAllProjectTasks(projectId: number): Promise<Task[]> {
    // Direct database query - bypasses Leantime RPC filtering
    // Returns all tasks regardless of status (includes not-started and milestones)
    if (!this.dbPool) {
      console.warn('[getAllProjectTasks] Database pool not available, falling back to RPC');
      return this.getTasks(projectId);
    }

    try {
      const conn = await this.dbPool.getConnection();
      try {
        const query = `
          SELECT 
            id, headline, description, projectId, status, priority,
            dateToFinish, editFrom, editTo, planHours, hourRemaining,
            userId, editorId, tags, type
          FROM zp_tickets
          WHERE projectId = ?
          ORDER BY dateToFinish ASC, id ASC
        `;
        const [rows] = await conn.execute(query, [projectId]);
        // Cast to Task[] and clean numeric keys from PDO response
        const tasks = (rows as any[]).map(row => this.cleanResponse(row)) as Task[];
        console.log(`[getAllProjectTasks] Found ${tasks.length} tasks for project ${projectId}`);
        return tasks;
      } finally {
        conn.release();
      }
    } catch (e) {
      console.error('[getAllProjectTasks] Database query failed:', e);
      // Gracefully fall back to RPC method
      return this.getTasks(projectId);
    }
  }

  async getMyTasks(userId?: number): Promise<Task[]> {
    const effectiveUserId = userId || this.userId;
    const tasks = await this.getTasks();
    return tasks.filter(t => 
      t.userId === effectiveUserId || 
      t.editorId === effectiveUserId ||
      String(t.editorId) === String(effectiveUserId)
    );
  }

  async createTask(task: {
    headline: string;
    projectId: number;
    description?: string;
    priority?: string;
    dateToFinish?: string;
    editFrom?: string;
    editTo?: string;
    planHours?: number;
    userId?: number;
    tags?: string;
    type?: string;
  }): Promise<number> {
    const params = {
      values: {
        headline: task.headline,
        projectId: task.projectId,
        description: task.description || '',
        priority: task.priority || 'medium',
        dateToFinish: task.dateToFinish || '',
        editFrom: task.editFrom || '',
        editTo: task.editTo || '',
        planHours: task.planHours || 0,
        editorId: task.userId || this.userId,
        tags: task.tags || '',
        type: task.type || 'task',
        status: 3, // New/Open
      },
    };
    return this.rpc<number>('leantime.rpc.Tickets.Tickets.addTicket', params);
  }

  async updateTask(id: number, updates: Partial<Task>): Promise<boolean> {
    // Get the task to retrieve its projectId (required by updateTicket)
    const task = await this.getTask(id);
    if (!task) {
      throw new Error(`Task ${id} not found`);
    }
    
    // updateTicket requires id and projectId inside values object
    const params = {
      values: {
        id,
        projectId: task.projectId,
        ...updates,
      },
    };
    return this.rpc<boolean>('leantime.rpc.Tickets.Tickets.updateTicket', params);
  }

  async updateTaskStatus(id: number, status: number): Promise<boolean> {
    return this.updateTask(id, { status });
  }

  async assignTask(id: number, userId: number): Promise<boolean> {
    return this.updateTask(id, { userId });
  }

  async unassignTask(id: number): Promise<boolean> {
    // Set userId to 0 (unassigned) if supported
    return this.updateTask(id, { userId: 0 });
  }

  async deleteTask(id: number): Promise<boolean> {
    // Try hard delete via RPC; if unavailable, soft-close by setting status to -1
    try {
      return await this.rpc<boolean>('leantime.rpc.Tickets.Tickets.deleteTicket', { id });
    } catch (e) {
      try {
        await this.updateTask(id, { status: -1 });
        return true;
      } catch (inner) {
        throw e;
      }
    }
  }

  // ========== Time Tracking ==========

  async logTime(entry: {
    ticketId: number;
    hours: number;
    workDate: string;
    description?: string;
    kind?: string;
  }): Promise<number> {
    // logTime uses a different param structure: ticketId at top level, then nested params object
    const rpcParams = {
      ticketId: String(entry.ticketId),  // Cast to string as per Leantime API
      params: {
        userId: this.userId,
        hours: entry.hours,
        date: entry.workDate,
        description: entry.description || '',
        kind: entry.kind || 'GENERAL_BILLABLE',
      },
    };
    return this.rpc<number>('leantime.rpc.Timesheets.Timesheets.logTime', rpcParams);
  }

  async getTimesheets(filters?: {
    userId?: number;
    projectId?: number;
    startDate?: string;
    endDate?: string;
  }): Promise<TimeEntry[]> {
    // Leantime requires dateFrom and dateTo parameters
    const today = new Date();
    const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
    
    const formatDate = (date: Date) => date.toISOString().split('T')[0];
    
    const params = {
      dateFrom: filters?.startDate || formatDate(thirtyDaysAgo),
      dateTo: filters?.endDate || formatDate(today),
      ...(filters?.userId && { userId: filters.userId }),
      ...(filters?.projectId && { projectId: filters.projectId }),
    };
    
    return this.rpc<TimeEntry[]>('leantime.rpc.Timesheets.Timesheets.getAll', params);
  }

  async updateTimeEntry(id: number, updates: {
    hours?: number;
    description?: string;
    date?: string;
    kind?: string;
  }): Promise<boolean> {
    if (!this.dbPool) {
      throw new Error('Database pool not available - cannot update time entry');
    }

    const conn = await this.dbPool.getConnection();
    try {
      // Fetch current entry so we can merge with updates (partial update)
      const [rows] = await conn.execute(
        'SELECT * FROM zp_timesheets WHERE id = ? LIMIT 1',
        [id]
      );
      const entries = rows as any[];
      if (entries.length === 0) {
        throw new Error(`Time entry ${id} not found`);
      }
      const current = entries[0];

      // Use provided value or fall back to existing value
      const workDate = updates.date
        ? `${updates.date} 00:00:00`
        : current.workDate;
      const hours = updates.hours ?? current.hours;
      const kind = updates.kind ?? current.kind;
      const description = updates.description ?? current.description ?? '';
      const modified = new Date().toISOString().slice(0, 19).replace('T', ' ');

      await conn.execute(
        `UPDATE zp_timesheets
         SET workDate = ?, hours = ?, kind = ?, description = ?, modified = ?
         WHERE id = ?`,
        [workDate, hours, kind, description, modified, id]
      );
      return true;
    } finally {
      conn.release();
    }
  }

  async deleteTimeEntry(id: number): Promise<boolean> {
    if (!this.dbPool) {
      throw new Error('Database pool not available - cannot delete time entry');
    }

    const conn = await this.dbPool.getConnection();
    try {
      await conn.execute(
        'DELETE FROM zp_timesheets WHERE id = ? LIMIT 1',
        [id]
      );
      return true;
    } finally {
      conn.release();
    }
  }

  // ========== Users ==========

  async getCurrentUser(): Promise<User | null> {
    // API keys are service accounts, so this may not work
    // Would need personal access token for user context
    try {
      return this.rpc<User>('leantime.rpc.users.getUser');
    } catch {
      return null;
    }
  }

  async getUsers(): Promise<User[]> {
    return this.rpc<User[]>('leantime.rpc.users.getAll');
  }

  // ========== Milestones (modeled as tickets with type 'milestone') ==========

  async getMilestones(projectId?: number): Promise<Milestone[]> {
    const tasks = await this.getTasks(projectId);
    return tasks.filter(t => (t.type === 'milestone')) as Milestone[];
  }

  async getMilestone(id: number): Promise<Milestone | null> {
    const t = await this.getTask(id);
    if (!t || t.type !== 'milestone') return null;
    return t as unknown as Milestone;
  }

  async createMilestone(m: {
    headline: string;
    projectId: number;
    description?: string;
    dateToFinish?: string;
    planHours?: number;
    tags?: string;
  }): Promise<number> {
    return this.createTask({
      headline: m.headline,
      projectId: m.projectId,
      description: m.description,
      dateToFinish: m.dateToFinish,
      planHours: m.planHours,
      tags: m.tags,
      type: 'milestone',
      priority: 'high',
    });
  }

  async updateMilestone(id: number, updates: Partial<Milestone>): Promise<boolean> {
    const payload: Partial<Task> = { ...updates, type: 'milestone' } as Partial<Task>;
    return this.updateTask(id, payload);
  }

  async deleteMilestone(id: number): Promise<boolean> {
    return this.deleteTask(id);
  }

  // ========== Extended Projects ==========

  async updateProject(id: number, updates: Partial<Project>): Promise<boolean> {
    // Try multiple RPC method names for compatibility
    const payload = { id, values: updates };
    try {
      return await this.rpc<boolean>('leantime.rpc.Projects.Projects.updateProject', payload);
    } catch (e) {
      try {
        return await this.rpc<boolean>('leantime.rpc.Projects.Projects.editProject', payload);
      } catch (e2) {
        // Fallback: archive by state if only state change requested
        if (typeof updates.state !== 'undefined') {
          return this.rpc<boolean>('leantime.rpc.Projects.Projects.editProject', { id, values: { state: updates.state } });
        }
        throw e2;
      }
    }
  }

  async deleteProject(id: number): Promise<boolean> {
    try {
      return await this.rpc<boolean>('leantime.rpc.Projects.Projects.deleteProject', { id });
    } catch (e) {
      // Soft-archive as fallback
      try {
        await this.updateProject(id, { state: -1 });
        return true;
      } catch (inner) {
        throw e;
      }
    }
  }

  async addUserToProject(userId: number, projectId: number): Promise<boolean> {
    const existing = await this.rpc<{ id: number }[]>(
      'leantime.rpc.Projects.Projects.getProjectsAssignedToUser',
      { userId }
    );
    const ids = existing.map(p => p.id);
    if (!ids.includes(projectId)) ids.push(projectId);
    await this.rpc('leantime.rpc.Projects.Projects.editUserProjectRelations', {
      id: userId,
      projects: ids,
    });
    return true;
  }

  async removeUserFromProject(userId: number, projectId: number): Promise<boolean> {
    const existing = await this.rpc<{ id: number }[]>(
      'leantime.rpc.Projects.Projects.getProjectsAssignedToUser',
      { userId }
    );
    const ids = existing.map(p => p.id).filter(id => id !== projectId);
    await this.rpc('leantime.rpc.Projects.Projects.editUserProjectRelations', {
      id: userId,
      projects: ids,
    });
    return true;
  }

  // ========== Clients (RPC fallbacks) ==========

  private async tryRpc<T>(methods: string[], params: Record<string, unknown>): Promise<T> {
    let lastErr: unknown;
    for (const m of methods) {
      try {
        return await this.rpc<T>(m, params);
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('RPC methods not available');
  }

  async getClients(): Promise<Client[]> {
    return this.tryRpc<Client[]>([
      'leantime.rpc.Clients.Clients.getAllClients',
      'leantime.rpc.clients.getAll',
      'leantime.rpc.Projects.Clients.getAllClients',
    ], {});
  }

  async getClient(id: number): Promise<Client | null> {
    try {
      return await this.tryRpc<Client>([
        'leantime.rpc.Clients.Clients.getClient',
        'leantime.rpc.clients.getClient',
        'leantime.rpc.Projects.Clients.getClient',
      ], { id });
    } catch {
      return null;
    }
  }

  async createClient(values: { name: string }): Promise<number> {
    const res = await this.tryRpc<number | number[]>([
      'leantime.rpc.Clients.Clients.addClient',
      'leantime.rpc.clients.addClient',
      'leantime.rpc.Projects.Clients.addClient',
    ], { values });
    return Array.isArray(res) ? res[0] : res;
  }

  async updateClient(id: number, updates: Partial<Client>): Promise<boolean> {
    return this.tryRpc<boolean>([
      'leantime.rpc.Clients.Clients.updateClient',
      'leantime.rpc.clients.updateClient',
      'leantime.rpc.Projects.Clients.updateClient',
      'leantime.rpc.Clients.Clients.editClient',
    ], { id, values: updates });
  }

  async deleteClient(id: number): Promise<boolean> {
    try {
      return await this.tryRpc<boolean>([
        'leantime.rpc.Clients.Clients.deleteClient',
        'leantime.rpc.clients.deleteClient',
        'leantime.rpc.Projects.Clients.deleteClient',
      ], { id });
    } catch (e) {
      // Fallback: set state to -1 if supported via update
      try {
        await this.updateClient(id, { state: -1 });
        return true;
      } catch (inner) {
        throw e;
      }
    }
  }
}
