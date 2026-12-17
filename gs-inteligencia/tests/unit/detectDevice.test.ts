import { detectDevice, parseIdList } from '../../src/domain/device/detectDevice';

describe('detectDevice', () => {
  it.each([
    ['865901060826115', 'Queclink', 'GL33', 'Sitallcom'],
    ['863756050839243', 'Queclink', 'GL33CG', 'Sitallcom'],
    ['60826115', 'Queclink', 'GL33', 'Datora'],
    ['50839243', 'Queclink', 'GL33CG', 'Datora'],
  ])('identifica Queclink %s', (id, fab, modelo, plataforma) => {
    const d = detectDevice(id);
    expect(d).toMatchObject({ identificado: true, fabricante: fab, modelo, plataforma });
  });

  it.each([
    ['10990123', 'ST410'],
    ['00761234', 'ST410'],
    ['5111234', 'ST419'],
    ['8071234', 'ST419'],
    ['20100555', 'ST4410'],
    ['244000123', 'ST8410'],
  ])('identifica Suntech %s como %s', (id, modelo) => {
    expect(detectDevice(id)).toMatchObject({ identificado: true, fabricante: 'Suntech', modelo });
  });

  it('marca ST4410/ST8410 como exigindo IMEI na Eseye', () => {
    expect(detectDevice('20100555').exigeImeiNaEseye).toBe(true);
    expect(detectDevice('244000123').exigeImeiNaEseye).toBe(true);
    expect(detectDevice('10990123').exigeImeiNaEseye).toBe(false);
  });

  it('não identifica prefixos desconhecidos nem tamanhos errados', () => {
    expect(detectDevice('12345678').identificado).toBe(false);
    expect(detectDevice('8659010608261').identificado).toBe(false); // 13 dígitos
    expect(detectDevice('608261150').identificado).toBe(false); // Datora tem 8 dígitos
  });

  it('ignora espaços', () => {
    expect(detectDevice(' 6082 6115 ').id).toBe('60826115');
  });
});

describe('parseIdList', () => {
  it('aceita quebra de linha, vírgula e ponto e vírgula, remove duplicados e vazios', () => {
    expect(parseIdList('111\n222, 333;111\n\n  \n444')).toEqual(['111', '222', '333', '444']);
  });
});
