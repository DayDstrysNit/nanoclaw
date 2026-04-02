#!/usr/bin/env node

/**
 * Leantime MCP Server
 * Exposes Leantime project management to AI assistants via MCP protocol
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

// Debug logging
try {
    const logPath = path.join(os.tmpdir(), 'leantime-mcp-node.log');
    fs.appendFileSync(logPath, `[${new Date().toISOString()}] Server starting...\n`);
    fs.appendFileSync(logPath, `[${new Date().toISOString()}] Env: ${JSON.stringify(process.env)}\n`);
} catch (e) {
    // ignore
}

import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { LeantimeClient } from './leantime-client.js';
import { startRestServer } from './rest-server.js';

// Environment configuration
const LEANTIME_URL = process.env.LEANTIME_URL || 'http://localhost:8081';
const LEANTIME_API_KEY = process.env.LEANTIME_API_KEY || '';
const USER_ID = parseInt(process.env.LEANTIME_USER_ID || '1', 10);

if (!LEANTIME_API_KEY) {
  console.error('Error: LEANTIME_API_KEY environment variable is required');
  process.exit(1);
}

// Initialize Leantime client
const leantime = new LeantimeClient(LEANTIME_URL, LEANTIME_API_KEY, USER_ID);

// Tool definitions
const tools: Tool[] = [
  {
    name: 'leantime_get_projects',
    description: 'Get all projects from Leantime. Returns project names, IDs, and status.',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    name: 'leantime_create_project',
    description: 'Create a new project in Leantime.',
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Project name (required)',
        },
        clientId: {
          type: 'number',
          description: 'Client ID to associate with project (optional, default: 0)',
        },
        hourBudget: {
          type: 'number',
          description: 'Hour budget for the project (optional)',
        },
        dollarBudget: {
          type: 'number',
          description: 'Dollar budget for the project (optional)',
        },
        type: {
          type: 'string',
          enum: ['project', 'strategy', 'program'],
          description: 'Project type (default: project)',
        },
      },
      required: ['name'],
    },
  },
  {
    name: 'leantime_get_tasks',
    description: 'Get ALL tasks from Leantime, including not-started tasks and milestones. Can filter by project ID. Uses direct database query for complete visibility.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'number',
          description: 'Filter tasks by project ID. If provided, returns ALL tasks for that project (including status 0 and milestones). If omitted, returns filtered RPC results.',
        },
        onlyOpen: {
          type: 'boolean',
          description: 'Only return open/active tasks (default: true). Only applies when projectId is not specified.',
        },
      },
      required: [],
    },
  },
  {
    name: 'leantime_get_my_tasks',
    description: 'Get tasks assigned to the current user. Returns all tasks where user is assignee or editor.',
    inputSchema: {
      type: 'object',
      properties: {
        onlyOpen: {
          type: 'boolean',
          description: 'Only return open/active tasks (default: true)',
        },
      },
      required: [],
    },
  },
  {
    name: 'leantime_get_task',
    description: 'Get details for a specific task by ID.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: {
          type: 'number',
          description: 'The task ID to retrieve',
        },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'leantime_create_task',
    description: 'Create a new task in Leantime.',
    inputSchema: {
      type: 'object',
      properties: {
        headline: {
          type: 'string',
          description: 'Task title/headline',
        },
        projectId: {
          type: 'number',
          description: 'Project ID to create task in',
        },
        description: {
          type: 'string',
          description: 'Task description (optional)',
        },
        priority: {
          type: 'string',
          enum: ['low', 'medium', 'high', 'urgent'],
          description: 'Task priority (default: medium)',
        },
        dateToFinish: {
          type: 'string',
          description: 'Due date in YYYY-MM-DD format (optional)',
        },
        editFrom: {
          type: 'string',
          description: 'Time block start in YYYY-MM-DD HH:MM format (optional)',
        },
        editTo: {
          type: 'string',
          description: 'Time block end in YYYY-MM-DD HH:MM format (optional)',
        },
        planHours: {
          type: 'number',
          description: 'Estimated hours (optional)',
        },
        tags: {
          type: 'string',
          description: 'Comma-separated tags (optional)',
        },
      },
      required: ['headline', 'projectId'],
    },
  },
  {
    name: 'leantime_update_task',
    description: 'Update an existing task in Leantime.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: {
          type: 'number',
          description: 'Task ID to update',
        },
        headline: {
          type: 'string',
          description: 'New task title (optional)',
        },
        description: {
          type: 'string',
          description: 'New task description (optional)',
        },
        status: {
          type: 'number',
          description: 'New status code: 3=new, 1=in-progress, 0=done, -1=archived (optional)',
        },
        priority: {
          type: 'string',
          enum: ['low', 'medium', 'high', 'urgent'],
          description: 'New priority (optional)',
        },
        dateToFinish: {
          type: 'string',
          description: 'New due date in YYYY-MM-DD format (optional)',
        },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'leantime_log_time',
    description: 'Log time worked on a task.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: {
          type: 'number',
          description: 'Task ID to log time against',
        },
        hours: {
          type: 'number',
          description: 'Hours worked (can be decimal, e.g., 1.5)',
        },
        date: {
          type: 'string',
          description: 'Date of work in YYYY-MM-DD format (default: today)',
        },
        description: {
          type: 'string',
          description: 'Description of work done (optional)',
        },
        kind: {
          type: 'string',
          enum: ['GENERAL_BILLABLE', 'GENERAL_NOT_BILLABLE', 'PROJECTMANAGEMENT', 'TESTING', 'DEVELOPMENT'],
          description: 'Type of work (default: GENERAL_BILLABLE)',
        },
      },
      required: ['taskId', 'hours'],
    },
  },
  {
    name: 'leantime_get_timesheets',
    description: 'Get time entries from Leantime. Can filter by date range.',
    inputSchema: {
      type: 'object',
      properties: {
        startDate: {
          type: 'string',
          description: 'Start date filter in YYYY-MM-DD format (optional)',
        },
        endDate: {
          type: 'string',
          description: 'End date filter in YYYY-MM-DD format (optional)',
        },
        projectId: {
          type: 'number',
          description: 'Filter by project ID (optional)',
        },
      },
      required: [],
    },
  },
  {
    name: 'leantime_assign_task',
    description: 'Assign a task to a user.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: {
          type: 'number',
          description: 'Task ID to assign',
        },
        userId: {
          type: 'number',
          description: 'User ID to assign task to',
        },
      },
      required: ['taskId', 'userId'],
    },
  },
  {
    name: 'leantime_unassign_task',
    description: 'Unassign a task from all users.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: {
          type: 'number',
          description: 'Task ID to unassign',
        },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'leantime_delete_task',
    description: 'Delete a task from Leantime (hard delete if supported, else soft-close).',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: {
          type: 'number',
          description: 'Task ID to delete',
        },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'leantime_update_project',
    description: 'Update an existing project in Leantime.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'number',
          description: 'Project ID to update',
        },
        name: {
          type: 'string',
          description: 'New project name (optional)',
        },
        hourBudget: {
          type: 'number',
          description: 'New hour budget (optional)',
        },
        dollarBudget: {
          type: 'number',
          description: 'New dollar budget (optional)',
        },
        state: {
          type: 'number',
          description: 'Project state (optional, -1=archived)',
        },
      },
      required: ['projectId'],
    },
  },
  {
    name: 'leantime_delete_project',
    description: 'Delete a project from Leantime (hard delete if supported, else soft-archive).',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'number',
          description: 'Project ID to delete',
        },
      },
      required: ['projectId'],
    },
  },
  {
    name: 'leantime_assign_user_to_project',
    description: 'Assign a user to a project.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'number',
          description: 'Project ID',
        },
        userId: {
          type: 'number',
          description: 'User ID to assign',
        },
      },
      required: ['projectId', 'userId'],
    },
  },
  {
    name: 'leantime_remove_user_from_project',
    description: 'Remove a user from a project.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'number',
          description: 'Project ID',
        },
        userId: {
          type: 'number',
          description: 'User ID to remove',
        },
      },
      required: ['projectId', 'userId'],
    },
  },
  {
    name: 'leantime_get_clients',
    description: 'Get all clients from Leantime.',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    name: 'leantime_get_client',
    description: 'Get details for a specific client by ID.',
    inputSchema: {
      type: 'object',
      properties: {
        clientId: {
          type: 'number',
          description: 'Client ID to retrieve',
        },
      },
      required: ['clientId'],
    },
  },
  {
    name: 'leantime_create_client',
    description: 'Create a new client in Leantime.',
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Client name',
        },
      },
      required: ['name'],
    },
  },
  {
    name: 'leantime_update_client',
    description: 'Update an existing client in Leantime.',
    inputSchema: {
      type: 'object',
      properties: {
        clientId: {
          type: 'number',
          description: 'Client ID to update',
        },
        name: {
          type: 'string',
          description: 'New client name (optional)',
        },
        state: {
          type: 'number',
          description: 'Client state (optional, -1=archived)',
        },
      },
      required: ['clientId'],
    },
  },
  {
    name: 'leantime_delete_client',
    description: 'Delete a client from Leantime (hard delete if supported, else soft-archive).',
    inputSchema: {
      type: 'object',
      properties: {
        clientId: {
          type: 'number',
          description: 'Client ID to delete',
        },
      },
      required: ['clientId'],
    },
  },
  {
    name: 'leantime_update_time_entry',
    description: 'Update an existing timesheet/time entry by ID. Use leantime_get_timesheets to find entry IDs.',
    inputSchema: {
      type: 'object',
      properties: {
        timesheetId: {
          type: 'number',
          description: 'The ID of the time entry to update',
        },
        hours: {
          type: 'number',
          description: 'New hours value (can be decimal, e.g. 1.5) (optional)',
        },
        description: {
          type: 'string',
          description: 'New description/notes (optional)',
        },
        date: {
          type: 'string',
          description: 'New date in YYYY-MM-DD format (optional)',
        },
        kind: {
          type: 'string',
          enum: ['GENERAL_BILLABLE', 'GENERAL_NOT_BILLABLE', 'PROJECTMANAGEMENT', 'TESTING', 'DEVELOPMENT'],
          description: 'New type of work (optional)',
        },
      },
      required: ['timesheetId'],
    },
  },
  {
    name: 'leantime_delete_time_entry',
    description: 'Delete an existing timesheet/time entry by ID. Use leantime_get_timesheets to find entry IDs.',
    inputSchema: {
      type: 'object',
      properties: {
        timesheetId: {
          type: 'number',
          description: 'The ID of the time entry to delete',
        },
      },
      required: ['timesheetId'],
    },
  },
];

// Zod schemas for validation
const CreateProjectSchema = z.object({
  name: z.string(),
  clientId: z.number().optional(),
  hourBudget: z.number().optional(),
  dollarBudget: z.number().optional(),
  type: z.enum(['project', 'strategy', 'program']).optional(),
});

const GetTasksSchema = z.object({
  projectId: z.number().optional(),
  onlyOpen: z.boolean().optional().default(true),
});

const GetMyTasksSchema = z.object({
  onlyOpen: z.boolean().optional().default(true),
});

const GetTaskSchema = z.object({
  taskId: z.number(),
});

const CreateTaskSchema = z.object({
  headline: z.string(),
  projectId: z.number(),
  description: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  dateToFinish: z.string().optional(),
  editFrom: z.string().optional(),
  editTo: z.string().optional(),
  planHours: z.number().optional(),
  tags: z.string().optional(),
});

const UpdateTaskSchema = z.object({
  taskId: z.number(),
  headline: z.string().optional(),
  description: z.string().optional(),
  status: z.number().optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  dateToFinish: z.string().optional(),
});

const LogTimeSchema = z.object({
  taskId: z.number(),
  hours: z.number(),
  date: z.string().optional(),
  description: z.string().optional(),
  kind: z.enum(['GENERAL_BILLABLE', 'GENERAL_NOT_BILLABLE', 'PROJECTMANAGEMENT', 'TESTING', 'DEVELOPMENT']).optional(),
});

const GetTimesheetsSchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  projectId: z.number().optional(),
});

const AssignTaskSchema = z.object({
  taskId: z.number(),
  userId: z.number(),
});

const UnassignTaskSchema = z.object({
  taskId: z.number(),
});

const DeleteTaskSchema = z.object({
  taskId: z.number(),
});

const UpdateProjectSchema = z.object({
  projectId: z.number(),
  name: z.string().optional(),
  hourBudget: z.number().optional(),
  dollarBudget: z.number().optional(),
  state: z.number().optional(),
});

const DeleteProjectSchema = z.object({
  projectId: z.number(),
});

const AssignUserToProjectSchema = z.object({
  projectId: z.number(),
  userId: z.number(),
});

const RemoveUserFromProjectSchema = z.object({
  projectId: z.number(),
  userId: z.number(),
});

const GetClientSchema = z.object({
  clientId: z.number(),
});

const CreateClientSchema = z.object({
  name: z.string(),
});

const UpdateClientSchema = z.object({
  clientId: z.number(),
  name: z.string().optional(),
  state: z.number().optional(),
});

const DeleteClientSchema = z.object({
  clientId: z.number(),
});

const UpdateTimeEntrySchema = z.object({
  timesheetId: z.number(),
  hours: z.number().optional(),
  description: z.string().optional(),
  date: z.string().optional(),
  kind: z.enum(['GENERAL_BILLABLE', 'GENERAL_NOT_BILLABLE', 'PROJECTMANAGEMENT', 'TESTING', 'DEVELOPMENT']).optional(),
});

const DeleteTimeEntrySchema = z.object({
  timesheetId: z.number(),
});

// Create MCP server
const server = new Server(
  {
    name: 'leantime-mcp',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return { tools };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request): Promise<{ content: Array<{ type: string; text: string }> } | { content: Array<{ type: string; text: string }>; isError: true }> => {
  const { name, arguments: args } = request.params;

  try {
    const logPath = path.join(os.tmpdir(), 'leantime-mcp-node.log');
    fs.appendFileSync(logPath, `[${new Date().toISOString()}] Tool call: ${name} with args: ${JSON.stringify(args)}\n`);

    switch (name) {
      case 'leantime_get_projects': {
        const projects = await leantime.getProjects();
        const logPath = path.join(os.tmpdir(), 'leantime-mcp-node.log');
        fs.appendFileSync(logPath, `[${new Date().toISOString()}] Tool success: ${name} - found ${projects.length} projects\n`);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(projects, null, 2),
            },
          ],
        };
      }

      case 'leantime_create_project': {
        const params = CreateProjectSchema.parse(args);
        // Always assign to user 1 (main UI user) so projects appear in the interface
        const projectId = await leantime.createProject({ ...params, assignToUserId: 1 });
        return {
          content: [
            {
              type: 'text',
              text: `Project created successfully with ID: ${projectId}`,
            },
          ],
        };
      }

      case 'leantime_get_tasks': {
        const params = GetTasksSchema.parse(args);
        
        // If projectId is provided, use direct database query for complete visibility
        if (params.projectId) {
          const tasks = await leantime.getAllProjectTasks(params.projectId);
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(tasks, null, 2),
              },
            ],
          };
        }
        
        // Otherwise, use RPC filtering (existing behavior for backward compatibility)
        let tasks = params.onlyOpen
          ? await leantime.getOpenTasks(params.projectId)
          : await leantime.getTasks(params.projectId);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(tasks, null, 2),
            },
          ],
        };
      }

      case 'leantime_get_my_tasks': {
        const params = GetMyTasksSchema.parse(args);
        let tasks = await leantime.getMyTasks(USER_ID);
        if (params.onlyOpen) {
          tasks = tasks.filter(t => t.status >= 0);
        }
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(tasks, null, 2),
            },
          ],
        };
      }

      case 'leantime_get_task': {
        const params = GetTaskSchema.parse(args);
        const task = await leantime.getTask(params.taskId);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(task, null, 2),
            },
          ],
        };
      }

      case 'leantime_create_task': {
        const params = CreateTaskSchema.parse(args);
        const taskId = await leantime.createTask(params);
        return {
          content: [
            {
              type: 'text',
              text: `Task created successfully with ID: ${taskId}`,
            },
          ],
        };
      }

      case 'leantime_update_task': {
        const params = UpdateTaskSchema.parse(args);
        const { taskId, ...updates } = params;
        await leantime.updateTask(taskId, updates);
        return {
          content: [
            {
              type: 'text',
              text: `Task ${taskId} updated successfully`,
            },
          ],
        };
      }

      case 'leantime_log_time': {
        const params = LogTimeSchema.parse(args);
        const today = new Date().toISOString().split('T')[0];
        const entryId = await leantime.logTime({
          ticketId: params.taskId,
          hours: params.hours,
          workDate: params.date || today,
          description: params.description,
          kind: params.kind,
        });
        return {
          content: [
            {
              type: 'text',
              text: `Time logged successfully. Entry ID: ${entryId}`,
            },
          ],
        };
      }

      case 'leantime_get_timesheets': {
        const params = GetTimesheetsSchema.parse(args);
        const entries = await leantime.getTimesheets({
          startDate: params.startDate,
          endDate: params.endDate,
          projectId: params.projectId,
        });
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(entries, null, 2),
            },
          ],
        };
      }

      case 'leantime_assign_task': {
        const params = AssignTaskSchema.parse(args);
        await leantime.assignTask(params.taskId, params.userId);
        return {
          content: [
            {
              type: 'text',
              text: `Task ${params.taskId} assigned to user ${params.userId}`,
            },
          ],
        };
      }

      case 'leantime_unassign_task': {
        const params = UnassignTaskSchema.parse(args);
        await leantime.unassignTask(params.taskId);
        return {
          content: [
            {
              type: 'text',
              text: `Task ${params.taskId} unassigned`,
            },
          ],
        };
      }

      case 'leantime_delete_task': {
        const params = DeleteTaskSchema.parse(args);
        await leantime.deleteTask(params.taskId);
        return {
          content: [
            {
              type: 'text',
              text: `Task ${params.taskId} deleted`,
            },
          ],
        };
      }

      case 'leantime_update_project': {
        const { projectId, ...updates } = UpdateProjectSchema.parse(args);
        await leantime.updateProject(projectId, updates);
        return {
          content: [
            {
              type: 'text',
              text: `Project ${projectId} updated`,
            },
          ],
        };
      }

      case 'leantime_delete_project': {
        const params = DeleteProjectSchema.parse(args);
        await leantime.deleteProject(params.projectId);
        return {
          content: [
            {
              type: 'text',
              text: `Project ${params.projectId} deleted`,
            },
          ],
        };
      }

      case 'leantime_assign_user_to_project': {
        const params = AssignUserToProjectSchema.parse(args);
        await leantime.addUserToProject(params.userId, params.projectId);
        return {
          content: [
            {
              type: 'text',
              text: `User ${params.userId} assigned to project ${params.projectId}`,
            },
          ],
        };
      }

      case 'leantime_remove_user_from_project': {
        const params = RemoveUserFromProjectSchema.parse(args);
        await leantime.removeUserFromProject(params.userId, params.projectId);
        return {
          content: [
            {
              type: 'text',
              text: `User ${params.userId} removed from project ${params.projectId}`,
            },
          ],
        };
      }

      case 'leantime_get_clients': {
        const clients = await leantime.getClients();
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(clients, null, 2),
            },
          ],
        };
      }

      case 'leantime_get_client': {
        const params = GetClientSchema.parse(args);
        const client = await leantime.getClient(params.clientId);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(client, null, 2),
            },
          ],
        };
      }

      case 'leantime_create_client': {
        const params = CreateClientSchema.parse(args);
        const clientId = await leantime.createClient(params);
        return {
          content: [
            {
              type: 'text',
              text: `Client created successfully with ID: ${clientId}`,
            },
          ],
        };
      }

      case 'leantime_update_client': {
        const { clientId, ...updates } = UpdateClientSchema.parse(args);
        await leantime.updateClient(clientId, updates);
        return {
          content: [
            {
              type: 'text',
              text: `Client ${clientId} updated`,
            },
          ],
        };
      }

      case 'leantime_delete_client': {
        const params = DeleteClientSchema.parse(args);
        await leantime.deleteClient(params.clientId);
        const result = {
          content: [
            {
              type: 'text',
              text: `Client ${params.clientId} deleted`,
            },
          ],
        };
        const logPath = path.join(os.tmpdir(), 'leantime-mcp-node.log');
        fs.appendFileSync(logPath, `[${new Date().toISOString()}] Tool success: ${name}\n`);
        return result;
      }

      case 'leantime_update_time_entry': {
        const params = UpdateTimeEntrySchema.parse(args);
        const { timesheetId, ...updates } = params;
        await leantime.updateTimeEntry(timesheetId, updates);
        return {
          content: [
            {
              type: 'text',
              text: `Time entry ${timesheetId} updated successfully`,
            },
          ],
        };
      }

      case 'leantime_delete_time_entry': {
        const params = DeleteTimeEntrySchema.parse(args);
        await leantime.deleteTimeEntry(params.timesheetId);
        return {
          content: [
            {
              type: 'text',
              text: `Time entry ${params.timesheetId} deleted successfully`,
            },
          ],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const logPath = path.join(os.tmpdir(), 'leantime-mcp-node.log');
    fs.appendFileSync(logPath, `[${new Date().toISOString()}] Tool error: ${name} - ${message}\n`);
    return {
      content: [
        {
          type: 'text',
          text: `Error: ${message}`,
        },
      ],
      isError: true,
    };
  }
});

// Start the server
async function main() {
  // Start REST API if enabled (for Ollama/self-hosted AI)
  if (process.env.ENABLE_REST_API === 'true') {
    startRestServer();
  }

  // Start MCP server on stdio
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Leantime MCP server started');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
