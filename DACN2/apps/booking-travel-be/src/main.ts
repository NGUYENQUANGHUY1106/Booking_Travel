import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const demo = process.env.BOOKING_AI_DEMO === '1';
  if (demo && process.env.NODE_ENV === 'production') {
    throw new Error('Travel AI demo cannot run in production.');
  }
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const config = app.get(ConfigService);
  const port = config.get<number>('app.port', 3000);
  const prefix = config.get<string>('app.prefix', 'api');

  app.use(helmet());
  const configuredOrigins = process.env.CORS_ALLOWED_ORIGINS?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors(
    configuredOrigins?.length ? { origin: configuredOrigins } : undefined,
  );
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
  SwaggerModule.setup(
    'docs',
    app,
    SwaggerModule.createDocument(app, swaggerConfig),
  );

  if (demo) {
    await app.listen(port, '127.0.0.1');
  } else {
    await app.listen(port);
  }
}
void bootstrap();
