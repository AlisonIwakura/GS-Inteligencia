import type { DocumentoRepository } from '../../application/ports';
import type { CategoriaDocumento, Documento } from '../../domain/documents/Documento';
import type { Db } from '../db/database';

interface Row {
  id: number;
  titulo: string;
  categoria: CategoriaDocumento;
  descricao: string;
  arquivo_nome: string;
  arquivo_caminho: string;
  mime_type: string;
  tamanho_bytes: number;
  sha256: string;
  versao: number;
  enviado_por: string;
  criado_em: string;
}

const toDoc = (r: Row): Documento => ({
  id: r.id,
  titulo: r.titulo,
  categoria: r.categoria,
  descricao: r.descricao,
  arquivoNome: r.arquivo_nome,
  arquivoCaminho: r.arquivo_caminho,
  mimeType: r.mime_type,
  tamanhoBytes: r.tamanho_bytes,
  sha256: r.sha256,
  versao: r.versao,
  enviadoPor: r.enviado_por,
  criadoEm: r.criado_em,
});

export class SqliteDocumentoRepository implements DocumentoRepository {
  constructor(private readonly db: Db) {}

  save(d: Documento): Documento {
    const info = this.db
      .prepare(
        `INSERT INTO documentos (titulo, categoria, descricao, arquivo_nome, arquivo_caminho, mime_type, tamanho_bytes, sha256, versao, enviado_por, criado_em)
         VALUES (@titulo, @categoria, @descricao, @arquivoNome, @arquivoCaminho, @mimeType, @tamanhoBytes, @sha256, @versao, @enviadoPor, @criadoEm)`,
      )
      .run({ ...d });
    return { ...d, id: Number(info.lastInsertRowid) };
  }

  findById(id: number): Documento | null {
    const r = this.db.prepare('SELECT * FROM documentos WHERE id = ?').get(id) as Row | undefined;
    return r ? toDoc(r) : null;
  }

  findBySha256(sha256: string): Documento | null {
    const r = this.db.prepare('SELECT * FROM documentos WHERE sha256 = ?').get(sha256) as Row | undefined;
    return r ? toDoc(r) : null;
  }

  list(f: { categoria?: CategoriaDocumento; busca?: string } = {}): Documento[] {
    const where: string[] = [];
    const params: Record<string, string> = {};
    if (f.categoria) {
      where.push('categoria = @categoria');
      params.categoria = f.categoria;
    }
    if (f.busca?.trim()) {
      where.push('(titulo LIKE @q OR descricao LIKE @q OR arquivo_nome LIKE @q)');
      params.q = `%${f.busca.trim()}%`;
    }
    const sql = `SELECT * FROM documentos ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY categoria, titulo, versao DESC`;
    return (this.db.prepare(sql).all(params) as Row[]).map(toDoc);
  }

  nextVersion(titulo: string): number {
    const r = this.db.prepare('SELECT MAX(versao) AS v FROM documentos WHERE lower(titulo) = lower(?)').get(titulo) as {
      v: number | null;
    };
    return (r.v ?? 0) + 1;
  }
}
