export const FORMATO_PROTOCOLO = 'AAAA-NNNNNN (ex.: 2026-000265)';

/** Protocolo de atendimento no formato AAAA-NNNNNN (ex.: 2026-000264). Informado manualmente pelo analista. */
export class Protocolo {
  private constructor(
    readonly ano: number,
    readonly sequencia: number,
  ) {}

  static of(ano: number, sequencia: number): Protocolo {
    if (!Number.isInteger(ano) || ano < 2000 || ano > 2999) throw new Error('Ano de protocolo inválido');
    if (!Number.isInteger(sequencia) || sequencia < 1 || sequencia > 999999)
      throw new Error('Sequência de protocolo inválida');
    return new Protocolo(ano, sequencia);
  }

  /** Formato canônico estrito (AAAA-NNNNNN). */
  static parse(valor: string): Protocolo {
    const m = /^(\d{4})-(\d{6})$/.exec(String(valor ?? '').trim());
    if (!m) throw new Error(`Protocolo inválido: "${valor}"`);
    return Protocolo.of(Number(m[1]), Number(m[2]));
  }

  /**
   * Valor digitado pelo analista (CA-04): aceita `-`, `/` ou `.` como separador e
   * completa a sequência com zeros — "2026-265" → 2026-000265.
   */
  static informado(valor: string): Protocolo {
    const erro = new Error(`Protocolo inválido: use ${FORMATO_PROTOCOLO}.`);
    const m = /^(\d{4})\s*[-/.]\s*(\d{1,6})$/.exec(String(valor ?? '').trim());
    if (!m) throw erro;
    try {
      return Protocolo.of(Number(m[1]), Number(m[2]));
    } catch {
      throw erro;
    }
  }

  toString(): string {
    return `${this.ano}-${String(this.sequencia).padStart(6, '0')}`;
  }
}
