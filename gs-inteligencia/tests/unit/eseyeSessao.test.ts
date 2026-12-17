import { CredenciaisEseyeInvalidasError, EseyeDesconectadaError, FalhaLoginEseyeError } from '../../src/application/chips/EseyeSessao';
import { makeTestContainer } from '../helpers';

const cred = { usuario: 'inteligencia@goldensat', senha: 's3nh4', mfa: '123456', operador: 'Eurico' };

describe('EseyeSessao (CA-16 a CA-18)', () => {
  it('começa desconectada e bloqueia consulta', async () => {
    const { container } = makeTestContainer({}, undefined, { conectarEseye: false });
    expect(container.eseyeSessao.estado().conectado).toBe(false);
    await expect(container.consultChip.execute('IMEI', '865901060826115')).rejects.toThrow(EseyeDesconectadaError);
  });

  it('valida login, senha e MFA antes de ir ao portal', async () => {
    const { container } = makeTestContainer({}, undefined, { conectarEseye: false });
    const err = await container.eseyeSessao.conectar({ ...cred, usuario: ' ', senha: '', mfa: '12a' }).catch((e) => e);
    expect(err).toBeInstanceOf(CredenciaisEseyeInvalidasError);
    expect(err.erros).toEqual(['Informe o login da Eseye.', 'Informe a senha.', 'Código MFA deve ter 6 dígitos.']);
  });

  it('conecta, registra quem conectou e libera a consulta', async () => {
    const { container, clock } = makeTestContainer({}, undefined, { conectarEseye: false });
    await container.eseyeSessao.conectar({ ...cred, mfa: ' 123 456 ' });
    expect(container.eseyeSessao.estado()).toEqual({
      conectado: true,
      expirou: false,
      usuarioPortal: 'inteligencia@goldensat',
      conectadoPor: 'Eurico',
      conectadoEm: clock.now().toISOString(),
    });
    expect((await container.consultChip.execute('IMEI', '865901060826115')).chip?.status).toBe('Active');
  });

  it('propaga a recusa do portal sem guardar sessão', async () => {
    const { container } = makeTestContainer({}, undefined, { conectarEseye: false });
    await expect(container.eseyeSessao.conectar({ ...cred, mfa: '000000' })).rejects.toThrow(FalhaLoginEseyeError);
    expect(container.eseyeSessao.estado().conectado).toBe(false);
  });

  it('detecta sessão derrubada pelo portal e permite desconectar', async () => {
    const { container, eseye } = makeTestContainer({}, undefined, { conectarEseye: false });
    await container.eseyeSessao.conectar(cred);
    eseye.expirar();
    expect(container.eseyeSessao.estado()).toMatchObject({ conectado: false, expirou: true });
    await container.eseyeSessao.conectar(cred);
    await container.eseyeSessao.desconectar();
    expect(container.eseyeSessao.estado()).toEqual({ conectado: false, expirou: false });
  });
});

describe('ConsultChipStatus — limites dos campos do portal (CA-10/CA-19)', () => {
  it('aceita ICCID de 20 dígitos e recusa 21', async () => {
    const { container } = makeTestContainer();
    await expect(container.consultChip.execute('ICCID', '89445012345678901234')).resolves.toBeTruthy();
    await expect(container.consultChip.execute('ICCID', '894450123456789012345')).rejects.toThrow(/20/);
  });
  it('recusa IMEI com mais de 16 dígitos', async () => {
    const { container } = makeTestContainer();
    await expect(container.consultChip.execute('IMEI', '86590106082611512')).rejects.toThrow(/16/);
  });
});
