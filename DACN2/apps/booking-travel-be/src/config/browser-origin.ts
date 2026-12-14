import { IoAdapter } from '@nestjs/platform-socket.io';
import type { INestApplication } from '@nestjs/common';
import type { Server, ServerOptions } from 'socket.io';
import { configuredOrigins } from './production-environment';

export function browserOriginPolicy(env: NodeJS.ProcessEnv) {
  const allowed = new Set(configuredOrigins(env.CORS_ALLOWED_ORIGINS));
  const openForDevelopment =
    allowed.size === 0 && env.NODE_ENV !== 'production';

  const allowsOrigin = (origin: string | undefined) =>
    origin === undefined || openForDevelopment || allowed.has(origin);

  return {
    allowsOrigin,
    corsOrigin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => callback(null, allowsOrigin(origin)),
  };
}

export class BrowserOriginIoAdapter extends IoAdapter {
  constructor(
    app: INestApplication,
    private readonly policy: ReturnType<typeof browserOriginPolicy>,
  ) {
    super(app);
  }

  override createIOServer(
    port: number,
    options?: Partial<ServerOptions>,
  ): Server {
    const serverOptions: Partial<ServerOptions> = {
      ...options,
      cors: {
        credentials: true,
        origin: this.policy.corsOrigin,
      },
      allowRequest: (request, callback) =>
        callback(null, this.policy.allowsOrigin(request.headers.origin)),
    };
    return super.createIOServer(port, serverOptions) as Server;
  }
}
