import { drizzle } from 'drizzle-orm/node-postgres';
import pkg from 'pg';
import * as schema from './schema.ts';

const { Pool } = pkg;

// Check if SQL database connection is configured
export const isSqlConfigured = Boolean(process.env.SQL_HOST && process.env.SQL_DB_NAME);

// Add global connection pool caching to persist across hot-reloads
declare global {
  var _postgresPool: InstanceType<typeof Pool> | undefined;
}

// Function to create or retrieve the connection pool.
export const createPool = () => {
  if (!isSqlConfigured) {
    return undefined;
  }
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      connectionTimeoutMillis: 5000,
    });

    // Prevent unhandled pool-level errors from crashing the application
    global._postgresPool.on('error', (err: any) => {
      console.warn('Postgres connection notice:', err?.message || err);
    });
  }
  return global._postgresPool;
};

// Create or retrieve the pool instance.
const pool = createPool();

// Initialize Drizzle with the pool (or a dummy fallback pool if not configured)
export const db = pool ? drizzle(pool, { schema }) : (null as any);
export type SchemaType = typeof schema;
