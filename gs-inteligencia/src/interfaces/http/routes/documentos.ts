import { Router } from 'express';
import multer from 'multer';
import { DocumentoInvalidoError, DocumentoNaoEncontradoError } from '../../../application/documents/DocumentService';
import { CATEGORIAS_DOCUMENTO, TAMANHO_MAXIMO_BYTES } from '../../../domain/documents/Documento';
import type { Container } from '../../../container';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: TAMANHO_MAXIMO_BYTES, files: 1 } });

export function documentosRoutes(c: Container) {
  const r = Router();

  const render = (res: import('express').Response, extra: Record<string, unknown> = {}, status = 200) => {
    const categoria = typeof res.req.query.categoria === 'string' ? res.req.query.categoria : '';
    const busca = typeof res.req.query.q === 'string' ? res.req.query.q : '';
    res.status(status).render('pages/documentos', {
      pagina: 'documentos',
      titulo: 'Documentos',
      documentos: c.documentos.list({ categoria, busca }),
      categorias: CATEGORIAS_DOCUMENTO,
      categoria,
      busca,
      erro: null,
      enviado: res.req.query.enviado === '1',
      abrirUpload: false,
      ...extra,
    });
  };

  r.get('/documentos', (_req, res) => render(res));

  r.post('/documentos', (req, res, next) => {
    upload.single('arquivo')(req, res, async (err: unknown) => {
      try {
        if (err) throw new DocumentoInvalidoError(err instanceof Error ? err.message : 'Falha no upload.');
        if (!req.file) throw new DocumentoInvalidoError('Selecione um arquivo.');
        await c.documentos.upload({
          titulo: String(req.body?.titulo ?? ''),
          categoria: String(req.body?.categoria ?? ''),
          descricao: String(req.body?.descricao ?? ''),
          nomeOriginal: Buffer.from(req.file.originalname, 'latin1').toString('utf8'),
          mimeType: req.file.mimetype,
          conteudo: req.file.buffer,
          usuario: res.locals.usuario,
        });
        res.redirect(303, '/documentos?enviado=1');
      } catch (e) {
        if (e instanceof DocumentoInvalidoError) return render(res, { erro: e.message, abrirUpload: true }, 422);
        next(e);
      }
    });
  });

  r.get('/documentos/:id/arquivo', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new DocumentoNaoEncontradoError('Documento não encontrado.');
    const { doc, conteudo } = await c.documentos.arquivo(id);
    const disp = req.query.download === '1' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `${disp}; filename*=UTF-8''${encodeURIComponent(doc.arquivoNome)}`);
    res.send(conteudo);
  });

  return r;
}
