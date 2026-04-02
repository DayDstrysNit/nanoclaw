#!/usr/bin/env node

/**
 * REST-only server for Leantime
 * For use with Ollama and self-hosted AI tools
 */

import { startRestServer } from './rest-server.js';

console.log('Starting Leantime REST API server...');
startRestServer();
