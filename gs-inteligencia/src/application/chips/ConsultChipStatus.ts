import { detectDevice, normalizarId, type DeviceInfo } from '../../domain/device/detectDevice';
import type { ChipStatus, TipoBusca } from '../../domain/chips/ChipStatus';
import type { ChipStatusGateway } from '../ports';
import { consultarPortal } from './EseyeSessao';

export interface ConsultaChipResultado {
  tipo: TipoBusca;
  valor: string;
  dispositivo: DeviceInfo | null;
  chip: ChipStatus | null;
  avisos: string[];
}

export class ConsultaInvalidaError extends Error {}

export class ConsultChipStatus {
  constructor(private readonly gateway: ChipStatusGateway) {}

  async execute(tipo: TipoBusca, valorBruto: string): Promise<ConsultaChipResultado> {
    const valor = normalizarId(valorBruto);
    // Limites dos campos do portal: #iccId (20) e #lastImei (16) — CA-10/CA-19.
    const max = tipo === 'ICCID' ? 20 : 16;
    if (!/^[0-9]+$/.test(valor) || valor.length < 6 || valor.length > max)
      throw new ConsultaInvalidaError(`Informe apenas números (6 a ${max} dígitos para ${tipo}).`);

    const avisos: string[] = [];
    const dispositivo = tipo === 'ICCID' ? null : detectDevice(valor);
    if (dispositivo && !dispositivo.identificado) avisos.push('Modelo não identificado pelo prefixo — confira o ID.');
    if (tipo === 'ID' && dispositivo?.exigeImeiNaEseye) {
      avisos.push('ST4410/ST8410: a Eseye não busca pelo ID. Informe o IMEI (identificado via SCUTI).');
      return { tipo, valor, dispositivo, chip: null, avisos };
    }
    if (dispositivo?.fabricante === 'Queclink') {
      avisos.push('Queclink não exibe ICCID na plataforma — o ICCID abaixo vem da Eseye.');
    }
    const chip = await consultarPortal(this.gateway, tipo, valor);
    if (!chip) avisos.push('Nenhum chip encontrado na Eseye para esta busca (SIM State: All).');
    return { tipo, valor, dispositivo, chip, avisos };
  }
}
