import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { ChamadoNaoEncontradoError } from '../../application/chamados/ChamadoQueries';
import { DocumentoNaoEncontradoError } from '../../application/documents/DocumentService';
import { findLogo, ROOT_DIR, type Container } from '../../container';
import { chamadosRoutes } from './routes/chamados';
import { chipsRoutes } from './routes/chips';
import { comandosRoutes } from './routes/comandos';
import { documentosRoutes } from './routes/documentos';
import { homeRoutes } from './routes/home';
import { viewHelpers } from './viewHelpers';

export function createApp(c: Container) {
  const app = express();
  app.disable('x-powered-by');
  app.set('view engine', 'ejs');
  app.set('views', path.join(ROOT_DIR, 'views'));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });
  const cache = { maxAge: c.env.NODE_ENV === 'production' ? '1d' : 0 };
  app.use(express.static(path.join(ROOT_DIR, 'public'), cache));
  app.use('/brand', express.static(path.join(ROOT_DIR, 'assets', 'brand'), cache));
  // Fontes servidas localmente (funciona na rede interna, sem Google Fonts)
  for (const f of ['inter', 'sora', 'jetbrains-mono']) {
    app.use(`/fonts/${f}`, express.static(path.join(ROOT_DIR, 'node_modules', '@fontsource', f), cache));
  }
  app.use(express.urlencoded({ extended: false, limit: '200kb' }));
  app.use(express.json({ limit: '200kb' }));

  app.use((_req, res, next) => {
    // TODO: substituir por autenticação real (SSO/AD) — hoje o usuário vem do .env.
    res.locals.usuario = c.env.APP_USER_NAME;
    res.locals.h = viewHelpers;
    res.locals.logo = findLogo();
    res.locals.smsUso = c.sms.usoDoMes();
    next();
  });

  app.use(homeRoutes(c));
  app.use(chamadosRoutes(c));
  app.use(chipsRoutes(c));
  app.use(comandosRoutes(c));
  app.use(documentosRoutes(c));

  app.use((_req, res) => {
    res.status(404).render('pages/erro', { pagina: '', titulo: 'Página não encontrada', mensagem: 'Página não encontrada.' });
  });

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const naoEncontrado = err instanceof ChamadoNaoEncontradoError || err instanceof DocumentoNaoEncontradoError;
    if (!naoEncontrado) console.error(`[erro] ${req.method} ${req.originalUrl}`, err);
    const status = naoEncontrado ? 404 : 500;
    const mensagem = naoEncontrado && err instanceof Error ? err.message : 'Erro inesperado. Tente novamente.';
    if (req.path.startsWith('/api/')) return res.status(status).json({ erro: mensagem });
    res.status(status).render('pages/erro', { pagina: '', titulo: 'Erro', mensagem });
  });

  return app;
}
