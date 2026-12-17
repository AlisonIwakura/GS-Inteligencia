import { Router } from 'express';
import { z } from 'zod';
import { identifyDevices } from '../../../application/chamados/IdentifyDevices';
import { toIsoDate } from '../../../domain/chamados/businessDays';
import { ChamadoInvalidoError } from '../../../domain/chamados/Chamado';
import type { Container } from '../../../container';

const form = z.object({
  empresa: z.string().default(''),
  protocolo: z.string().max(40).default(''),
  dataEntrada: z.string().default(''),
  ids: z.string().default(''),
  observacoes: z.string().max(2000).default(''),
});

export function chamadosRoutes(c: Container) {
  const r = Router();

  const renderLista = (res: import('express').Response, extra: Record<string, unknown> = {}, status = 200) => {
    const busca = typeof res.req.query.q === 'string' ? res.req.query.q : '';
    res.status(status).render('pages/chamados', {
      pagina: 'chamados',
      titulo: 'Gerar chamado (PDF)',
      chamados: c.chamados.list(busca, 50),
      busca,
      valores: { empresa: '', protocolo: '', dataEntrada: toIsoDate(c.clock.now()), ids: '', observacoes: '' },
      ultimoProtocolo: c.chamados.ultimoProtocolo(),
      erros: [],
      prazoDias: c.env.PRAZO_ANALISE_DIAS_UTEIS,
      ...extra,
    });
  };

  r.get('/chamados', (_req, res) => renderLista(res));

  r.post('/chamados', (req, res) => {
    const valores = form.parse(req.body ?? {});
    try {
      const chamado = c.createChamado.execute({
        protocolo: valores.protocolo,
        empresa: valores.empresa,
        dataEntrada: valores.dataEntrada || undefined,
        idsTexto: valores.ids,
        observacoes: valores.observacoes,
        usuario: res.locals.usuario,
      });
      res.redirect(303, `/chamados/${encodeURIComponent(chamado.protocolo)}?criado=1`);
    } catch (e) {
      if (e instanceof ChamadoInvalidoError) return renderLista(res, { valores, erros: e.erros }, 422);
      throw e;
    }
  });

  r.get('/chamados/:protocolo', (req, res) => {
    const chamado = c.chamados.get(req.params.protocolo);
    res.render('pages/chamado-detalhe', {
      pagina: 'chamados',
      titulo: `Chamado ${chamado.protocolo}`,
      chamado,
      criado: req.query.criado === '1',
    });
  });

  r.get('/chamados/:protocolo/pdf', async (req, res) => {
    const { nomeArquivo, conteudo } = await c.chamados.pdfDe(req.params.protocolo);
    const disp = req.query.download === '1' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disp}; filename="${nomeArquivo}"`);
    res.send(conteudo);
  });

  r.post('/api/dispositivos/identificar', (req, res) => {
    const ids = typeof req.body?.ids === 'string' ? req.body.ids : '';
    res.json({ dispositivos: identifyDevices(ids) });
  });

  return r;
}
