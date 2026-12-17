import { createHash } from 'node:crypto';
import path from 'node:path';
import {
  isCategoria,
  MIME_PERMITIDOS,
  TAMANHO_MAXIMO_BYTES,
  type CategoriaDocumento,
  type Documento,
} from '../../domain/documents/Documento';
import type { Clock, DocumentoRepository, FileStorage } from '../ports';

export class DocumentoInvalidoError extends Error {}
export class DocumentoNaoEncontradoError extends Error {}

export interface UploadInput {
  titulo: string;
  categoria: string;
  descricao?: string;
  nomeOriginal: string;
  mimeType: string;
  conteudo: Buffer;
  usuario: string;
}

function slug(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9.]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export class DocumentService {
  constructor(
    private readonly repo: DocumentoRepository,
    private readonly storage: FileStorage,
    private readonly clock: Clock,
  ) {}

  list(filtro: { categoria?: string; busca?: string } = {}): Documento[] {
    const categoria = filtro.categoria && isCategoria(filtro.categoria) ? filtro.categoria : undefined;
    return this.repo.list({ categoria, busca: filtro.busca });
  }

  async upload(input: UploadInput): Promise<Documento> {
    const titulo = (input.titulo ?? '').trim();
    if (titulo.length < 3) throw new DocumentoInvalidoError('Informe um título com ao menos 3 caracteres.');
    if (!isCategoria(input.categoria)) throw new DocumentoInvalidoError('Categoria inválida.');
    if (!MIME_PERMITIDOS[input.mimeType]) throw new DocumentoInvalidoError('Formato não permitido (PDF, DOCX, XLSX ou PPTX).');
    if (!input.conteudo?.length) throw new DocumentoInvalidoError('Arquivo vazio.');
    if (input.conteudo.length > TAMANHO_MAXIMO_BYTES) throw new DocumentoInvalidoError('Arquivo acima de 30 MB.');

    const sha256 = createHash('sha256').update(input.conteudo).digest('hex');
    const existente = this.repo.findBySha256(sha256);
    if (existente) throw new DocumentoInvalidoError(`Este arquivo já está na biblioteca como "${existente.titulo}".`);

    const agora = this.clock.now();
    const ext = path.extname(input.nomeOriginal).toLowerCase() || '.pdf';
    const nomeArquivo = `${agora.getTime()}-${sha256.slice(0, 10)}-${slug(path.basename(input.nomeOriginal, ext))}${ext}`;
    const arquivoCaminho = await this.storage.save('documentos', nomeArquivo, input.conteudo);

    return this.repo.save({
      titulo,
      categoria: input.categoria as CategoriaDocumento,
      descricao: (input.descricao ?? '').trim(),
      arquivoNome: input.nomeOriginal,
      arquivoCaminho,
      mimeType: input.mimeType,
      tamanhoBytes: input.conteudo.length,
      sha256,
      versao: this.repo.nextVersion(titulo),
      enviadoPor: input.usuario,
      criadoEm: agora.toISOString(),
    });
  }

  async arquivo(id: number): Promise<{ doc: Documento; conteudo: Buffer }> {
    const doc = this.repo.findById(id);
    if (!doc) throw new DocumentoNaoEncontradoError('Documento não encontrado.');
    return { doc, conteudo: await this.storage.read(doc.arquivoCaminho) };
  }
}
