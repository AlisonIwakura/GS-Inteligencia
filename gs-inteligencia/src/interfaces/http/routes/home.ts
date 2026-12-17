import { Router } from 'express';
import type { Container } from '../../../container';

export function homeRoutes(c: Container) {
  const r = Router();
  r.get('/', (_req, res) => {
    res.render('pages/home', { pagina: 'inicio', titulo: 'Início', ultimos: c.chamados.list(undefined, 5) });
  });
  r.get('/saude', (_req, res) => {
    res.json({ ok: true, eseye: c.eseye.nome, agora: c.clock.now().toISOString() });
  });
  return r;
}
