import type { StatusChip } from '../sms/SmsPolicy';

export type TipoBusca = 'IMEI' | 'ICCID' | 'ID';
export const TIPOS_BUSCA: TipoBusca[] = ['IMEI', 'ICCID', 'ID'];

/** Dados do chip como aparecem na grade "SIM Search" da Eseye Infinity. Datas em ISO (UTC). */
export interface ChipStatus {
  /** IMEI buscado (a grade da Eseye não exibe IMEI) */
  imei?: string;
  iccid?: string;
  /** SIM Status */
  status: StatusChip;
  /** Suspended — chip suspenso não recebe SMS */
  suspenso?: boolean;
  /** Last IMSI */
  imsi?: string;
  /** MCC - MNC (operadora; ex.: "724 - 03") */
  mccMnc?: string;
  /** Presentation MSISDN */
  msisdn?: string;
  /** Package ID */
  packageId?: string;
  /** Last Connected — última vez que o chip registrou na rede */
  lastConnected?: string;
  /** Last Data Start — início da última sessão de dados */
  lastDataStart?: string;
  /** Last Data Stop — fim da última sessão de dados */
  lastDataStop?: string;
  fonte: 'eseye' | 'simulado';
  consultadoEm: string;
}

/** Chave estável do chip para controle de envios (ICCID quando houver, senão IMEI). */
export function chaveDoChip(s: Pick<ChipStatus, 'iccid' | 'imei'>): string {
  return (s.iccid || s.imei || '').trim();
}

/** Status considerado para envio de SMS: chip suspenso conta como inativo. */
export function statusParaSms(chip: ChipStatus | null): StatusChip {
  if (!chip) return 'Unknown';
  return chip.suspenso ? 'Unknown' : chip.status;
}
