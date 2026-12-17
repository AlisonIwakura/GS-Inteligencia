import fs from 'node:fs/promises';
import path from 'node:path';
import type { FileStorage } from '../../application/ports';

export class LocalFileStorage implements FileStorage {
  private readonly raiz: string;

  constructor(raiz: string) {
    this.raiz = path.resolve(raiz);
  }

  async save(pasta: string, nomeArquivo: string, conteudo: Buffer): Promise<string> {
    const relativo = path.posix.join(pasta, path.basename(nomeArquivo));
    const destino = this.absolutePath(relativo);
    await fs.mkdir(path.dirname(destino), { recursive: true });
    await fs.writeFile(destino, conteudo);
    return relativo;
  }

  read(caminhoRelativo: string): Promise<Buffer> {
    return fs.readFile(this.absolutePath(caminhoRelativo));
  }

  absolutePath(caminhoRelativo: string): string {
    const destino = path.resolve(this.raiz, caminhoRelativo);
    if (destino !== this.raiz && !destino.startsWith(this.raiz + path.sep)) {
      throw new Error('Caminho fora do storage');
    }
    return destino;
  }
}
