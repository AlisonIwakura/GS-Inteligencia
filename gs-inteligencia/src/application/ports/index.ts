import type { Chamado } from '../../domain/chamados/Chamado';
import type { ChipStatus, TipoBusca } from '../../domain/chips/ChipStatus';
import type { CommandEntry } from '../../domain/commands/Command';
import type { CategoriaDocumento, Documento } from '../../domain/documents/Documento';

export interface Clock {
  now(): Date;
}

export interface ChamadoRepository {
  /** Grava o chamado. Lança ProtocoloEmUsoError se o protocolo já existir. */
  save(chamado: Chamado): Chamado;
  /** Protocolo do chamado registrado por último (referência para o analista). */
  ultimoProtocolo(): string | null;
  findByProtocolo(protocolo: string): Chamado | null;
  list(filtro?: { busca?: string; limite?: number }): Chamado[];
}

export interface PdfRenderer {
  renderChamado(chamado: Chamado): Promise<Buffer>;
}

export interface FileStorage {
  /** Salva e devolve o caminho relativo dentro do storage. */
  save(pasta: string, nomeArquivo: string, conteudo: Buffer): Promise<string>;
  read(caminhoRelativo: string): Promise<Buffer>;
  absolutePath(caminhoRelativo: string): string;
}

export interface ChipStatusGateway {
  readonly nome: string;
  /** Lança EseyeDesconectadaError quando não há sessão no portal. */
  consultar(tipo: TipoBusca, valor: string): Promise<ChipStatus | null>;
}

export interface EseyeCredenciais {
  usuario: string;
  senha: string;
  /** Código de 6 dígitos do autenticador */
  mfa: string;
}

/** Sessão no portal Eseye (login + senha + MFA). */
export interface PortalSessaoGateway {
  conectado(): boolean;
  usuarioConectado(): string | null;
  /** Lança FalhaLoginEseyeError se o portal recusar. */
  conectar(cred: EseyeCredenciais): Promise<void>;
  desconectar(): Promise<void>;
}

export interface SmsGateway {
  readonly nome: string;
  enviar(destino: { imei?: string; iccid?: string }, comando: string): Promise<{ referencia: string }>;
}

export interface SmsLog {
  id?: number;
  chipChave: string;
  imei?: string;
  iccid?: string;
  comando: string;
  acao: string;
  justificativa: string;
  usuario: string;
  gateway: string;
  referencia: string;
  simulado: boolean;
  enviadoEm: string;
}

export interface SmsLogRepository {
  countForChipSince(chipChave: string, desde: Date): number;
  lastForChip(chipChave: string): SmsLog | null;
  countSince(desde: Date): number;
  save(log: SmsLog): SmsLog;
  listForChip(chipChave: string, limite?: number): SmsLog[];
}

export interface CommandCatalog {
  all(): CommandEntry[];
}

export interface DocumentoRepository {
  save(doc: Documento): Documento;
  findById(id: number): Documento | null;
  findBySha256(sha256: string): Documento | null;
  list(filtro?: { categoria?: CategoriaDocumento; busca?: string }): Documento[];
  nextVersion(titulo: string): number;
}
