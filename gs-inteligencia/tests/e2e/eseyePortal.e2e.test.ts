import { EseyeDesconectadaError, FalhaLoginEseyeError } from '../../src/application/chips/EseyeSessao';
import { PlaywrightEseyeGateway } from '../../src/infrastructure/eseye/PlaywrightEseyeGateway';
import { FixedClock } from '../../src/infrastructure/SystemClock';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { subirReplica } from './portalReplica';

/**
 * Ponta a ponta do gateway real (Chrome + Playwright) contra a réplica do portal.
 * Roda com: npm run test:e2e   (precisa do Google Chrome instalado)
 */
describe.runIf(process.env.ESEYE_E2E === '1')('PlaywrightEseyeGateway × réplica do portal', () => {
  let portal: Awaited<ReturnType<typeof subirReplica>>;
  let gw: PlaywrightEseyeGateway;
  const cred = { usuario: 'inteligencia', senha: 'x', mfa: '123456' };
  const diag = fs.mkdtempSync(path.join(os.tmpdir(), 'eseye-diag-'));

  beforeAll(async () => {
    // Esta suíte cobre o plano B (formulário nas abas SIM/DEVICE): portal ignorando o filtro da URL.
    portal = await subirReplica({ filtroPelaUrl: false });
    gw = new PlaywrightEseyeGateway(
      { loginUrl: portal.loginUrl, consultaUrl: portal.consultaUrl, headless: true, navegador: 'chrome', timeoutMs: 8000, pastaDiagnostico: diag },
      new FixedClock(new Date('2026-12-15T13:00:00Z')),
    );
  });
  afterAll(async () => {
    await gw?.fechar();
    await portal?.fechar();
  });

  it('falha da automação vira FalhaLoginEseyeError clara e salva print + HTML (sem "Erro inesperado")', async () => {
    const quebrado = new PlaywrightEseyeGateway(
      { loginUrl: portal.loginUrl.replace('/auth/login', '/auth/nao-existe'), consultaUrl: portal.consultaUrl, headless: true, navegador: 'chrome', timeoutMs: 3000, pastaDiagnostico: diag },
      new FixedClock(new Date('2026-12-15T13:00:00Z')),
    );
    const err = await quebrado.conectar(cred).catch((e) => e);
    expect(err).toBeInstanceOf(FalhaLoginEseyeError);
    expect(err.message).toMatch(/etapa de usuário/);
    const arquivos = fs.readdirSync(diag);
    expect(arquivos.some((a) => a.endsWith('.png'))).toBe(true);
    expect(arquivos.some((a) => a.endsWith('.html'))).toBe(true);
  });

  it('recusa MFA inválido com a mensagem do portal', async () => {
    await expect(gw.conectar({ ...cred, mfa: '000000' })).rejects.toThrow(FalhaLoginEseyeError);
    await expect(gw.conectar({ ...cred, mfa: '000000' })).rejects.toThrow('Invalid MFA code');
    expect(gw.conectado()).toBe(false);
  });

  it('faz login em 3 etapas e consulta por ICCID (aba SIM)', async () => {
    await gw.conectar(cred);
    expect(gw.conectado()).toBe(true);
    const chip = await gw.consultar('ICCID', '8944538523011986257');
    expect(chip).toMatchObject({
      iccid: '8944538523011986257', status: 'Active', suspenso: false, mccMnc: '724 - 04',
      lastConnected: '2026-12-15T12:40:00.000Z', lastDataStop: '2026-12-15T12:45:30.000Z', fonte: 'eseye',
    });
  });

  it('consulta por IMEI (aba DEVICE) e marca chip suspenso', async () => {
    expect(await gw.consultar('IMEI', '865901060826115')).toMatchObject({ iccid: '8944538523011986257', imei: '865901060826115' });
    expect(await gw.consultar('IMEI', '865901060826117')).toMatchObject({ status: 'Active', suspenso: true });
  });

  it('devolve null quando não encontra', async () => {
    expect(await gw.consultar('ICCID', '8944538523000000000')).toBeNull();
    expect(await gw.consultar('IMEI', '111111111111111')).toBeNull();
  });

  it('detecta sessão derrubada pelo portal', async () => {
    portal.expirar();
    await expect(gw.consultar('ICCID', '8944538523011986257')).rejects.toThrow(EseyeDesconectadaError);
    expect(gw.conectado()).toBe(false);
  });
});

describe.runIf(process.env.ESEYE_E2E === '1')('Fluxo completo rodando com tsx (igual ao npm run dev)', () => {
  it('login + busca ICCID + busca IMEI + não encontrado, pelo filtro na URL', async () => {
    const { spawnSync } = await import('node:child_process');
    const r = spawnSync('npx', ['tsx', 'tests/e2e/fluxoCompleto.ts'], { encoding: 'utf8', shell: true });
    const ultima = r.stdout.trim().split('\n').pop() ?? '';
    const saida = JSON.parse(ultima);
    expect(saida.erro).toBeUndefined();
    expect(saida.ok).toBe(true);
    expect(saida.iccid).toMatchObject({ iccid: '8944538523011986257', status: 'Active', mccMnc: '724 - 04' });
    expect(saida.imei).toMatchObject({ iccid: '8944538523011986257', imei: '865901060826115' });
    expect(saida.naoEncontrado).toBeNull();
  });
});

describe.runIf(process.env.ESEYE_E2E === '1')('Aplicação completa × réplica do portal (sem simulação)', () => {
  it('conecta pelo formulário e mostra o chip consultado no portal', async () => {
    const { default: request } = await import('supertest');
    const { loadEnv } = await import('../../src/config/env');
    const { buildContainer } = await import('../../src/container');
    const { createApp } = await import('../../src/interfaces/http/app');
    const { openDatabase } = await import('../../src/infrastructure/db/database');
    const portal = await subirReplica();
    const env = loadEnv({ NODE_ENV: 'test', DATABASE_PATH: ':memory:', ESEYE_URL: portal.loginUrl, ESEYE_CONSULTA_URL: portal.consultaUrl, ESEYE_TIMEOUT_MS: '8000' });
    const c = buildContainer(env, { db: openDatabase(':memory:') });
    const app = createApp(c);
    try {
      expect((await request(app).get('/chips')).text).toContain('Conectar à Eseye');
      const r = await request(app).post('/chips/conectar').type('form')
        .send({ usuario: 'inteligencia', senha: 'x', mfa: '123 456', voltar: '/chips?tipo=ICCID&valor=8944538523011986257' });
      expect(r.status).toBe(303);
      const tela = await request(app).get(r.headers.location);
      expect(tela.text).toContain('Active · chip ativo');
      expect(tela.text).toContain('724 - 04');
      expect(tela.text).toContain('Conectado como <b>inteligencia</b>');
    } finally {
      await (c.eseye as PlaywrightEseyeGateway).fechar();
      await portal.fechar();
    }
  });
});
