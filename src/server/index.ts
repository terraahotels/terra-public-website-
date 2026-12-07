import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './config/db';
import { notificationService } from './services/notification.service';

async function bootstrap() {
  const enableViteDev = env.NODE_ENV === 'development';
  const app = await createApp({ enableViteDev });

  const port = env.PORT;
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(
      `[terraa-hotels] Platform running in ${env.NODE_ENV} mode on http://0.0.0.0:${port}`
    );
  });

  // Start in-process DB-backed email notification worker
  notificationService.startWorker();

  const shutdown = async (signal: string) => {
    console.log(`[terraa-hotels] Received ${signal}. Closing server and database connections...`);
    notificationService.stopWorker();
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[terraa-hotels] Failed to start server:', err);
  process.exit(1);
});
