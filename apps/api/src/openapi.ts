import 'reflect-metadata';
import { writeFileSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { buildOpenApiDocument, configureApp } from './bootstrap';
import { loadEnv } from './common/config/env';

/** Writes openapi.json for docs/api-specification.md and client generation. */
async function exportSpec(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app, loadEnv());
  await app.init();
  writeFileSync('openapi.json', JSON.stringify(buildOpenApiDocument(app), null, 2) + '\n');
  await app.close();
}

void exportSpec();
