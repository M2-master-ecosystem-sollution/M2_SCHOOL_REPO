import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env.SQL_HOST || 'localhost';
const sqlDbName = process.env.SQL_DB_NAME || 'm2_schools_db';
const user = process.env.SQL_ADMIN_USER || 'm2_schools_admin';
const password = process.env.SQL_ADMIN_PASSWORD || '';
const port = process.env.SQL_PORT ? parseInt(process.env.SQL_PORT, 10) : 5432;

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host: sqlHost,
    user: user,
    password: password,
    database: sqlDbName,
    port: port,
    ssl: false,
  },
  verbose: true,
});
