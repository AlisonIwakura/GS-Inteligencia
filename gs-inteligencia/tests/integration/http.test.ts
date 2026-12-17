import request from 'supertest';
import { createApp } from '../../src/interfaces/http/app';
import { makeTestContainer } from '../helpers';

function setup() {
  const t = makeTestContainer();
  return { ...t, app: createApp(t.container) };
}

describe('HTTP', () => {
  it('renderiza todas as telas do menu', async () => {
    const { app } = setup();
    for (const url of ['/', '/chamados', '/chips', '/comandos', '/comandos?aba=operacional', '/documentos']) {
      const r = await request(app).get(url);
      expect(r.status, url).toBe(200);
      expect(r.text).toContain('Departamento de Inteligência');
    }
  });

  it('cria chamado, mostra detalhe e entrega o PDF', async () => {
    const { app } = setup();
    const r = await request(app)
      .post('/chamados')
      .type('form')
      .send({ empresa: 'Empresa de Transportes Itatibense EIRELI', protocolo: '2026-265', dataEntrada: '2026-12-03', ids: '865901060826115\n50839243\n60826115' });
    expect(r.status).toBe(303);
    expect(r.headers.location).toBe('/chamados/2026-000265?criado=1');
    const det = await request(app).get('/chamados/2026-000265?criado=1');
    expect(det.text).toContain('14/12/2026');
    const pdf = await request(app).get('/chamados/2026-000265/pdf?download=1');
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['content-disposition']).toContain('attachment');
    const form = await request(app).get('/chamados');
    expect(form.text).toContain('Último registrado: <b class="mono">2026-000265</b>');
  });

  it('CA-05: devolve 422 ao repetir protocolo e mantém o que foi digitado', async () => {
    const { app } = setup();
    const dados = { empresa: 'Itatibense', protocolo: '2026-000265', ids: '60826115' };
    await request(app).post('/chamados').type('form').send(dados);
    const r = await request(app).post('/chamados').type('form').send({ ...dados, empresa: 'Outra' });
    expect(r.status).toBe(422);
    expect(r.text).toContain('já foi usado no chamado de ITATIBENSE');
    expect(r.text).toContain('value="2026-000265"');
  });

  it('devolve 422 com erros ao enviar chamado inválido', async () => {
    const { app } = setup();
    const r = await request(app).post('/chamados').type('form').send({ empresa: '', ids: '' });
    expect(r.status).toBe(422);
    expect(r.text).toContain('Informe o nome da empresa.');
    expect(r.text).toContain('Informe o protocolo de atendimento.');
  });

  it('identifica dispositivos pela API', async () => {
    const { app } = setup();
    const r = await request(app).post('/api/dispositivos/identificar').send({ ids: '865901060826115\nxyz' });
    expect(r.body.dispositivos).toHaveLength(2);
    expect(r.body.dispositivos[0].modelo).toBe('GL33');
  });

  it('consulta chip e passa pelo fluxo revisar → confirmar do SMS', async () => {
    const { app, container } = setup();
    const consulta = await request(app).get('/chips?tipo=IMEI&valor=865901060826115');
    expect(consulta.text).toContain('Active · chip ativo');
    expect(consulta.text).toContain('Last Data Start');
    expect(consulta.text).toContain('724 - 03');
    const comandoId = container.sms.comandosPara('865901060826115')[0].id;
    const form = { tipo: 'IMEI', valor: '865901060826115', comandoId, justificativa: 'Teste de envio controlado' };
    const revisar = await request(app).post('/chips/sms').type('form').send({ ...form, acao: 'revisar' });
    expect(revisar.status).toBe(200);
    expect(revisar.text).toContain('Confirmar envio');
    const confirmar = await request(app).post('/chips/sms').type('form').send({ ...form, acao: 'confirmar' });
    expect(confirmar.text).toContain('SMS registrado (simulação)');
    const semJust = await request(app).post('/chips/sms').type('form').send({ ...form, justificativa: '', acao: 'revisar' });
    expect(semJust.status).toBe(422);
  });

  it('CA-16/17: exige conectar à Eseye e não devolve a senha', async () => {
    const t = makeTestContainer({}, undefined, { conectarEseye: false });
    const app = createApp(t.container);
    const tela = await request(app).get('/chips?tipo=IMEI&valor=865901060826115');
    expect(tela.status).toBe(200);
    expect(tela.text).toContain('Conectar à Eseye');
    expect(tela.text).not.toContain('Active · chip ativo');
    expect(tela.text).toContain('name="voltar" value="/chips?tipo=IMEI&amp;valor=865901060826115"');

    const sms = await request(app).post('/chips/sms').type('form').send({ tipo: 'IMEI', valor: '865901060826115', acao: 'confirmar' });
    expect(sms.status).toBe(303);
    expect(sms.headers.location).toBe('/chips');

    const errado = await request(app).post('/chips/conectar').type('form').send({ usuario: 'inteligencia', senha: 'segredo-123', mfa: '000000' });
    expect(errado.status).toBe(422);
    expect(errado.text).toContain('value="inteligencia"');
    expect(errado.text).not.toContain('segredo-123');

    const ok = await request(app)
      .post('/chips/conectar')
      .type('form')
      .send({ usuario: 'inteligencia', senha: 'segredo-123', mfa: '123456', voltar: '/chips?tipo=IMEI&valor=865901060826115' });
    expect(ok.status).toBe(303);
    expect(ok.headers.location).toBe('/chips?tipo=IMEI&valor=865901060826115');
    const consulta = await request(app).get(ok.headers.location);
    expect(consulta.text).toContain('Active · chip ativo');
    expect(consulta.text).toContain('Conectado como <b>inteligencia</b>');

    const fora = await request(app).post('/chips/conectar').type('form').send({ usuario: 'x', senha: 'y', mfa: '123456', voltar: 'https://evil.example' });
    expect(fora.headers.location).toBe('/chips');

    await request(app).post('/chips/desconectar');
    expect((await request(app).get('/chips')).text).toContain('Conectar à Eseye');
  });

  it('CA-18: sessão expirada no portal volta para a conexão com aviso', async () => {
    const { app, eseye, container } = setup();
    await container.eseyeSessao.conectar({ usuario: 'inteligencia', senha: 'x', mfa: '123456', operador: 'Eurico' });
    eseye.expirar();
    const r = await request(app).get('/chips?tipo=IMEI&valor=865901060826115');
    expect(r.text).toContain('A sessão na Eseye expirou');
  });

  it('falhas técnicas da Eseye aparecem na tela, nunca como "Erro inesperado"', async () => {
    const t = makeTestContainer({}, undefined, { conectarEseye: false });
    const app = createApp(t.container);
    const login = await request(app).post('/chips/conectar').type('form').send({ usuario: 'x', senha: 'y', mfa: '999999' });
    expect(login.status).toBe(422);
    expect(login.text).toContain('Não foi possível conectar à Eseye: locator.click: Timeout 30000ms exceeded.');
    expect(login.text).not.toContain('Erro inesperado');

    await request(app).post('/chips/conectar').type('form').send({ usuario: 'x', senha: 'y', mfa: '123456' });
    const busca = await request(app).get('/chips?tipo=IMEI&valor=865901060826666');
    expect(busca.status).toBe(200);
    expect(busca.text).toContain('A busca na Eseye falhou: page.fill: Timeout 30000ms exceeded.');
    const sms = await request(app).post('/chips/sms').type('form').send({ tipo: 'IMEI', valor: '865901060826666', comandoId: 'x', justificativa: 'teste de falha', acao: 'revisar' });
    expect(sms.status).toBe(502);
    expect(sms.text).toContain('A busca na Eseye falhou');
  });

  it('aplica o ID na tela de comandos', async () => {
    const { app } = setup();
    const r = await request(app).get('/comandos?aba=operacional&id=10990123');
    expect(r.text).toContain('ST410CMD;10990123;02;EraseAll');
  });

  it('envia e baixa documento', async () => {
    const { app } = setup();
    const up = await request(app)
      .post('/documentos')
      .field('titulo', 'Manual de Treinamento')
      .field('categoria', 'Treinamento')
      .attach('arquivo', Buffer.from('%PDF-1.4 x'), { filename: 'manual.pdf', contentType: 'application/pdf' });
    expect(up.status).toBe(303);
    const lista = await request(app).get('/documentos');
    expect(lista.text).toContain('Manual de Treinamento');
    const arq = await request(app).get('/documentos/1/arquivo?download=1');
    expect(arq.headers['content-type']).toBe('application/pdf');
  });

  it('responde 404 para chamado inexistente e rota desconhecida', async () => {
    const { app } = setup();
    expect((await request(app).get('/chamados/2026-999999')).status).toBe(404);
    expect((await request(app).get('/nao-existe')).status).toBe(404);
  });
});
