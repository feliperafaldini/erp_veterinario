import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AllExceptionsFilter } from '../common/filters';

/**
 * Configuração HTTP compartilhada entre o bootstrap de produção (main.ts) e
 * o app dos testes de integração (test/helpers.ts), para que os testes
 * exercitem o mesmo formato de erro, headers de segurança, validação e
 * prefixo de rota que os clientes reais recebem.
 *
 * CORS e listen ficam no main.ts por dependerem do ambiente de deploy.
 */
export function configureApp(app: INestApplication): void {
  app.use(cookieParser());

  app.use(helmet());

  app.useGlobalFilters(new AllExceptionsFilter());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.setGlobalPrefix('api');
}
