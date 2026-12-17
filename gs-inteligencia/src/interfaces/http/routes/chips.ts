import { Router } from 'express';
import { z } from 'zod';
import { ConsultaInvalidaError } from '../../../application/chips/ConsultChipStatus';
import {
  CredenciaisEseyeInvalidasError,
  EseyeDesconectadaError,
  FalhaConsultaEseyeError,
  FalhaLoginEseyeError,
} from '../../../application/chips/EseyeSessao';
import { SmsBloqueadoError } from '../../../application/chips/RequestSms';
import { TIPOS_BUSCA, type TipoBusca } from '../../../domain/chips/ChipStatus';
import type { Container } from '../../../container';

const tipoSchema = z.enum(TIPOS_BUSCA as [TipoBusca, ...TipoBusca[]]).catch('IMEI');

const smsForm = z.object({
  tipo: tipoSchema,
  valor: z.string().trim().default(''),
  comandoId: z.string().default(''),
  justificativa: z.string().max(500).default(''),
  acao: z.enum(['revisar', 'confirmar', 'cancelar']).default('revisar'),
  situacao: z.enum(['viagem', 'bancada']).catch('viagem'),
});

const conectarForm = z.object({
  usuario: z.string().max(200).default(''),
  senha: z.string().max(500).default(''),
  mfa: z.string().max(20).default(''),
  voltar: z.string().max(500).default('/chips'),
});

/** Só volta para telas do próprio módulo (evita redirecionamento aberto). */
const destinoSeguro = (v: string | undefined) => (v && /^\/chips(\?[^\s]*)?$/.test(v) ? v : '/chips');

export function chipsRoutes(c: Container) {
  const r = Router();
  type Res = import('express').Response;

  const telaConectar = (res: Res, extra: { voltar?: string; usuario?: string; erros?: string[]; aviso?: string } = {}, status = 200) => {
    const estado = c.eseyeSessao.estado();
    res.status(status).render('pages/chips-conectar', {
      pagina: 'chips',
      titulo: 'Status do chip',
      voltar: destinoSeguro(extra.voltar),
      usuario: extra.usuario ?? '',
      erros: extra.erros ?? [],
      aviso: extra.aviso ?? (estado.expirou ? 'A sessão na Eseye expirou. Conecte novamente.' : null),
    });
  };

  r.post('/chips/conectar', async (req, res) => {
    const f = conectarForm.parse(req.body ?? {});
    try {
      await c.eseyeSessao.conectar({ usuario: f.usuario, senha: f.senha, mfa: f.mfa, operador: res.locals.usuario });
      res.redirect(303, destinoSeguro(f.voltar));
    } catch (e) {
      const erros =
        e instanceof CredenciaisEseyeInvalidasError ? e.erros : e instanceof FalhaLoginEseyeError ? [e.message] : null;
      if (!erros) throw e;
      telaConectar(res, { voltar: f.voltar, usuario: f.usuario, erros }, 422);
    }
  });

  r.post('/chips/desconectar', async (_req, res) => {
    await c.eseyeSessao.desconectar();
    res.redirect(303, '/chips');
  });

  // CA-16: o módulo inteiro (consulta e SMS) exige sessão na Eseye.
  r.use('/chips', (req, res, next) => {
    if (c.eseyeSessao.estado().conectado) return next();
    if (req.method === 'GET') return telaConectar(res, { voltar: req.originalUrl });
    res.redirect(303, '/chips');
  });

  async function montar(tipo: TipoBusca, valor: string, situacao: 'viagem' | 'bancada', extra: Record<string, unknown> = {}) {
    let resultado = null;
    let erro: string | null = null;
    if (valor) {
      try {
        resultado = await c.consultChip.execute(tipo, valor);
      } catch (e) {
        if (e instanceof ConsultaInvalidaError || e instanceof FalhaConsultaEseyeError) erro = e.message;
        else throw e;
      }
    }
    return {
      pagina: 'chips',
      titulo: 'Status do chip',
      tipo,
      valor,
      situacao,
      resultado,
      erro,
      comandos: valor ? c.sms.comandosPara(valor) : [],
      historico: resultado?.chip ? c.sms.historico(resultado.chip) : [],
      smsCfg: c.sms.regras(),
      etapaSms: 'idle',
      previa: null,
      enviado: null,
      smsValores: { comandoId: '', justificativa: '' },
      sessao: c.eseyeSessao.estado(),
      ...extra,
    };
  }

  /** CA-18: portal derrubou a sessão no meio da operação → volta para a conexão preservando a busca. */
  const seDesconectou = (res: Res, e: unknown, voltar: string) => {
    if (!(e instanceof EseyeDesconectadaError)) throw e;
    telaConectar(res, { voltar, aviso: 'A sessão na Eseye expirou. Conecte novamente.' });
  };

  r.get('/chips', async (req, res) => {
    const tipo = tipoSchema.parse(req.query.tipo);
    const valor = typeof req.query.valor === 'string' ? req.query.valor.trim() : '';
    const situacao = req.query.situacao === 'bancada' ? 'bancada' : 'viagem';
    try {
      res.render('pages/chips', await montar(tipo, valor, situacao));
    } catch (e) {
      seDesconectou(res, e, req.originalUrl);
    }
  });

  r.post('/chips/sms', async (req, res) => {
    const f = smsForm.parse(req.body ?? {});
    try {
      await tratarSms(f, res);
    } catch (e) {
      if (e instanceof FalhaConsultaEseyeError) {
        // Não repete a busca que acabou de falhar: mostra a tela com a mensagem.
        return res.status(502).render('pages/chips', await montar(f.tipo, '', f.situacao, { valor: f.valor, erro: e.message }));
      }
      seDesconectou(res, e, `/chips?tipo=${f.tipo}&valor=${encodeURIComponent(f.valor)}`);
    }
  });

  async function tratarSms(f: z.infer<typeof smsForm>, res: Res) {
    const pedido = { tipo: f.tipo, valor: f.valor, comandoId: f.comandoId, justificativa: f.justificativa, usuario: res.locals.usuario };
    const smsValores = { comandoId: f.comandoId, justificativa: f.justificativa };

    if (f.acao === 'cancelar') return res.redirect(303, `/chips?tipo=${f.tipo}&valor=${encodeURIComponent(f.valor)}`);

    if (f.acao === 'revisar') {
      const previa = await c.sms.previa(pedido);
      return res
        .status(previa.avaliacao.permitido ? 200 : 422)
        .render('pages/chips', await montar(f.tipo, f.valor, f.situacao, { etapaSms: previa.avaliacao.permitido ? 'confirmar' : 'idle', previa, smsValores }));
    }

    try {
      const enviado = await c.sms.confirmar(pedido);
      res.render('pages/chips', await montar(f.tipo, f.valor, f.situacao, { etapaSms: 'enviado', enviado }));
    } catch (e) {
      if (!(e instanceof SmsBloqueadoError)) throw e;
      res.status(422).render('pages/chips', await montar(f.tipo, f.valor, f.situacao, { etapaSms: 'idle', previa: e.previa, smsValores }));
    }
  }

  return r;
}
