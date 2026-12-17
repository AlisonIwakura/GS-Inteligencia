import { ChamadoInvalidoError } from '../../src/domain/chamados/Chamado';
import { SmsBloqueadoError } from '../../src/application/chips/RequestSms';
import { makeTestContainer } from '../helpers';

describe('CreateChamado', () => {
  const novo = (protocolo: string, extra: Record<string, string> = {}) => ({
    protocolo,
    empresa: 'Empresa A',
    idsTexto: '60826115',
    usuario: 'u',
    ...extra,
  });

  it('CA-04: usa o protocolo informado (sem sequência automática)', () => {
    const { container } = makeTestContainer();
    const a = container.createChamado.execute(novo('2026-000301'));
    const b = container.createChamado.execute(novo('2026-12', { empresa: 'Empresa B' }));
    expect(a.protocolo).toBe('2026-000301');
    expect(b.protocolo).toBe('2026-000012');
    expect(a.dataEntrada).toBe('2026-12-11');
    expect(a.prazoAnalise).toBe('2026-12-22');
  });
  it('CA-05: recusa protocolo já usado, sem gravar, citando o chamado existente', () => {
    const { container } = makeTestContainer();
    container.createChamado.execute(novo('2026-000265', { empresa: 'Itatibense', dataEntrada: '2026-12-03' }));
    try {
      container.createChamado.execute(novo('2026-265', { empresa: 'Outra Empresa' }));
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ChamadoInvalidoError);
      expect((e as ChamadoInvalidoError).erros[0]).toBe(
        'O protocolo 2026-000265 já foi usado no chamado de ITATIBENSE (entrada 03/12/2026).',
      );
    }
    expect(container.chamados.list()).toHaveLength(1);
  });
  it('CA-05: informa o último protocolo registrado', () => {
    const { container } = makeTestContainer();
    expect(container.chamados.ultimoProtocolo()).toBeNull();
    container.createChamado.execute(novo('2026-000265'));
    container.createChamado.execute(novo('2026-000270'));
    expect(container.chamados.ultimoProtocolo()).toBe('2026-000270');
  });
  it('não grava nada quando os dados são inválidos', () => {
    const { container } = makeTestContainer();
    expect(() => container.createChamado.execute(novo('', { empresa: '', idsTexto: '' }))).toThrow(ChamadoInvalidoError);
    expect(container.chamados.list()).toHaveLength(0);
  });
  it('persiste e busca por protocolo, empresa ou ID da isca', () => {
    const { container } = makeTestContainer();
    container.createChamado.execute(novo('2026-000265', { empresa: 'Itatibense', idsTexto: '865901060826115\n60826115' }));
    expect(container.chamados.get('2026-000265').iscas).toHaveLength(2);
    expect(container.chamados.list('itati')).toHaveLength(1);
    expect(container.chamados.list('60826115')).toHaveLength(1);
    expect(container.chamados.list('nada')).toHaveLength(0);
  });
  it('gera PDF válido com o logo embutido (CA-09)', async () => {
    const { container } = makeTestContainer();
    container.createChamado.execute(novo('2026-000265', { empresa: 'Itatibense', idsTexto: '865901060826115' }));
    const { nomeArquivo, conteudo } = await container.chamados.pdfDe('2026-000265');
    expect(nomeArquivo).toBe('Entrada-Iscas-2026-000265.pdf');
    expect(conteudo.subarray(0, 4).toString()).toBe('%PDF');
    expect(conteudo.toString('latin1')).toMatch(/\/Subtype \/Image/);
  });
});

describe('ConsultChipStatus', () => {
  it('devolve status e dispositivo identificado', async () => {
    const { container } = makeTestContainer();
    const r = await container.consultChip.execute('IMEI', '865901060826115');
    expect(r.chip?.status).toBe('Active');
    expect(r.dispositivo?.modelo).toBe('GL33');
  });
  it('não consulta a Eseye por ID de ST4410 (exige IMEI)', async () => {
    const { container } = makeTestContainer();
    const r = await container.consultChip.execute('ID', '20100555');
    expect(r.chip).toBeNull();
    expect(r.avisos.join(' ')).toMatch(/IMEI/);
  });
  it('rejeita valores não numéricos', async () => {
    const { container } = makeTestContainer();
    await expect(container.consultChip.execute('IMEI', 'abc')).rejects.toThrow();
  });
});

