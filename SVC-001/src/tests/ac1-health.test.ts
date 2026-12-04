import request from 'supertest';
import { createApp } from '../app';
import { loadEnvConfig } from '../config/env';

describe('AC-1: SVC-001 environment-based startup and GET /health', () => {
  it('loads configuration exclusively from environment variables without hardcoded endpoints', () => {
    const config = loadEnvConfig({});
    expect(config.serviceName).toBe('SVC-001');
    expect(config.host).toBeUndefined();
    expect(config.port).toBeUndefined();
    expect(config.database.connectionString).toBeUndefined();
    expect(config.database.host).toBeUndefined();
    expect(config.redis.url).toBeUndefined();
    expect(config.redis.host).toBeUndefined();
  });

  it('starts with minimal configuration and returns 200 with valid HealthStatus on GET /health', async () => {
    const container = createApp(loadEnvConfig({ SERVICE_NAME: 'SVC-001' }));
    try {
      const response = await request(container.app)
        .get('/health')
        .set('X-Correlation-Id', 'ac1-health-check-001');

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('UP');
      expect(response.body.details).toEqual(
        expect.objectContaining({
          service: 'SVC-001',
          database: 'not_configured',
          redis: 'not_configured',
        }),
      );
    } finally {
      await container.close();
    }
  });

  it('rejects X-Correlation-Id exceeding 128 characters with 400 validation_error', async () => {
    const container = createApp(loadEnvConfig({}));
    try {
      const response = await request(container.app)
        .get('/health')
        .set('X-Correlation-Id', 'x'.repeat(129));

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('validation_error');
    } finally {
      await container.close();
    }
  });
});
