import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Valida todos los DTOs (RF-30/RF-31): descarta campos desconocidos y responde 400
  // con los mensajes de cada regla incumplida.
  // Lee la cookie refresh_token de la web (SDD 7.4).
  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
