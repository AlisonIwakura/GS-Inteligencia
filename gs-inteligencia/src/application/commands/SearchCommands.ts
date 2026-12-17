import { detectDevice, type DeviceInfo } from '../../domain/device/detectDevice';
import {
  applyDeviceId,
  filterCommands,
  type CategoriaComando,
  type CommandEntry,
} from '../../domain/commands/Command';
import type { CommandCatalog } from '../ports';

export interface CommandView extends CommandEntry {
  texto: string;
  idAplicado: boolean;
}

export interface CommandGroup {
  nome: string;
  itens: CommandView[];
}

export interface SearchCommandsResult {
  grupos: CommandGroup[];
  total: number;
  encontrados: number;
  dispositivo: DeviceInfo | null;
}

export class SearchCommands {
  constructor(private readonly catalogo: CommandCatalog) {}

  execute(p: { categoria: CategoriaComando; filtro?: string; busca?: string; deviceId?: string; somenteModelo?: boolean }): SearchCommandsResult {
    const todos = this.catalogo.all();
    const dispositivo = p.deviceId ? detectDevice(p.deviceId) : null;
    const lista = filterCommands(todos, {
      categoria: p.categoria,
      filtro: p.filtro || undefined,
      busca: p.busca,
      modelo: p.somenteModelo && dispositivo?.modelo ? dispositivo.modelo : undefined,
    });
    const grupos: CommandGroup[] = [];
    for (const c of lista) {
      const nome = p.categoria === 'migracao' ? (c.plataforma ?? 'Outros') : c.modeloRotulo;
      let g = grupos.find((x) => x.nome === nome);
      if (!g) grupos.push((g = { nome, itens: [] }));
      // ID de um modelo reconhecido só é aplicado aos comandos desse modelo (evita copiar comando errado).
      const aplica = !dispositivo?.modelo || c.modelos.includes(dispositivo.modelo);
      g.itens.push({ ...c, texto: aplica ? applyDeviceId(c.comando, p.deviceId) : c.comando, idAplicado: aplica && !!p.deviceId });
    }
    return {
      grupos,
      total: todos.filter((c) => c.categoria === p.categoria).length,
      encontrados: lista.length,
      dispositivo,
    };
  }
}
