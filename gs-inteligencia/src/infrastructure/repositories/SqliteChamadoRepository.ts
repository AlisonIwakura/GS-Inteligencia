import type { ChamadoRepository } from '../../application/ports';
import { ProtocoloEmUsoError, type Chamado, type IscaDoChamado } from '../../domain/chamados/Chamado';
import type { Db } from '../db/database';

interface ChamadoRow {
  id: number;
  protocolo: string;
  empresa: string;
  data_entrada: string;
  prazo_dias_uteis: number;
  prazo_analise: string;
  observacoes: string;
  status: Chamado['status'];
  criado_por: string;
  criado_em: string;
}
interface IscaRow {
  device_id: string;
  identificado: number;
  modelo: string | null;
  fabricante: string | null;
  plataforma: string | null;
}

export class SqliteChamadoRepository implements ChamadoRepository {
  constructor(private readonly db: Db) {}

  ultimoProtocolo(): string | null {
    const row = this.db.prepare('SELECT protocolo FROM chamados ORDER BY id DESC LIMIT 1').get() as
      | { protocolo: string }
      | undefined;
    return row?.protocolo ?? null;
  }

  save(c: Chamado): Chamado {
    try {
      return this.inserir(c);
    } catch (e) {
      // Corrida entre dois cadastros com o mesmo número: a UNIQUE do banco é a garantia final.
      if ((e as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') throw new ProtocoloEmUsoError(c.protocolo);
      throw e;
    }
  }

  private inserir(c: Chamado): Chamado {
    return this.db.transaction(() => {
      const info = this.db
        .prepare(
          `INSERT INTO chamados (protocolo, empresa, data_entrada, prazo_dias_uteis, prazo_analise, observacoes, status, criado_por, criado_em)
           VALUES (@protocolo, @empresa, @dataEntrada, @prazoDiasUteis, @prazoAnalise, @observacoes, @status, @criadoPor, @criadoEm)`,
        )
        .run({ ...c });
      const id = Number(info.lastInsertRowid);
      const ins = this.db.prepare(
        `INSERT INTO chamado_iscas (chamado_id, ordem, device_id, identificado, modelo, fabricante, plataforma)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      );
      c.iscas.forEach((i, ordem) =>
        ins.run(id, ordem, i.id, i.identificado ? 1 : 0, i.modelo ?? null, i.fabricante ?? null, i.plataforma ?? null),
      );
      return { ...c, id };
    })();
  }

  findByProtocolo(protocolo: string): Chamado | null {
    const row = this.db.prepare('SELECT * FROM chamados WHERE protocolo = ?').get(protocolo) as ChamadoRow | undefined;
    return row ? this.hydrate(row) : null;
  }

  list(filtro: { busca?: string; limite?: number } = {}): Chamado[] {
    const limite = Math.min(Math.max(filtro.limite ?? 50, 1), 500);
    const q = (filtro.busca ?? '').trim();
    const rows = q
      ? (this.db
          .prepare(
            `SELECT DISTINCT c.* FROM chamados c LEFT JOIN chamado_iscas i ON i.chamado_id = c.id
             WHERE c.protocolo LIKE @q OR c.empresa LIKE @q OR i.device_id LIKE @q
             ORDER BY c.id DESC LIMIT @limite`,
          )
          .all({ q: `%${q}%`, limite }) as ChamadoRow[])
      : (this.db.prepare('SELECT * FROM chamados ORDER BY id DESC LIMIT ?').all(limite) as ChamadoRow[]);
    return rows.map((r) => this.hydrate(r));
  }

  private hydrate(r: ChamadoRow): Chamado {
    const iscas = (
      this.db
        .prepare('SELECT device_id, identificado, modelo, fabricante, plataforma FROM chamado_iscas WHERE chamado_id = ? ORDER BY ordem')
        .all(r.id) as IscaRow[]
    ).map<IscaDoChamado>((i) => ({
      id: i.device_id,
      identificado: i.identificado === 1,
      modelo: i.modelo ?? undefined,
      fabricante: i.fabricante ?? undefined,
      plataforma: i.plataforma ?? undefined,
    }));
    return {
      id: r.id,
      protocolo: r.protocolo,
      empresa: r.empresa,
      dataEntrada: r.data_entrada,
      prazoDiasUteis: r.prazo_dias_uteis,
      prazoAnalise: r.prazo_analise,
      iscas,
      observacoes: r.observacoes,
      status: r.status,
      criadoPor: r.criado_por,
      criadoEm: r.criado_em,
    };
  }
}
