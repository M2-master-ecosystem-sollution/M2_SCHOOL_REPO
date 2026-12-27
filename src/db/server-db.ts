/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * PostgreSQL Server-Side Connection Pool & Drizzle ORM
 * Node.js Runtime Only (server.ts / migrations / background tasks)
 */

import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

const { Pool } = pg;

declare global {
  var _serverPostgresPool: pg.Pool | undefined;
}

export const createServerPool = (): pg.Pool => {
  if (!global._serverPostgresPool) {
    global._serverPostgresPool = new Pool({
      host: process.env.SQL_HOST || 'localhost',
      user: process.env.SQL_USER || 'm2_schools_app',
      password: process.env.SQL_PASSWORD || '',
      database: process.env.SQL_DB_NAME || 'm2_schools_db',
      port: process.env.SQL_PORT ? parseInt(process.env.SQL_PORT, 10) : 5432,
      max: 10,
      connectionTimeoutMillis: 15000,
      idleTimeoutMillis: 30000,
    });

    global._serverPostgresPool.on('error', (err) => {
      console.error('[PostgreSQL Server Pool] Error on idle client:', err);
    });
  }

  return global._serverPostgresPool;
};

export const getServerDb = () => {
  const pool = createServerPool();
  return drizzle(pool, { schema });
};

export { schema };
