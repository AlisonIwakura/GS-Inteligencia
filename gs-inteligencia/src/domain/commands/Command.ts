import type { Fabricante, ModeloChave, Plataforma } from '../device/detectDevice';

export type CategoriaComando = 'migracao' | 'operacional';

export interface CommandEntry {
  id: string;
  categoria: CategoriaComando;
  /** Rótulo exibido, ex.: "GL33 (2G)" ou "ST410 · ST410G · ST410M" */
  modeloRotulo: string;
  /** Modelos (chave de detecção) a que o comando se aplica */
  modelos: ModeloChave[];
  fabricante: Fabricante;
  /** Apenas para migração: plataforma de destino */
  plataforma?: Plataforma;
  /** Ação ou etapa, ex.: "Solicitar posição", "Etapa 1 de 2" */
  etapa: string;
  comando: string;
  observacao?: string;
}

const MARCADOR_ID = /;ID;/g;
const ID_VALIDO = /^[A-Za-z0-9]{1,30}$/;

export function exigeId(comando: string): boolean {
  return /;ID;/.test(comando);
}

/**
 * Substitui o marcador ";ID;" pelo identificador do equipamento.
 * Sem ID válido, devolve o comando original (com o marcador visível).
 */
export function applyDeviceId(comando: string, deviceId?: string | null): string {
  const id = (deviceId ?? '').trim();
  if (!id || !ID_VALIDO.test(id)) return comando;
  return comando.replace(MARCADOR_ID, `;${id};`);
}

export interface CommandFilter {
  categoria: CategoriaComando;
  /** Plataforma (migração) ou fabricante (operacional) */
  filtro?: string;
  busca?: string;
  modelo?: ModeloChave;
}

export function filterCommands(catalogo: CommandEntry[], f: CommandFilter): CommandEntry[] {
  const q = (f.busca ?? '').trim().toLocaleLowerCase('pt-BR');
  return catalogo.filter((c) => {
    if (c.categoria !== f.categoria) return false;
    if (f.filtro && c.plataforma !== f.filtro && c.fabricante !== f.filtro) return false;
    if (f.modelo && !c.modelos.includes(f.modelo)) return false;
    if (!q) return true;
    const texto = [c.modeloRotulo, c.fabricante, c.plataforma ?? '', c.etapa, c.comando, c.observacao ?? '']
      .join(' ')
      .toLocaleLowerCase('pt-BR');
    return texto.includes(q);
  });
}
