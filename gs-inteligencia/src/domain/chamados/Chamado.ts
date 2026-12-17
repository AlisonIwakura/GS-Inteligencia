import { detectDevice, parseIdList, type DeviceInfo } from '../device/detectDevice';
import { addBusinessDays, formatBr, type IsoDate } from './businessDays';
import { Protocolo } from './Protocolo';

export type StatusChamado = 'em_analise' | 'concluido';

export interface IscaDoChamado {
  id: string;
  identificado: boolean;
  modelo?: string;
  fabricante?: string;
  plataforma?: string;
}

export interface Chamado {
  id?: number;
  protocolo: string;
  empresa: string;
  dataEntrada: IsoDate;
  prazoDiasUteis: number;
  prazoAnalise: IsoDate;
  iscas: IscaDoChamado[];
  observacoes: string;
  status: StatusChamado;
  criadoPor: string;
  criadoEm: string;
}

export class ChamadoInvalidoError extends Error {
  constructor(readonly erros: string[]) {
    super(erros.join(' '));
    this.name = 'ChamadoInvalidoError';
  }
}

/** CA-05: o número informado já pertence a outro chamado. */
export class ProtocoloEmUsoError extends ChamadoInvalidoError {
  constructor(protocolo: string, existente?: Pick<Chamado, 'empresa' | 'dataEntrada'>) {
    super([
      existente
        ? `O protocolo ${protocolo} já foi usado no chamado de ${existente.empresa} (entrada ${formatBr(existente.dataEntrada)}).`
        : `O protocolo ${protocolo} já foi usado em outro chamado.`,
    ]);
    this.name = 'ProtocoloEmUsoError';
  }
}

/** Valida e normaliza o protocolo digitado; devolve o texto canônico ou a mensagem de erro. */
export function validarProtocolo(valor: string | undefined): { protocolo?: string; erro?: string } {
  if (!(valor ?? '').trim()) return { erro: 'Informe o protocolo de atendimento.' };
  try {
    return { protocolo: Protocolo.informado(valor!).toString() };
  } catch (e) {
    return { erro: (e as Error).message };
  }
}

export function toIsca(d: DeviceInfo): IscaDoChamado {
  return {
    id: d.id,
    identificado: d.identificado,
    modelo: d.modeloRotulo,
    fabricante: d.fabricante,
    plataforma: d.plataforma,
  };
}

export interface NovoChamadoDados {
  protocolo: string;
  empresa: string;
  dataEntrada: IsoDate;
  idsTexto: string;
  observacoes?: string;
  prazoDiasUteis: number;
  feriadosExtras?: IsoDate[];
  criadoPor: string;
  criadoEm: string;
}

export function criarChamado(d: NovoChamadoDados): Chamado {
  const erros: string[] = [];
  const { protocolo, erro: erroProtocolo } = validarProtocolo(d.protocolo);
  if (erroProtocolo) erros.push(erroProtocolo);
  const empresa = (d.empresa ?? '').trim().replace(/\s+/g, ' ');
  if (empresa.length < 3) erros.push('Informe o nome da empresa.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.dataEntrada ?? '')) erros.push('Data de entrada inválida.');
  const ids = parseIdList(d.idsTexto);
  if (ids.length === 0) erros.push('Informe ao menos um ID de isca.');
  if (ids.length > 500) erros.push('Máximo de 500 iscas por chamado.');
  if (erros.length) throw new ChamadoInvalidoError(erros);

  return {
    protocolo: protocolo!,
    empresa: empresa.toUpperCase(),
    dataEntrada: d.dataEntrada,
    prazoDiasUteis: d.prazoDiasUteis,
    prazoAnalise: addBusinessDays(d.dataEntrada, d.prazoDiasUteis, d.feriadosExtras ?? []),
    iscas: ids.map((id) => toIsca(detectDevice(id))),
    observacoes: (d.observacoes ?? '').trim(),
    status: 'em_analise',
    criadoPor: d.criadoPor,
    criadoEm: d.criadoEm,
  };
}