describe('RequestSms', () => {
  const pedido = { tipo: 'IMEI' as const, valor: '865901060826115', comandoId: '', justificativa: 'Isca sem atualização há 6h', usuario: 'u' };

  it('lista apenas comandos do modelo detectado', () => {
    const { container } = makeTestContainer();
    const cmds = container.sms.comandosPara('865901060826115');
    expect(cmds.length).toBe(6);
    expect(cmds.every((c) => c.modelos.includes('GL33'))).toBe(true);
  });

  it('registra envio simulado e bloqueia novo envio dentro do intervalo', async () => {
    const { container, clock } = makeTestContainer();
    const comandoId = container.sms.comandosPara(pedido.valor).find((c) => c.etapa === 'Solicitar posição')!.id;
    const log = await container.sms.confirmar({ ...pedido, comandoId });
    expect(log).toMatchObject({ simulado: true, comando: 'AT+GTRTO=gl33,1,,0,,,,FFFF$', acao: 'Solicitar posição' });
    await expect(container.sms.confirmar({ ...pedido, comandoId })).rejects.toThrow(SmsBloqueadoError);
    clock.advanceMinutes(31);
    await expect(container.sms.confirmar({ ...pedido, comandoId })).resolves.toBeTruthy();
    clock.advanceMinutes(31);
    await expect(container.sms.confirmar({ ...pedido, comandoId })).rejects.toThrow(/Limite de 2/);
    expect(container.sms.usoDoMes().enviados).toBe(2);
  });

  it('aplica o ID nos comandos Suntech', async () => {
    const { container } = makeTestContainer();
    const comandoId = container.sms.comandosPara('10990123').find((c) => c.etapa === 'Solicitar posição')!.id;
    const previa = await container.sms.previa({ ...pedido, valor: '10990123', comandoId });
    expect(previa.textoComando).toBe('ST410CMD;10990123;02;StatusReq');
  });

  it('CA-11b: chip suspenso nunca recebe SMS, mesmo Active', async () => {
    const { container } = makeTestContainer();
    // FakeEseye: valor terminado em "7" = Active porém suspenso
    const previa = await container.sms.previa({ ...pedido, valor: '865901060826117', comandoId: container.sms.comandosPara('865901060826117')[0].id });
    expect(previa.chip?.status).toBe('Active');
    expect(previa.avaliacao.permitido).toBe(false);
    expect(previa.avaliacao.violacoes.map((v) => v.codigo)).toContain('CHIP_INATIVO');
  });

  it('bloqueia chip inativo e comando inválido', async () => {
    const { container } = makeTestContainer();
    const previa = await container.sms.previa({ ...pedido, valor: '865901060826119', comandoId: 'nao-existe' });
    expect(previa.avaliacao.violacoes.map((v) => v.codigo)).toEqual(['CHIP_INATIVO', 'COMANDO_INVALIDO']);
  });
});

describe('SearchCommands', () => {
  it('agrupa por plataforma e aplica o ID', () => {
    const { container } = makeTestContainer();
    const r = container.searchCommands.execute({ categoria: 'migracao', deviceId: '10990123' });
    expect(r.grupos.map((g) => g.nome)).toEqual(['Sitallcom', 'Datora']);
    const st410 = r.grupos[0].itens.find((c) => c.modeloRotulo === 'ST410G (2G)')!;
    expect(st410.texto.startsWith('ST410NTW;10990123;02;')).toBe(true);
  });
  it('não aplica o ID de um modelo reconhecido em comandos de outro modelo', () => {
    const { container } = makeTestContainer();
    const r = container.searchCommands.execute({ categoria: 'operacional', deviceId: '10990123' });
    const itens = r.grupos.flatMap((g) => g.itens);
    expect(itens.find((c) => c.comando === 'CMD;ID;05;02')?.texto).toBe('CMD;ID;05;02');
    expect(itens.find((c) => c.comando === 'ST410CMD;ID;02;EraseAll')?.texto).toBe('ST410CMD;10990123;02;EraseAll');
  });

  it('mostra só o modelo do ID quando pedido', () => {
    const { container } = makeTestContainer();
    const r = container.searchCommands.execute({ categoria: 'operacional', deviceId: '50839243', somenteModelo: true });
    expect(r.encontrados).toBe(6);
    expect(r.grupos.map((g) => g.nome)).toEqual(['GL33CG']);
  });
});

describe('DocumentService', () => {
  const pdf = Buffer.from('%PDF-1.4 teste');
  const base = { titulo: 'Manual ST410G', categoria: 'Dispositivos', nomeOriginal: 'Manual ST410G.pdf', mimeType: 'application/pdf', usuario: 'u' };

  it('salva, versiona pelo título e recusa arquivo duplicado', async () => {
    const { container } = makeTestContainer();
    const a = await container.documentos.upload({ ...base, conteudo: pdf });
    const b = await container.documentos.upload({ ...base, conteudo: Buffer.from('%PDF-1.4 outro') });
    expect([a.versao, b.versao]).toEqual([1, 2]);
    await expect(container.documentos.upload({ ...base, titulo: 'Outro', conteudo: pdf })).rejects.toThrow(/já está/);
    const { conteudo } = await container.documentos.arquivo(a.id!);
    expect(conteudo.equals(pdf)).toBe(true);
    expect(container.documentos.list({ categoria: 'Dispositivos' })).toHaveLength(2);
    expect(container.documentos.list({ busca: 'st410' })).toHaveLength(2);
  });
  it('valida categoria, formato e título', async () => {
    const { container } = makeTestContainer();
    await expect(container.documentos.upload({ ...base, categoria: 'X', conteudo: pdf })).rejects.toThrow(/Categoria/);
    await expect(container.documentos.upload({ ...base, mimeType: 'image/png', conteudo: pdf })).rejects.toThrow(/Formato/);
    await expect(container.documentos.upload({ ...base, titulo: 'a', conteudo: pdf })).rejects.toThrow(/título/);
  });
});
