import { ChamadoInvalidoError, criarChamado } from '../../src/domain/chamados/Chamado';

const base = {
  protocolo: '2026-000265',
  empresa: 'Empresa de Transportes Itatibense EIRELI',
  dataEntrada: '2026-12-03',
  idsTexto: '865901060826115\n50839243\n99999',
  prazoDiasUteis: 7,
  criadoPor: 'teste',
  criadoEm: '2026-12-03T12:00:00Z',
};

function erros(fn: () => unknown): string[] {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ChamadoInvalidoError);
    return (e as ChamadoInvalidoError).erros;
  }
  throw new Error('esperava ChamadoInvalidoError');
}

describe('criarChamado', () => {
  it('monta o chamado com prazo, quantidade e iscas identificadas', () => {
    const c = criarChamado(base);
    expect(c.empresa).toBe('EMPRESA DE TRANSPORTES ITATIBENSE EIRELI');
    expect(c.prazoAnalise).toBe('2026-12-14');
    expect(c.iscas).toHaveLength(3);
    expect(c.iscas[0]).toMatchObject({ identificado: true, modelo: 'GL33 (2G)', plataforma: 'Sitallcom' });
    expect(c.iscas[2].identificado).toBe(false);
  });
  it('acumula erros de validação', () => {
    expect(erros(() => criarChamado({ ...base, empresa: ' ', idsTexto: '' }))).toHaveLength(2);
  });
  it('CA-04: grava o protocolo informado, normalizado', () => {
    expect(criarChamado({ ...base, protocolo: '2026/265' }).protocolo).toBe('2026-000265');
  });
  it('CA-04: exige protocolo e valida o formato', () => {
    expect(erros(() => criarChamado({ ...base, protocolo: '' }))).toEqual(['Informe o protocolo de atendimento.']);
    expect(erros(() => criarChamado({ ...base, protocolo: '265' }))[0]).toMatch(/AAAA-NNNNNN/);
  });
});
