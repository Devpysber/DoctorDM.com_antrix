import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp, mountSwagger } from './bootstrap';
import { loadEnv } from './common/config/env';

async function main(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule, { rawBody: true });
  configureApp(app, env);
  if (env.SWAGGER_ENABLED) mountSwagger(app);
  await app.listen(env.API_PORT);
  Logger.log(`API listening on http://localhost:${env.API_PORT}/api/v1`, 'Bootstrap');
}

void main();
