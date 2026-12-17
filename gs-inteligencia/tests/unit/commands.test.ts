import { applyDeviceId, exigeId, filterCommands } from '../../src/domain/commands/Command';
import { COMMANDS } from '../../src/infrastructure/catalog/commands';

describe('applyDeviceId', () => {
  it('substitui todos os marcadores ;ID;', () => {
    expect(applyDeviceId('ST410CMD;ID;02;EraseAll', '10990123')).toBe('ST410CMD;10990123;02;EraseAll');
  });
  it('mantém o comando quando não há ID ou o ID é inválido', () => {
    expect(applyDeviceId('CMD;ID;03;01', '')).toBe('CMD;ID;03;01');
    expect(applyDeviceId('CMD;ID;03;01', '12;34')).toBe('CMD;ID;03;01');
  });
  it('não altera comandos Queclink (sem marcador)', () => {
    expect(applyDeviceId('AT+GTRTO=gl33,1,,0,,,,FFFF$', '60826115')).toBe('AT+GTRTO=gl33,1,,0,,,,FFFF$');
    expect(exigeId('AT+GTRTO=gl33,1,,0,,,,FFFF$')).toBe(false);
  });
});

describe('catálogo de comandos', () => {
  it('tem 12 de migração e 26 operacionais com ids únicos', () => {
    expect(COMMANDS.filter((c) => c.categoria === 'migracao')).toHaveLength(12);
    expect(COMMANDS.filter((c) => c.categoria === 'operacional')).toHaveLength(26);
    expect(new Set(COMMANDS.map((c) => c.id)).size).toBe(COMMANDS.length);
  });
  it('todo comando de migração aponta para o host da plataforma', () => {
    for (const c of COMMANDS.filter((x) => x.categoria === 'migracao')) {
      const host = c.plataforma === 'Sitallcom' ? 'driver.sitacom.com.br' : 'goldensat.stc.srv.br';
      expect(c.comando).toContain(host);
    }
  });
  it('filtra por plataforma, fabricante, modelo e busca', () => {
    expect(filterCommands(COMMANDS, { categoria: 'migracao', filtro: 'Datora' })).toHaveLength(5);
    expect(filterCommands(COMMANDS, { categoria: 'operacional', filtro: 'Queclink' })).toHaveLength(12);
    expect(filterCommands(COMMANDS, { categoria: 'operacional', modelo: 'ST410' })).toHaveLength(5);
    expect(filterCommands(COMMANDS, { categoria: 'migracao', busca: '10180' })).toHaveLength(2);
  });
});
