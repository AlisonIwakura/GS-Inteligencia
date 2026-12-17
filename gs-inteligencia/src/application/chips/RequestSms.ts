import { chaveDoChip, statusParaSms, type ChipStatus } from '../../domain/chips/ChipStatus';
import { detectDevice } from '../../domain/device/detectDevice';
import { applyDeviceId, type CommandEntry } from '../../domain/commands/Command';
import { SmsPolicy, type AvaliacaoSms } from '../../domain/sms/SmsPolicy';
import { consultarPortal } from './EseyeSessao';
import type { ChipStatusGateway, Clock, CommandCatalog, SmsGateway, SmsLog, SmsLogRepository } from '../ports';

export interface SmsPedido {
  tipo: 'IMEI' | 'ICCID' | 'ID';
  valor: string;
  /** id do comando no catálogo */
  comandoId: string;
  justificativa: string;
  usuario: string;
}

export interface SmsPrevia {
  chip: ChipStatus | null;
  comando: CommandEntry | null;
  textoComando: string;
  avaliacao: AvaliacaoSms;
  custoUnitario: number;
  enviosHojeNoChip: number;
  enviosNoMes: number;
}

export interface SmsConfig {
  envioHabilitado: boolean;
  custoUnitario: number;
}

export class SmsBloqueadoError extends Error {
  constructor(readonly previa: SmsPrevia) {
    super(previa.avaliacao.violacoes.map((v) => v.mensagem).join(' ') || 'Envio não permitido.');
    this.name = 'SmsBloqueadoError';
  }
}

function inicioDoDia(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
function inicioDoMes(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export class RequestSms {
  constructor(
    private readonly chips: ChipStatusGateway,
    private readonly sms: SmsGateway,
    private readonly logs: SmsLogRepository,
    private readonly catalogo: CommandCatalog,
    private readonly policy: SmsPolicy,
    private readonly clock: Clock,
    private readonly cfg: SmsConfig,
  ) {}

  /** Comandos operacionais disponíveis para o modelo detectado. */
  comandosPara(valor: string): CommandEntry[] {
    const d = detectDevice(valor);
    return this.catalogo
      .all()
      .filter((c) => c.categoria === 'operacional' && (!d.modelo || c.modelos.includes(d.modelo)));
  }

  async previa(p: SmsPedido): Promise<SmsPrevia> {
    const agora = this.clock.now();
    const chip = await consultarPortal(this.chips, p.tipo, p.valor);
    const comando = this.catalogo.all().find((c) => c.id === p.comandoId && c.categoria === 'operacional') ?? null;
    const chave = chip ? chaveDoChip(chip) : '';
    const enviosHojeNoChip = chave ? this.logs.countForChipSince(chave, inicioDoDia(agora)) : 0;
    const enviosNoMes = this.logs.countSince(inicioDoMes(agora));
    const ultimo = chave ? this.logs.lastForChip(chave) : null;
    const avaliacao = this.policy.avaliar({
      statusChip: statusParaSms(chip),
      justificativa: p.justificativa,
      enviosHojeNoChip,
      ultimoEnvioNoChip: ultimo ? new Date(ultimo.enviadoEm) : null,
      enviosNoMes,
      agora,
    });
    if (!comando) {
      avaliacao.permitido = false;
      avaliacao.violacoes.push({ codigo: 'COMANDO_INVALIDO', mensagem: 'Selecione um comando válido para este modelo.' });
    }
    const idDispositivo = p.tipo === 'ICCID' ? undefined : p.valor;
    return {
      chip,
      comando,
      textoComando: comando ? applyDeviceId(comando.comando, idDispositivo) : '',
      avaliacao,
      custoUnitario: this.cfg.custoUnitario,
      enviosHojeNoChip,
      enviosNoMes,
    };
  }

  /** Reavalia as regras no momento do envio (nunca confia na prévia da tela). */
  async confirmar(p: SmsPedido): Promise<SmsLog> {
    const previa = await this.previa(p);
    if (!previa.avaliacao.permitido || !previa.chip || !previa.comando) throw new SmsBloqueadoError(previa);

    const simulado = !this.cfg.envioHabilitado;
    const referencia = simulado
      ? `SIMULADO-${Date.now()}`
      : (await this.sms.enviar({ imei: previa.chip.imei, iccid: previa.chip.iccid }, previa.textoComando)).referencia;

    return this.logs.save({
      chipChave: chaveDoChip(previa.chip),
      imei: previa.chip.imei,
      iccid: previa.chip.iccid,
      comando: previa.textoComando,
      acao: previa.comando.etapa,
      justificativa: p.justificativa.trim(),
      usuario: p.usuario,
      gateway: simulado ? 'simulado' : this.sms.nome,
      referencia,
      simulado,
      enviadoEm: this.clock.now().toISOString(),
    });
  }

  historico(chip: ChipStatus, limite = 10): SmsLog[] {
    return this.logs.listForChip(chaveDoChip(chip), limite);
  }

  regras() {
    return { ...this.policy.config, ...this.cfg };
  }

  usoDoMes(): { enviados: number; cota: number; percentual: number } {
    const enviados = this.logs.countSince(inicioDoMes(this.clock.now()));
    const cota = this.policy.config.cotaMensal;
    return { enviados, cota, percentual: cota > 0 ? Math.min(100, Math.round((enviados / cota) * 100)) : 100 };
  }
}
