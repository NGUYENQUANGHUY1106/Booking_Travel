import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import {
  BrowserOriginIoAdapter,
  browserOriginPolicy,
} from './config/browser-origin';

async function bootstrap() {
  const demo = process.env.BOOKING_AI_DEMO === '1';
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });
  const config = app.get(ConfigService);
  const port = config.get<number>('app.port', 3000);
  const prefix = config.get<string>('app.prefix', 'api');

  if (
    process.env.RENDER === 'true' &&
    process.env.RENDER_PROXY_TRUST === 'true'
  )
    app.set('trust proxy', 1);
  app.use(helmet());
  const originPolicy = browserOriginPolicy(process.env);
  app.enableCors({ origin: originPolicy.corsOrigin });
  app.useWebSocketAdapter(new BrowserOriginIoAdapter(app, originPolicy));
  app.setGlobalPrefix(prefix);
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Booking Travel API')
    .setDescription(
      'Booking Travel API, including versioned Vietnam address catalogs.',
    )
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, () =>
    SwaggerModule.createDocument(app, swaggerConfig),
  );

  await app.listen(port, demo ? '127.0.0.1' : '0.0.0.0');

  let closing = false;
  const shutdown = async (signal: NodeJS.Signals) => {
    if (closing) return;
    closing = true;
    try {
      await app.close();
      Logger.log(`Shutdown complete (${signal})`, 'Bootstrap');
      process.exit(0);
    } catch (error) {
      Logger.error(
        `Shutdown failed: ${error instanceof Error ? error.name : 'UNKNOWN'}`,
        'Bootstrap',
      );
      process.exit(1);
    }
  };
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  process.once('SIGINT', () => void shutdown('SIGINT'));
}
void bootstrap();
