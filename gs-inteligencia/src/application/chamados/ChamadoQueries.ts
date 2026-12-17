import type { Chamado } from '../../domain/chamados/Chamado';
import type { ChamadoRepository, PdfRenderer } from '../ports';

export class ChamadoNaoEncontradoError extends Error {
  constructor(protocolo: string) {
    super(`Chamado ${protocolo} não encontrado.`);
    this.name = 'ChamadoNaoEncontradoError';
  }
}

export class ChamadoQueries {
  constructor(
    private readonly repo: ChamadoRepository,
    private readonly pdf: PdfRenderer,
  ) {}

  list(busca?: string, limite = 50): Chamado[] {
    return this.repo.list({ busca, limite });
  }

  ultimoProtocolo(): string | null {
    return this.repo.ultimoProtocolo();
  }

  get(protocolo: string): Chamado {
    const c = this.repo.findByProtocolo(protocolo);
    if (!c) throw new ChamadoNaoEncontradoError(protocolo);
    return c;
  }

  async pdfDe(protocolo: string): Promise<{ nomeArquivo: string; conteudo: Buffer }> {
    const c = this.get(protocolo);
    return { nomeArquivo: `Entrada-Iscas-${c.protocolo}.pdf`, conteudo: await this.pdf.renderChamado(c) };
  }
}
