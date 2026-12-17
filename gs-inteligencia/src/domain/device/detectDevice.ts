/**
 * Identificação de fabricante/modelo/plataforma a partir do ID ou IMEI.
 * Regras extraídas do "Material de Instrução — Comandos e checklist operacional" (item 01).
 */
export type Fabricante = 'Suntech' | 'Queclink';
export type Plataforma = 'Sitallcom' | 'Datora';
export type ModeloChave = 'ST410' | 'ST419' | 'ST4410' | 'ST8410' | 'GL33' | 'GL33CG';

export interface DeviceInfo {
  id: string;
  identificado: boolean;
  fabricante?: Fabricante;
  modelo?: ModeloChave;
  /** Rótulo amigável, ex.: "GL33 (2G)" */
  modeloRotulo?: string;
  plataforma?: Plataforma;
  /** ST4410/ST8410 não são encontrados na Eseye pelo ID — é preciso o IMEI (via SCUTI). */
  exigeImeiNaEseye: boolean;
}

interface Regra {
  teste: RegExp;
  fabricante: Fabricante;
  modelo: ModeloChave;
  modeloRotulo: string;
  plataforma?: Plataforma;
}

// A ordem importa: regras mais específicas primeiro.
const REGRAS: Regra[] = [
  { teste: /^865\d{12}$/, fabricante: 'Queclink', modelo: 'GL33', modeloRotulo: 'GL33 (2G)', plataforma: 'Sitallcom' },
  { teste: /^863\d{12}$/, fabricante: 'Queclink', modelo: 'GL33CG', modeloRotulo: 'GL33CG (4G)', plataforma: 'Sitallcom' },
  { teste: /^60\d{6}$/, fabricante: 'Queclink', modelo: 'GL33', modeloRotulo: 'GL33 (2G)', plataforma: 'Datora' },
  { teste: /^50\d{6}$/, fabricante: 'Queclink', modelo: 'GL33CG', modeloRotulo: 'GL33CG (4G)', plataforma: 'Datora' },
  { teste: /^(1099|1098|1097|1096|0076)\d*$/, fabricante: 'Suntech', modelo: 'ST410', modeloRotulo: 'ST410' },
  { teste: /^(511|807)\d*$/, fabricante: 'Suntech', modelo: 'ST419', modeloRotulo: 'ST419' },
  { teste: /^20100\d*$/, fabricante: 'Suntech', modelo: 'ST4410', modeloRotulo: 'ST4410' },
  { teste: /^244000\d*$/, fabricante: 'Suntech', modelo: 'ST8410', modeloRotulo: 'ST8410' },
];

export function normalizarId(raw: string): string {
  return String(raw ?? '').replace(/\s+/g, '').trim();
}

export function detectDevice(raw: string): DeviceInfo {
  const id = normalizarId(raw);
  const regra = REGRAS.find((r) => r.teste.test(id));
  if (!regra) return { id, identificado: false, exigeImeiNaEseye: false };
  return {
    id,
    identificado: true,
    fabricante: regra.fabricante,
    modelo: regra.modelo,
    modeloRotulo: regra.modeloRotulo,
    plataforma: regra.plataforma,
    exigeImeiNaEseye: regra.modelo === 'ST4410' || regra.modelo === 'ST8410',
  };
}

/** Quebra um texto (um ID por linha, vírgula ou ponto e vírgula) em IDs únicos, mantendo a ordem. */
export function parseIdList(texto: string): string[] {
  const vistos = new Set<string>();
  const ids: string[] = [];
  for (const parte of String(texto ?? '').split(/[\n,;]+/)) {
    const id = normalizarId(parte);
    if (id && !vistos.has(id)) {
      vistos.add(id);
      ids.push(id);
    }
  }
  return ids;
}
