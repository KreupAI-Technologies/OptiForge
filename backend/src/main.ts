import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { BodyValidationPipe } from './common/validation/body-validation.pipe';
import { UntypedBodyPipe } from './common/validation/untyped-body.pipe';
import { LinkFieldsPipe } from './common/validation/link-fields.pipe';
import { assertDemoModeAllowed } from './common/config/demo-mode';
import { assertSecretsSafe } from './common/config/secrets-check';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { AppLogger } from './common/logging/app-logger';
import { configureSecurityHeaders, getCorsConfig } from './common/security/security.config';
import { parseTrustProxy } from './common/security/trust-proxy';

async function bootstrap() {
  // Fail fast if the auth bypass is switched on outside the demo deployment.
  assertDemoModeAllowed();
  // Fail fast on missing, short or placeholder secrets (strict in production).
  assertSecretsSafe();

  // Logs: JSON lines with correlation, company and user ids in production;
  // readable text in development. See common/logging/app-logger.ts for
  // LOG_FORMAT and LOG_LEVEL.
  const logger = new AppLogger();
  process.on('unhandledRejection', (reason) => {
    // Same outcome as Node's default (exit), but logged as JSON first.
    logger.error(
      reason instanceof Error ? reason : { msg: 'unhandledRejection', reason: String(reason) },
      undefined,
      'Process',
    );
    process.exit(1);
  });
  process.on('uncaughtException', (err) => {
    logger.error(err, undefined, 'Process');
    process.exit(1);
  });

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger });
  const configService = app.get(ConfigService);

  // Which proxies may set X-Forwarded-For (drives req.ip, used by the rate
  // limiter and audit logs). Unset = none. Behind one load balancer: 1.
  app.set('trust proxy', parseTrustProxy(configService.get('TRUST_PROXY')));

  // Global prefix
  const apiPrefix = configService.get('API_PREFIX') || 'api/v1';
  app.setGlobalPrefix(apiPrefix);

  // Cookie Parser
  app.use(cookieParser());

  // Security Headers
  configureSecurityHeaders(app);

  // CORS
  const frontendUrl = configService.get('FRONTEND_URL') || 'http://localhost:3000';
  app.enableCors(getCorsConfig(frontendUrl));

  // Filters
  app.useGlobalFilters(new GlobalExceptionFilter());

  // Validation
  app.useGlobalPipes(
    new BodyValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
    // Bodies without a DTO class (any / Partial<T> / inline types) are not seen
    // by ValidationPipe; this strips prototype keys, nested ORM writes and
    // unbounded nesting from them.
    new UntypedBodyPipe(),
    // Stored links (fileUrl, website, ...) can't be javascript:/data: links.
    new LinkFieldsPipe(),
  );

  const port = configService.get('PORT') || 8000;

  // Swagger documentation (Disabled in production)

  if (configService.get('NODE_ENV') !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('OptiForge ERP API')
      .setDescription('OptiForge ERP System API Documentation')
      .setVersion('1.0')
      .addBearerAuth()
      .addTag('Authentication')
      .addTag('CRM')
      .addTag('Sales')
      .addTag('Inventory')
      .addTag('Production')
      .addTag('Finance')
      .addTag('HR')
      .addTag('Procurement')
      .addTag('Logistics')
      .addTag('Support')
      .addTag('IT Admin')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
    console.log(`📚 API Documentation: http://localhost:${port}/api/docs`);
  }

  await app.listen(port);

  console.log(`🚀 Application is running on: http://localhost:${port}/${apiPrefix}`);
}

bootstrap();
