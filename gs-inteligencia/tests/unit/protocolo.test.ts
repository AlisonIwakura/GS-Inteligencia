import { Protocolo } from '../../src/domain/chamados/Protocolo';

describe('Protocolo', () => {
  it('faz parse e formata com 6 dígitos', () => {
    expect(Protocolo.parse('2026-000264').toString()).toBe('2026-000264');
    expect(Protocolo.of(2026, 7).toString()).toBe('2026-000007');
  });
  it('rejeita formatos inválidos no parse estrito', () => {
    expect(() => Protocolo.parse('26-264')).toThrow();
    expect(() => Protocolo.parse('2026-0264')).toThrow();
  });

  describe('informado (CA-04: digitação manual)', () => {
    it.each([
      ['2026-000265', '2026-000265'],
      ['2026-265', '2026-000265'],
      [' 2026/265 ', '2026-000265'],
      ['2026.000001', '2026-000001'],
      ['2026 - 12', '2026-000012'],
    ])('normaliza "%s" → %s', (entrada, esperado) => {
      expect(Protocolo.informado(entrada).toString()).toBe(esperado);
    });
    it.each(['', '265', '26-265', '2026-', '2026-1234567', '2026-000000', 'ABCD-000001', '2026-12a'])(
      'recusa "%s"',
      (entrada) => {
        expect(() => Protocolo.informado(entrada)).toThrow(/AAAA-NNNNNN/);
      },
    );
  });
});
