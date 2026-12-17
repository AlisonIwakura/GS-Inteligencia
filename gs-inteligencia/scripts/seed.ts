/**
 * Carga inicial da biblioteca de documentos com os arquivos de seed/documentos.
 * Idempotente: arquivos já cadastrados (mesmo SHA-256) são ignorados.
 *   npm run db:seed
 */
import fs from 'node:fs';
import path from 'node:path';
import { DocumentoInvalidoError } from '../src/application/documents/DocumentService';
import { loadEnv } from '../src/config/env';
import { buildContainer, ROOT_DIR } from '../src/container';

const SEED = [
  {
    arquivo: 'Manual de Treinamento - Equipamento e Plataforma.pdf',
    titulo: 'Manual de Treinamento — Equipamento e Plataforma',
    categoria: 'Treinamento',
    descricao: 'Parte 1: pilares da operação, inserção e camuflagem de iscas, durabilidade da bateria. Parte 2: dashboard, grid com mapa e menu da plataforma.',
  },
  {
    arquivo: 'Material de Instrucao - Comandos e checklist.pdf',
    titulo: 'Material de Instrução — Comandos e checklist operacional',
    categoria: 'Instrução operacional',
    descricao: 'Comandos Suntech e Queclink, identificação de modelo pelo ID, ICCID, status do chip na Eseye e passo a passo de isca sem atualização.',
  },
  {
    arquivo: 'Manual do usuario ST410G Rev1.3.pdf',
    titulo: 'Manual do usuário ST410G — Rev 1.3',
    categoria: 'Dispositivos',
    descricao: 'Suntech. Especificações, modos de operação, LEDs, configuração pelo Synctrack, canais de RF e string de comandos.',
  },
  {
    arquivo: 'Modelo - Entrada Iscas Manutencao.docx',
    titulo: 'Modelo — Entrada de iscas para manutenção',
    categoria: 'Modelos',
    descricao: 'Modelo Word que deu origem ao PDF gerado em “Gerar chamado”.',
  },
];

const MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

async function main() {
  const c = buildContainer(loadEnv());
  for (const s of SEED) {
    const caminho = path.join(ROOT_DIR, 'seed', 'documentos', s.arquivo);
    if (!fs.existsSync(caminho)) {
      console.warn(`- ausente: ${s.arquivo}`);
      continue;
    }
    try {
      await c.documentos.upload({
        titulo: s.titulo,
        categoria: s.categoria,
        descricao: s.descricao,
        nomeOriginal: s.arquivo,
        mimeType: MIME[path.extname(s.arquivo).toLowerCase()],
        conteudo: fs.readFileSync(caminho),
        usuario: 'seed',
      });
      console.log(`+ ${s.titulo}`);
    } catch (e) {
      if (e instanceof DocumentoInvalidoError) console.log(`= ${s.titulo} (${e.message})`);
      else throw e;
    }
  }
  c.db.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
