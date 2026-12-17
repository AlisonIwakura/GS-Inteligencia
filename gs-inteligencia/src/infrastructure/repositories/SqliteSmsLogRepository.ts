import type { SmsLog, SmsLogRepository } from '../../application/ports';
import type { Db } from '../db/database';

interface Row {
  id: number;
  chip_chave: string;
  imei: string | null;
  iccid: string | null;
  comando: string;
  acao: string;
  justificativa: string;
  usuario: string;
  gateway: string;
  referencia: string;
  simulado: number;
  enviado_em: string;
}

const toLog = (r: Row): SmsLog => ({
  id: r.id,
  chipChave: r.chip_chave,
  imei: r.imei ?? undefined,
  iccid: r.iccid ?? undefined,
  comando: r.comando,
  acao: r.acao,
  justificativa: r.justificativa,
  usuario: r.usuario,
  gateway: r.gateway,
  referencia: r.referencia,
  simulado: r.simulado === 1,
  enviadoEm: r.enviado_em,
});

export class SqliteSmsLogRepository implements SmsLogRepository {
  constructor(private readonly db: Db) {}

  countForChipSince(chipChave: string, desde: Date): number {
    const r = this.db
      .prepare('SELECT COUNT(*) AS n FROM sms_logs WHERE chip_chave = ? AND enviado_em >= ?')
      .get(chipChave, desde.toISOString()) as { n: number };
    return r.n;
  }

  lastForChip(chipChave: string): SmsLog | null {
    const r = this.db
      .prepare('SELECT * FROM sms_logs WHERE chip_chave = ? ORDER BY enviado_em DESC LIMIT 1')
      .get(chipChave) as Row | undefined;
    return r ? toLog(r) : null;
  }

  countSince(desde: Date): number {
    const r = this.db.prepare('SELECT COUNT(*) AS n FROM sms_logs WHERE enviado_em >= ?').get(desde.toISOString()) as {
      n: number;
    };
    return r.n;
  }

  save(log: SmsLog): SmsLog {
    const info = this.db
      .prepare(
        `INSERT INTO sms_logs (chip_chave, imei, iccid, comando, acao, justificativa, usuario, gateway, referencia, simulado, enviado_em)
         VALUES (@chipChave, @imei, @iccid, @comando, @acao, @justificativa, @usuario, @gateway, @referencia, @simulado, @enviadoEm)`,
      )
      .run({ ...log, imei: log.imei ?? null, iccid: log.iccid ?? null, simulado: log.simulado ? 1 : 0 });
    return { ...log, id: Number(info.lastInsertRowid) };
  }

  listForChip(chipChave: string, limite = 10): SmsLog[] {
    return (
      this.db
        .prepare('SELECT * FROM sms_logs WHERE chip_chave = ? ORDER BY enviado_em DESC LIMIT ?')
        .all(chipChave, limite) as Row[]
    ).map(toLog);
  }
}
