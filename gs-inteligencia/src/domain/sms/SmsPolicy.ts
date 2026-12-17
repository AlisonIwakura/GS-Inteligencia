/**
 * Regras de envio de SMS (cobrado). Consultar status NUNCA envia SMS.
 * Valores-padrão são PROPOSTA — validar com a operação (ver .env).
 */
export type StatusChip = 'Active' | 'Available' | 'Unknown';

export interface SmsPolicyConfig {
  limiteDiarioPorChip: number;
  intervaloMinimoMinutos: number;
  cotaMensal: number;
  alertaCotaPercentual: number;
}

export interface SmsContexto {
  statusChip: StatusChip;
  justificativa: string;
  enviosHojeNoChip: number;
  ultimoEnvioNoChip?: Date | null;
  enviosNoMes: number;
  agora: Date;
}

export type CodigoViolacao =
  | 'CHIP_INATIVO'
  | 'JUSTIFICATIVA_OBRIGATORIA'
  | 'LIMITE_DIARIO'
  | 'INTERVALO_MINIMO'
  | 'COTA_MENSAL'
  | 'COMANDO_INVALIDO';

export interface Violacao {
  codigo: CodigoViolacao;
  mensagem: string;
}

export interface AvaliacaoSms {
  permitido: boolean;
  violacoes: Violacao[];
  /** true quando o uso do mês passou do percentual de alerta */
  alertaCota: boolean;
  usoCotaPercentual: number;
  proximoEnvioLiberadoEm?: Date;
}

export const JUSTIFICATIVA_MINIMA = 10;

export class SmsPolicy {
  constructor(private readonly cfg: SmsPolicyConfig) {}

  avaliar(ctx: SmsContexto): AvaliacaoSms {
    const v: Violacao[] = [];
    if (ctx.statusChip !== 'Active') {
      v.push({ codigo: 'CHIP_INATIVO', mensagem: 'Chip não está ativo na Eseye — envio bloqueado.' });
    }
    if ((ctx.justificativa ?? '').trim().length < JUSTIFICATIVA_MINIMA) {
      v.push({
        codigo: 'JUSTIFICATIVA_OBRIGATORIA',
        mensagem: `Informe a justificativa (mínimo de ${JUSTIFICATIVA_MINIMA} caracteres).`,
      });
    }
    if (ctx.enviosHojeNoChip >= this.cfg.limiteDiarioPorChip) {
      v.push({
        codigo: 'LIMITE_DIARIO',
        mensagem: `Limite de ${this.cfg.limiteDiarioPorChip} SMS por chip ao dia atingido.`,
      });
    }
    let proximoEnvioLiberadoEm: Date | undefined;
    if (ctx.ultimoEnvioNoChip) {
      const liberadoEm = new Date(ctx.ultimoEnvioNoChip.getTime() + this.cfg.intervaloMinimoMinutos * 60_000);
      if (liberadoEm > ctx.agora) {
        proximoEnvioLiberadoEm = liberadoEm;
        v.push({
          codigo: 'INTERVALO_MINIMO',
          mensagem: `Aguarde o intervalo mínimo de ${this.cfg.intervaloMinimoMinutos} min entre envios para o mesmo chip.`,
        });
      }
    }
    if (ctx.enviosNoMes >= this.cfg.cotaMensal) {
      v.push({ codigo: 'COTA_MENSAL', mensagem: `Cota mensal de ${this.cfg.cotaMensal} SMS esgotada.` });
    }
    const uso = this.cfg.cotaMensal > 0 ? Math.round((ctx.enviosNoMes / this.cfg.cotaMensal) * 100) : 100;
    return {
      permitido: v.length === 0,
      violacoes: v,
      alertaCota: uso >= this.cfg.alertaCotaPercentual,
      usoCotaPercentual: uso,
      proximoEnvioLiberadoEm,
    };
  }

  get config(): Readonly<SmsPolicyConfig> {
    return this.cfg;
  }
}
