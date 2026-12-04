import Redis, { RedisOptions } from 'ioredis';
import { AppEnvConfig } from '../config/env';

export interface RedisConnectionHelper {
  isConfigured(): boolean;
  getClient(): Redis | null;
  checkConnection(): Promise<boolean>;
  close(): Promise<void>;
}

/**
 * Redis connection helper for the MFA session store (OTP and login transactions),
 * configured exclusively via environment variables.
 * No hostnames, ports, URLs, or passwords are hardcoded.
 */
export function createRedisConnectionHelper(
  redisConfig: AppEnvConfig['redis'],
): RedisConnectionHelper {
  const configured = Boolean(redisConfig.url || redisConfig.host);

  let client: Redis | null = null;

  if (configured) {
    const options: RedisOptions = {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
    };

    if (redisConfig.password) {
      options.password = redisConfig.password;
    }
    if (redisConfig.tls) {
      options.tls = {};
    }

    if (redisConfig.url) {
      client = new Redis(redisConfig.url, options);
    } else {
      client = new Redis({
        ...options,
        host: redisConfig.host,
        port: redisConfig.port,
      });
    }
    client.on('error', () => {
      // Prevent unhandled 'error' events on idle Redis disconnects from crashing the process.
    });
  }

  return {
    isConfigured(): boolean {
      return configured;
    },
    getClient(): Redis | null {
      return client;
    },
    async checkConnection(): Promise<boolean> {
      if (!client) {
        return false;
      }
      if (client.status === 'wait') {
        await client.connect();
      }
      const pong = await client.ping();
      return pong === 'PONG';
    },
    async close(): Promise<void> {
      if (client) {
        await client.quit().catch(() => {
          client?.disconnect();
        });
        client = null;
      }
    },
  };
}
