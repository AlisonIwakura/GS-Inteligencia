import type { CommandEntry } from '../../domain/commands/Command';
import type { CommandCatalog } from '../../application/ports';

/**
 * Catálogo de comandos.
 * - Migração: "consulta_comandos_migracao_17.11.html"
 * - Operacionais: "Material de Instrução — Comandos e checklist operacional"
 * - ReqICCID (ST410): "Manual do usuário ST410G Rev 1.3", seção 9.6
 * Para incluir/alterar comandos, edite esta lista (e o teste de catálogo).
 */
const MIGRACAO: Omit<CommandEntry, 'id' | 'categoria'>[] = [
  { modeloRotulo: 'ST410G (2G)', modelos: ['ST410'], fabricante: 'Suntech', plataforma: 'Sitallcom', etapa: 'Migração', comando: 'ST410NTW;ID;02;1;eseye1;user;pass;driver.sitacom.com.br;6100;0.0.0.0;0000;;' },
  { modeloRotulo: 'ST4410G (4G)', modelos: ['ST4410'], fabricante: 'Suntech', plataforma: 'Sitallcom', etapa: 'Migração', comando: 'PRG;ID;10;00#01;01#eseye1;02#user;03#pass;04#;05#driver.sitacom.com.br;06#6104' },
  { modeloRotulo: 'GL33CG (4G)', modelos: ['GL33CG'], fabricante: 'Queclink', plataforma: 'Sitallcom', etapa: 'Firmware A05V28', comando: 'AT+GTSRI=gl33cg,4,,12,driver.sitacom.com.br,6300,0.0.0.0,0,,,,,,,,,,,,,,,FFFF$' },
  { modeloRotulo: 'GL33CG (4G)', modelos: ['GL33CG'], fabricante: 'Queclink', plataforma: 'Sitallcom', etapa: 'Firmware A05V15', comando: 'AT+GTSRI=gl33cg,4,,12,driver.sitacom.com.br,6300,0.0.0.0,0,,,,,,,,,,FFFF$' },
  { modeloRotulo: 'GL33 (2G)', modelos: ['GL33'], fabricante: 'Queclink', plataforma: 'Sitallcom', etapa: 'Etapa 1 de 2', comando: 'AT+GTSRI=gl33,4,,12,driver.sitacom.com.br,6300,0.0.0.0,0,0,,0,0,,0,,FFFF$', observacao: 'Enviar a etapa 2 após esta configuração.' },
  { modeloRotulo: 'GL33 (2G)', modelos: ['GL33'], fabricante: 'Queclink', plataforma: 'Sitallcom', etapa: 'Etapa 2 de 2', comando: 'AT+GTSRI=gl33,3,,12,driver.sitacom.com.br,6300,0.0.0.0,0,,0,1,,0,,FFFF$', observacao: 'Enviar depois da etapa 1.' },
  { modeloRotulo: 'ST419 (2G)', modelos: ['ST419'], fabricante: 'Suntech', plataforma: 'Sitallcom', etapa: 'Migração NTW', comando: 'ST419NTW;ID;02;1;eseye1;user;pass;driver.sitacom.com.br;6100;;;;' },
  { modeloRotulo: 'GL33 (2G)', modelos: ['GL33'], fabricante: 'Queclink', plataforma: 'Datora', etapa: 'Migração', comando: 'AT+GTSRI=gl33,3,,12,goldensat.stc.srv.br,8284,0.0.0.0,0,,0,1,,0,,FFFF$' },
  { modeloRotulo: 'GL33CG (4G)', modelos: ['GL33CG'], fabricante: 'Queclink', plataforma: 'Datora', etapa: 'Migração', comando: 'AT+GTSRI=gl33cg,3,,12,goldensat.stc.srv.br,10180,0.0.0.0,0,0,0,0,,0,,30,0.0.0.0,0.0.0.0,,,,10,100,FFFF$' },
  { modeloRotulo: 'ST4410G (4G)', modelos: ['ST4410'], fabricante: 'Suntech', plataforma: 'Datora', etapa: 'Migração PRG', comando: 'PRG;ID;10;00#01;01#eseye1;02#user;03#pass;04#;05#goldensat.stc.srv.br;06#10180' },
  { modeloRotulo: 'ST410 (2G)', modelos: ['ST410'], fabricante: 'Suntech', plataforma: 'Datora', etapa: 'Migração NTW', comando: 'ST410NTW;ID;02;1;eseye1;user;pass;goldensat.stc.srv.br;8284;;;;' },
  { modeloRotulo: 'ST419 (2G)', modelos: ['ST419'], fabricante: 'Suntech', plataforma: 'Datora', etapa: 'Migração NTW', comando: 'ST419NTW;ID;02;1;eseye1;user;pass;goldensat.stc.srv.br;6100;;;;' },
];

