import { Router } from 'express';
import type { Container } from '../../../container';

export function comandosRoutes(c: Container) {
  const r = Router();
  r.get('/comandos', (req, res) => {
    const q = (k: string) => (typeof req.query[k] === 'string' ? (req.query[k] as string).trim() : '');
    const aba = q('aba') === 'operacional' ? 'operacional' : 'migracao';
    const deviceId = q('id').replace(/[^A-Za-z0-9]/g, '').slice(0, 30);
    const resultado = c.searchCommands.execute({
      categoria: aba,
      filtro: q('f'),
      busca: q('q'),
      deviceId,
      somenteModelo: q('modelo') === '1',
    });
    const filtros =
      aba === 'migracao'
        ? [['', 'Todas as plataformas'], ['Sitallcom', 'Sitallcom'], ['Datora', 'Datora']]
        : [['', 'Todos os fabricantes'], ['Suntech', 'Suntech'], ['Queclink', 'Queclink']];
    res.render('pages/comandos', {
      pagina: 'comandos',
      titulo: 'Comandos',
      aba,
      filtro: q('f'),
      busca: q('q'),
      deviceId,
      somenteModelo: q('modelo') === '1',
      filtros,
      ...resultado,
    });
  });
  return r;
}
