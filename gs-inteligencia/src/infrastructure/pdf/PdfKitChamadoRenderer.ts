import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import type { PdfRenderer } from '../../application/ports';
import { formatBr } from '../../domain/chamados/businessDays';
import type { Chamado } from '../../domain/chamados/Chamado';

const PRETO = '#0B0B0C';
const AMARELO = '#F5C400';
const CINZA = '#555555';
const LINHA = '#BBBBBB';

export interface PdfEmpresa {
  nome: string;
  endereco: string[];
  /** PNG/JPG do logo. Desenhado sobre bloco preto porque o texto do logo GoldenSat é branco. */
  logoPath?: string;
}

export const EMPRESA_PADRAO: PdfEmpresa = {
  nome: 'GRUPO GOLDENSAT',
  endereco: ['Av. Caminho do Mar, 3500 – Rudge Ramos', 'São Bernardo do Campo – SP, 09612-000'],
};

/** Gera o PDF "Entrada de iscas para manutenção" no layout do modelo Word atual. */
export class PdfKitChamadoRenderer implements PdfRenderer {
  constructor(private readonly empresa: PdfEmpresa = EMPRESA_PADRAO) {}

  renderChamado(c: Chamado): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 50, bottom: 50, left: 50, right: 50 },
        info: { Title: `Entrada de iscas — ${c.protocolo}`, Author: this.empresa.nome },
      });
      const partes: Buffer[] = [];
      doc.on('data', (b: Buffer) => partes.push(b));
      doc.on('end', () => resolve(Buffer.concat(partes)));
      doc.on('error', reject);

      const L = doc.page.margins.left;
      const W = doc.page.width - L - doc.page.margins.right;

      // Cabeçalho: logo em bloco preto + nome e endereço
      let topo = 50;
      let xTexto = L;
      let alturaCabecalho = 44;
      const TILE = 60;
      if (this.empresa.logoPath && fs.existsSync(this.empresa.logoPath)) {
        try {
          const logo = fs.readFileSync(this.empresa.logoPath);
          doc.roundedRect(L, topo, TILE, TILE, 6).fill(PRETO);
          doc.image(logo, L + 4, topo + 4, { fit: [TILE - 8, TILE - 8], align: 'center', valign: 'center' });
          xTexto = L + TILE + 14;
          alturaCabecalho = TILE;
        } catch {
          /* logo ilegível: segue sem imagem */
        }
      }
      const yTexto = topo + (alturaCabecalho > 44 ? 10 : 0);
      doc.fillColor(PRETO).font('Helvetica-Bold').fontSize(14).text(this.empresa.nome, xTexto, yTexto);
      doc.font('Helvetica').fontSize(9).fillColor(CINZA);
      this.empresa.endereco.forEach((l) => doc.text(l, xTexto));
      doc.fillColor(PRETO).fontSize(10).text(`Data: ${formatBr(c.dataEntrada)}`, L, yTexto, { width: W, align: 'right' });
      topo = Math.max(doc.y, topo + alturaCabecalho) + 10;
      doc.rect(L, topo, W, 3).fill(AMARELO);
      topo += 18;

      // Título
      doc.rect(L, topo, W, 28).fill(PRETO);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(12).text('ISCAS PARA ANÁLISE EM BANCADA', L, topo + 9, {
        width: W,
        align: 'center',
      });
      topo += 44;

      // Quadro de dados
      const linhas: [string, string][] = [
        ['NOME DA EMPRESA:', c.empresa],
        ['QUANTIDADE DE ISCA:', String(c.iscas.length)],
        ['PROTOCOLO DE ATENDIMENTO:', c.protocolo],
      ];
      const colRotulo = W * 0.42;
      for (const [rotulo, valor] of linhas) {
        doc.rect(L, topo, colRotulo, 24).fillAndStroke('#F2F2F2', PRETO);
        doc.rect(L + colRotulo, topo, W - colRotulo, 24).stroke(PRETO);
        doc.fillColor(PRETO).font('Helvetica-Bold').fontSize(10).text(rotulo, L + 8, topo + 7, { width: colRotulo - 16 });
        doc.font('Helvetica').text(valor, L + colRotulo + 8, topo + 7, { width: W - colRotulo - 16, ellipsis: true, height: 12 });
        topo += 24;
      }
      topo += 22;

      // Relação de iscas
      doc.font('Helvetica-Bold').fontSize(10).fillColor(PRETO).text('RELAÇÃO DE ISCAS', L, topo);
      topo += 16;
      const cols = [
        { t: '#', w: 30 },
        { t: 'ID / IMEI', w: W * 0.36 },
        { t: 'MODELO', w: W * 0.26 },
        { t: 'PLATAFORMA', w: W - 30 - W * 0.36 - W * 0.26 },
      ];
      const cabecalho = () => {
        let x = L;
        doc.rect(L, topo, W, 20).fill(PRETO);
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(9);
        cols.forEach((col) => {
          doc.text(col.t, x + 6, topo + 6, { width: col.w - 12 });
          x += col.w;
        });
        topo += 20;
      };
      cabecalho();
      const limite = doc.page.height - doc.page.margins.bottom - 70;
      c.iscas.forEach((isca, i) => {
        if (topo > limite) {
          doc.addPage();
          topo = doc.page.margins.top;
          cabecalho();
        }
        const valores = [
          String(i + 1),
          isca.id,
          isca.modelo ?? 'Não identificado',
          isca.plataforma ?? (isca.fabricante ? isca.fabricante : '—'),
        ];
        let x = L;
        doc.fillColor(isca.identificado ? PRETO : '#B42318').fontSize(9);
        cols.forEach((col, k) => {
          doc.font(k === 1 ? 'Helvetica-Bold' : 'Helvetica').text(valores[k], x + 6, topo + 5, { width: col.w - 12, lineBreak: false });
          x += col.w;
        });
        topo += 18;
        doc.moveTo(L, topo).lineTo(L + W, topo).lineWidth(0.5).strokeColor(LINHA).stroke();
      });

      if (c.observacoes) {
        topo += 16;
        if (topo > limite) {
          doc.addPage();
          topo = doc.page.margins.top;
        }
        doc.fillColor(PRETO).font('Helvetica-Bold').fontSize(10).text('OBSERVAÇÕES', L, topo);
        doc.font('Helvetica').fontSize(9).text(c.observacoes, L, doc.y + 4, { width: W });
        topo = doc.y;
      }

      // Prazo
      topo += 26;
      if (topo > doc.page.height - doc.page.margins.bottom - 50) {
        doc.addPage();
        topo = doc.page.margins.top;
      }
      doc.fillColor(PRETO).font('Helvetica-Bold').fontSize(12).text(
        `PRAZO PARA ANÁLISE – ${c.prazoDiasUteis} DIAS ÚTEIS`,
        L,
        topo,
        { width: W, align: 'center' },
      );
      doc.font('Helvetica').fontSize(9).fillColor(CINZA).text(`Previsão de retorno: ${formatBr(c.prazoAnalise)}`, L, doc.y + 4, {
        width: W,
        align: 'center',
      });

      doc.end();
    });
  }
}