type Op = [etapa: string, comando: string, observacao?: string];
function grupo(modeloRotulo: string, modelos: CommandEntry['modelos'], fabricante: CommandEntry['fabricante'], ops: Op[]) {
  return ops.map(([etapa, comando, observacao]) => ({ modeloRotulo, modelos, fabricante, etapa, comando, observacao }));
}

const queclink = (m: 'gl33' | 'gl33cg'): Op[] => [
  ['Limpeza de memória', `AT+GTRTO=${m},D,,,,,,FFFF$`],
  ['Reiniciar o dispositivo', `AT+GTRTO=${m},3,,,,,,FFFF$`],
  ['Ligar o modo emergência', `AT+GTRTO=${m},10,1,,,,,FFFF$`],
  ['Desligar o modo emergência', `AT+GTRTO=${m},10,0,,,,,FFFF$`],
  ['Solicitar posição', `AT+GTRTO=${m},1,,0,,,,FFFF$`],
  ['Desligar equipamento', `AT+GTRTO=${m},5,,,,,,FFFF$`],
];

const OPERACIONAIS: Omit<CommandEntry, 'id' | 'categoria'>[] = [
  ...grupo('ST4410 · ST4410G · ST8410', ['ST4410', 'ST8410'], 'Suntech', [
    ['Limpeza de memória', 'CMD;ID;05;02'],
    ['Reiniciar o dispositivo', 'CMD;ID;03;03'],
    ['Ligar o modo emergência', 'CMD;ID;07;73'],
    ['Desligar o modo emergência', 'CMD;ID;07;73', 'Igual ao de ligar no material de instrução — CONFIRMAR com o fabricante.'],
    ['Solicitar posição', 'CMD;ID;03;01'],
  ]),
  ...grupo('ST410 · ST410G · ST410M', ['ST410'], 'Suntech', [
    ['Limpeza de memória', 'ST410CMD;ID;02;EraseAll'],
    ['Ligar o modo emergência', 'ST410CMD;ID;02;StartEmg'],
    ['Desligar o modo emergência', 'ST410CMD;ID;02;StopEmg'],
    ['Solicitar posição', 'ST410CMD;ID;02;StatusReq'],
    ['Solicitar ICCID', 'ST410CMD;ID;02;ReqICCID', 'Do manual ST410G Rev 1.3 — validar formato antes de usar.'],
  ]),
  ...grupo('ST419', ['ST419'], 'Suntech', [
    ['Limpeza de memória', 'ST419CMD;ID;02;EraseAll'],
    ['Ligar o modo emergência', 'ST419CMD;ID;02;StartEmg'],
    ['Desligar o modo emergência', 'ST419CMD;ID;02;StopEmg'],
    ['Solicitar posição', 'ST419CMD;ID;02;StatusReq'],
  ]),
  ...grupo('GL33', ['GL33'], 'Queclink', queclink('gl33')),
  ...grupo('GL33CG', ['GL33CG'], 'Queclink', queclink('gl33cg')),
];

export const COMMANDS: CommandEntry[] = [
  ...MIGRACAO.map((c, i) => ({ ...c, id: `mig-${String(i + 1).padStart(2, '0')}`, categoria: 'migracao' as const })),
  ...OPERACIONAIS.map((c, i) => ({ ...c, id: `op-${String(i + 1).padStart(2, '0')}`, categoria: 'operacional' as const })),
];

export class StaticCommandCatalog implements CommandCatalog {
  constructor(private readonly comandos: CommandEntry[] = COMMANDS) {}
  all(): CommandEntry[] {
    return this.comandos;
  }
}
