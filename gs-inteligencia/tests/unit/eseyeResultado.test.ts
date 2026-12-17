import { dataDoPortal, escolherLinha, lerLinha, normalizarStatus } from '../../src/infrastructure/eseye/resultadoEseye';

const agora = '2026-12-15T13:00:00.000Z';
const A11Y = ' Use left or right key to resize the column';

/** Cabeçalhos e linha reais da grade "SIM Search" (Eseye Infinity, 15/12/2026). */
const CABECALHOS = [
  'ICCID', 'Last IMSI', 'MCC - MNC', 'Presentation MSISDN', 'SIM Status', 'Package ID', 'APN',
  'Total usage (Month)', 'Suspended', 'Last Connected', 'Last Data Start', 'Last Data Stop', '',
].map((c) => c + A11Y);
const LINHA = [
  '8944538523011986257', '724170020183084', '724 - 04', '44745256625609', 'Available', '11467', 'eseye.com',
  '', '', '', '2019-12-27-22:13:32', '2019-12-27-22:13:32', '',
];

describe('Leitura da grade SIM Search (CA-11/CA-11b)', () => {
  it('lê a linha real pelo nome da coluna, ignorando o sufixo de acessibilidade', () => {
    expect(lerLinha(CABECALHOS, LINHA, agora)).toEqual({
      iccid: '8944538523011986257',
      imsi: '724170020183084',
      mccMnc: '724 - 04',
      msisdn: '44745256625609',
      status: 'Available',
      packageId: '11467',
      suspenso: false,
      lastDataStart: '2019-12-27T22:13:32.000Z',
      lastDataStop: '2019-12-27T22:13:32.000Z',
      fonte: 'eseye',
      consultadoEm: agora,
    });
  });
  it('lê o chip ativo real buscado por ICCID em 15/12/2026', () => {
    const linha = ['8955170220424877459', '234588572557745', '724 - 02', '44745255570745', 'Active', '15275', 'eseye1',
      '225MB', '', '', '2026-12-11-16:12:57', '2026-12-11-20:21:06', ''];
    const chip = lerLinha(CABECALHOS, linha, agora);
    expect(chip).toMatchObject({ iccid: '8955170220424877459', status: 'Active', suspenso: false, mccMnc: '724 - 02',
      lastDataStart: '2026-12-11T16:12:57.000Z', lastDataStop: '2026-12-11T20:21:06.000Z' });
    expect(escolherLinha([chip], 'ICCID', '8955170220424877459')).toBe(chip);
  });

  it('não depende da ordem das colunas', () => {
    const r = lerLinha(['SIM Status', 'ICCID', 'Last Connected'], ['Active', '89445000000000000001', '2026-12-15-12:40:00'], agora);
    expect(r).toMatchObject({ status: 'Active', iccid: '89445000000000000001', lastConnected: '2026-12-15T12:40:00.000Z' });
  });
  it.each([
    ['yes', true], ['Yes', true], ['true', true], ['Suspended', true],
    ['', false], ['No', false], ['false', false], ['-', false],
  ])('Suspended "%s" → %s', (valor, esperado) => {
    expect(lerLinha(['ICCID', 'Suspended'], ['1', valor], agora).suspenso).toBe(esperado);
  });
  it.each([
    ['Active', 'Active'], ['active (provisioned)', 'Active'], ['Available', 'Available'],
    ['Inactive', 'Unknown'], ['Terminated', 'Unknown'], ['', 'Unknown'],
  ])('status "%s" → %s', (bruto, esperado) => {
    expect(normalizarStatus(bruto)).toBe(esperado);
  });
  it('converte a data do portal (AAAA-MM-DD-HH:mm:ss, UTC) e mantém texto desconhecido', () => {
    expect(dataDoPortal('2018-06-22-22:06:11')).toBe('2018-06-22T22:06:11.000Z');
    expect(dataDoPortal('2018-06-22 22:06')).toBe('2018-06-22 22:06');
    expect(dataDoPortal('')).toBeUndefined();
  });
  it('ICCID: exige igualdade; IMEI/ID: aceita só linha única (a grade não tem IMEI)', () => {
    const cab = ['ICCID', 'SIM Status'];
    const a = lerLinha(cab, ['8944500000000000001', 'Active'], agora);
    const b = lerLinha(cab, ['8944500000000000002', 'Available'], agora);
    expect(escolherLinha([a, b], 'ICCID', '8944500000000000002')).toBe(b);
    expect(escolherLinha([a], 'ICCID', '8944500000000000009')).toBeNull();
    expect(escolherLinha([a], 'IMEI', '865901060826115')).toBe(a);
    expect(escolherLinha([a, b], 'IMEI', '865901060826115')).toBeNull();
    expect(escolherLinha([], 'ID', '60826115')).toBeNull();
  });
});
