/**
 * Fluxo completo do gateway real contra a réplica, executado com **tsx** — o mesmo runtime do
 * `npm run dev`. (O tsx compila diferente do Vitest: funções enviadas ao navegador quebravam com
 * "__name is not defined" só nele.) Chamado pelo teste e2e; sai com código 0 se tudo passar.
 */
import { PlaywrightEseyeGateway } from '../../src/infrastructure/eseye/PlaywrightEseyeGateway';
import { FixedClock } from '../../src/infrastructure/SystemClock';
import { subirReplica } from './portalReplica';

(async () => {
  const portal = await subirReplica();
  const gw = new PlaywrightEseyeGateway(
    { loginUrl: portal.loginUrl, consultaUrl: portal.consultaUrl, headless: true, navegador: 'chrome', timeoutMs: 8000 },
    new FixedClock(new Date('2026-12-15T13:00:00Z')),
  );
  const resultado: Record<string, unknown> = {};
  try {
    await gw.conectar({ usuario: 'inteligencia', senha: 'x', mfa: '123456' });
    resultado.iccid = await gw.consultar('ICCID', '8944538523011986257');
    resultado.imei = await gw.consultar('IMEI', '865901060826115');
    resultado.naoEncontrado = await gw.consultar('ICCID', '8944538523000000000');
    console.log(JSON.stringify({ ok: true, ...resultado }));
  } catch (e) {
    console.log(JSON.stringify({ ok: false, erro: (e as Error).message }));
    process.exitCode = 1;
  } finally {
    await gw.fechar();
    await portal.fechar();
  }
})();
