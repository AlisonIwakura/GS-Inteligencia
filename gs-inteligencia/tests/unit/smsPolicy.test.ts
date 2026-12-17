import { SmsPolicy, type SmsContexto } from '../../src/domain/sms/SmsPolicy';

const policy = new SmsPolicy({ limiteDiarioPorChip: 2, intervaloMinimoMinutos: 30, cotaMensal: 100, alertaCotaPercentual: 80 });
const agora = new Date('2026-12-11T15:00:00Z');
const ok: SmsContexto = { statusChip: 'Active', justificativa: 'Isca sem atualização há 6h', enviosHojeNoChip: 0, enviosNoMes: 0, agora };
const codigos = (c: Partial<SmsContexto>) => policy.avaliar({ ...ok, ...c }).violacoes.map((v) => v.codigo);

describe('SmsPolicy', () => {
  it('permite quando todas as regras são atendidas', () => {
    expect(policy.avaliar(ok)).toMatchObject({ permitido: true, violacoes: [] });
  });
  it('bloqueia chip inativo ou desconhecido', () => {
    expect(codigos({ statusChip: 'Available' })).toEqual(['CHIP_INATIVO']);
    expect(codigos({ statusChip: 'Unknown' })).toEqual(['CHIP_INATIVO']);
  });
  it('exige justificativa com no mínimo 10 caracteres', () => {
    expect(codigos({ justificativa: 'curta' })).toEqual(['JUSTIFICATIVA_OBRIGATORIA']);
  });
  it('respeita o limite diário por chip', () => {
    expect(codigos({ enviosHojeNoChip: 2 })).toEqual(['LIMITE_DIARIO']);
  });
  it('respeita o intervalo mínimo e informa quando libera', () => {
    const r = policy.avaliar({ ...ok, ultimoEnvioNoChip: new Date(agora.getTime() - 10 * 60_000) });
    expect(r.violacoes.map((v) => v.codigo)).toEqual(['INTERVALO_MINIMO']);
    expect(r.proximoEnvioLiberadoEm?.toISOString()).toBe('2026-12-11T15:20:00.000Z');
    expect(codigos({ ultimoEnvioNoChip: new Date(agora.getTime() - 31 * 60_000) })).toEqual([]);
  });
  it('bloqueia com cota mensal esgotada e alerta a partir de 80%', () => {
    expect(codigos({ enviosNoMes: 100 })).toEqual(['COTA_MENSAL']);
    expect(policy.avaliar({ ...ok, enviosNoMes: 80 }).alertaCota).toBe(true);
    expect(policy.avaliar({ ...ok, enviosNoMes: 79 }).alertaCota).toBe(false);
  });
});
