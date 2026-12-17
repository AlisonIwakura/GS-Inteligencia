import { addBusinessDays, easterSunday, nationalHolidays, toIsoDate } from '../../src/domain/chamados/businessDays';

describe('dias úteis', () => {
  it('calcula a Páscoa', () => {
    expect(toIsoDate(easterSunday(2026))).toBe('2026-04-05');
    expect(toIsoDate(easterSunday(2027))).toBe('2027-03-28');
  });
  it('inclui feriados nacionais e Sexta-feira Santa', () => {
    const f = nationalHolidays(2026);
    expect(f).toContain('2026-11-20');
    expect(f).toContain('2026-04-03');
  });
  it('reproduz o prazo do modelo: entrada 03/12/2026 + 7 dias úteis = 14/12/2026', () => {
    expect(addBusinessDays('2026-12-03', 7)).toBe('2026-12-14');
  });
  it('pula fim de semana e Natal', () => {
    expect(addBusinessDays('2026-12-21', 7)).toBe('2026-12-31');
  });
  it('considera feriados extras', () => {
    expect(addBusinessDays('2026-12-03', 1, ['2026-12-04'])).toBe('2026-12-07');
  });
  it('vira o ano e pula 1º de janeiro', () => {
    expect(addBusinessDays('2026-12-31', 1)).toBe('2027-01-04');
  });
  it('rejeita quantidade inválida', () => {
    expect(() => addBusinessDays('2026-12-03', -1)).toThrow();
  });
});
