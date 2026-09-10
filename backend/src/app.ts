import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { openApiDocument } from './docs/swagger';
import { errorHandler, notFoundHandler } from './middleware/error';
import { generalLimiter } from './middleware/rateLimit';
import { ensureUploadDir } from './middleware/upload';
import routes from './routes';

export function createApp(): Express {
  const app = express();

  ensureUploadDir();

  // Behind the Docker/nginx proxy, `req.ip` must come from X-Forwarded-For for
  // rate limiting to key on the real client.
  app.set('trust proxy', 1);

  app.use(
    helmet({
      // Swagger UI and file downloads need to be embeddable from the SPA origin.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: env.isProduction ? undefined : false,
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        // Same-origin and non-browser callers (curl, Supertest) send no Origin.
        if (!origin || env.allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} is not allowed by CORS`));
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  if (!env.isTest) {
    app.use(morgan(env.isProduction ? 'combined' : 'dev'));
  }

  app.use('/api', generalLimiter);
  app.use('/api', routes);

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument, {
    customSiteTitle: 'Collaborative Todo API',
  }));
  app.get('/api/docs.json', (_req, res) => {
    res.json(openApiDocument);
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
