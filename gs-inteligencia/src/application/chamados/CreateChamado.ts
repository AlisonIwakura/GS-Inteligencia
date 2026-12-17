import { toIsoDate, type IsoDate } from '../../domain/chamados/businessDays';
import { criarChamado, ProtocoloEmUsoError, type Chamado } from '../../domain/chamados/Chamado';
import type { ChamadoRepository, Clock } from '../ports';

export interface CreateChamadoInput {
  /** Protocolo informado manualmente pelo analista (CA-04). */
  protocolo: string;
  empresa: string;
  dataEntrada?: IsoDate;
  idsTexto: string;
  observacoes?: string;
  usuario: string;
}

export interface ChamadoConfig {
  prazoDiasUteis: number;
  feriadosExtras: IsoDate[];
}

export class CreateChamado {
  constructor(
    private readonly repo: ChamadoRepository,
    private readonly clock: Clock,
    private readonly cfg: ChamadoConfig,
  ) {}

  execute(input: CreateChamadoInput): Chamado {
    const agora = this.clock.now();
    const chamado = criarChamado({
      protocolo: input.protocolo,
      empresa: input.empresa,
      dataEntrada: input.dataEntrada || toIsoDate(agora),
      idsTexto: input.idsTexto,
      observacoes: input.observacoes,
      prazoDiasUteis: this.cfg.prazoDiasUteis,
      feriadosExtras: this.cfg.feriadosExtras,
      criadoPor: input.usuario,
      criadoEm: agora.toISOString(),
    });
    const existente = this.repo.findByProtocolo(chamado.protocolo);
    if (existente) throw new ProtocoloEmUsoError(chamado.protocolo, existente);
    return this.repo.save(chamado);
  }
}
