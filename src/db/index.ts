/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * PostgreSQL Connection Abstraction & Drizzle Client
 * Browser-safe isomorphic interface.
 */

import * as schema from './schema.ts';

export interface DatabaseConfig {
  host?: string;
  user?: string;
  password?: string;
  database?: string;
  port?: number;
  isConfigured: boolean;
}

export const getDatabaseConfig = (): DatabaseConfig => {
  const env =
    typeof process !== 'undefined' && process.env
      ? process.env
      : ((import.meta as any).env as Record<string, string | undefined>) || {};

  const host = env.SQL_HOST;
  const user = env.SQL_USER;
  const password = env.SQL_PASSWORD;
  const database = env.SQL_DB_NAME;
  const port = env.SQL_PORT ? parseInt(env.SQL_PORT, 10) : 5432;

  const isConfigured = Boolean(host && user && database);

  return {
    host,
    user,
    password,
    database,
    port,
    isConfigured,
  };
};

let serverDbProvider: (() => any) | null = null;

/**
 * Registers the Node-only Drizzle DB provider from server.ts without introducing
 * static PostgreSQL/pg imports into Vite client bundles.
 */
export const registerServerDbProvider = (provider: () => any): void => {
  serverDbProvider = provider;
};

/**
 * Returns the live Drizzle PostgreSQL client in Node.js when configured and registered.
 * In browser environments, direct TCP connections are not supported and this returns null.
 */
export const getDb = (): any | null => {
  if (typeof window !== 'undefined') return null;
  if (!getDatabaseConfig().isConfigured) return null;
  return serverDbProvider ? serverDbProvider() : null;
};

export { schema };
