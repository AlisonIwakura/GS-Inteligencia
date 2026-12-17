import { mensagemDeErroReal } from '../../src/infrastructure/eseye/PlaywrightEseyeGateway';

describe('Mensagens do portal no login', () => {
  it.each(['Loading...', 'Loading', 'loading…', 'Please wait', 'Carregando...', 'Aguarde', '', '   '])(
    'ignora indicador de carregamento/vazio: "%s"',
    (t) => expect(mensagemDeErroReal([t])).toBeNull(),
  );
  it('devolve a primeira mensagem de erro de verdade', () => {
    expect(mensagemDeErroReal(['Loading...', '  Invalid MFA code ', 'outra'])).toBe('Invalid MFA code');
  });
});
