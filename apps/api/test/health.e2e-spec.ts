import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { buildOpenApiDocument, configureApp } from '../src/bootstrap';
import { loadEnv } from '../src/common/config/env';

describe('API foundation (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, loadEnv({ NODE_ENV: 'test' }));
    await app.init();
  });

  afterAll(async () => app.close());

  it('GET /api/v1/health returns ok', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', service: 'doctordm-api' });
  });

  it('returns the structured error shape for unknown routes', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/does-not-exist').expect(404);
    expect(res.body).toEqual(
      expect.objectContaining({ statusCode: 404, error: 'NOT_FOUND', message: expect.any(String) }),
    );
  });

  it('sets security headers', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('documents the health endpoint in OpenAPI', () => {
    const doc = buildOpenApiDocument(app);
    expect(Object.keys(doc.paths)).toContain('/api/v1/health');
  });
});
