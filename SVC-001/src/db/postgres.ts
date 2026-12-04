import { Pool, PoolConfig } from 'pg';
import { AppEnvConfig } from '../config/env';

export interface DatabaseConnectionHelper {
  isConfigured(): boolean;
  getPool(): Pool | null;
  checkConnection(): Promise<boolean>;
  close(): Promise<void>;
}

/**
 * PostgreSQL connection helper configured exclusively via environment variables.
 * No hostnames, ports, connection strings, or credentials are hardcoded.
 * TODO: Add migration and data seeding strategy once defined in the specification.
 */
export function createPostgresConnectionHelper(
  dbConfig: AppEnvConfig['database'],
): DatabaseConnectionHelper {
  const configured = Boolean(dbConfig.connectionString || (dbConfig.host && dbConfig.database));

  let pool: Pool | null = null;

  if (configured) {
    const poolConfig: PoolConfig = dbConfig.connectionString
      ? { connectionString: dbConfig.connectionString }
      : {
          host: dbConfig.host,
          port: dbConfig.port,
          database: dbConfig.database,
          user: dbConfig.user,
          password: dbConfig.password,
        };

    if (
      dbConfig.sslMode === 'require' ||
      dbConfig.sslMode === 'verify-ca' ||
      dbConfig.sslMode === 'verify-full'
    ) {
      poolConfig.ssl = { rejectUnauthorized: true };
    }

    pool = new Pool(poolConfig);
    pool.on('error', () => {
      // Prevent unhandled 'error' events on idle client disconnects from crashing the process.
    });
  }

  return {
    isConfigured(): boolean {
      return configured;
    },
    getPool(): Pool | null {
      return pool;
    },
    async checkConnection(): Promise<boolean> {
      if (!pool) {
        return false;
      }
      const client = await pool.connect();
      try {
        await client.query('SELECT 1');
        return true;
      } finally {
        client.release();
      }
    },
    async close(): Promise<void> {
      if (pool) {
        await pool.end();
        pool = null;
      }
    },
  };
}
