import { EseyeDesconectadaError, FalhaLoginEseyeError } from '../../src/application/chips/EseyeSessao';
import type { ChipStatusGateway, Clock, EseyeCredenciais, PortalSessaoGateway, SmsGateway } from '../../src/application/ports';
import type { ChipStatus, TipoBusca } from '../../src/domain/chips/ChipStatus';

/**
 * Simulação da Eseye — USO EXCLUSIVO DOS TESTES AUTOMATIZADOS.
 * A aplicação sempre usa o portal real (PlaywrightEseyeGateway).
 * Login: qualquer usuário/senha; MFA "000000" é recusado.
 * Regras determinísticas da consulta:
 *  - valor terminado em "000" → chip não encontrado
 *  - valor terminado em "9"   → status Available (inativo)
 *  - valor terminado em "7"   → Active, porém suspenso
 *  - demais                   → status Active
 */
export class FakeEseyeGateway implements ChipStatusGateway, SmsGateway, PortalSessaoGateway {
  readonly nome = 'eseye-simulado';
  private usuario: string | null = null;

  constructor(private readonly clock: Clock) {}

  conectado(): boolean {
    return this.usuario !== null;
  }

  usuarioConectado(): string | null {
    return this.usuario;
  }

  async conectar(cred: EseyeCredenciais): Promise<void> {
    if (cred.mfa === '000000') throw new FalhaLoginEseyeError('Código MFA inválido (simulação).');
    if (cred.mfa === '999999') throw new Error('locator.click: Timeout 30000ms exceeded.\nCall log: waiting for element');
    this.usuario = cred.usuario;
  }

  async desconectar(): Promise<void> {
    this.usuario = null;
  }

  /** Atalho de teste: já começa logado. */
  conectarSimulado(usuario: string): void {
    this.usuario = usuario;
  }

  /** Atalho de teste: simula o portal derrubando a sessão. */
  expirar(): void {
    this.usuario = null;
  }

  async consultar(tipo: TipoBusca, valor: string): Promise<ChipStatus | null> {
    if (!this.conectado()) throw new EseyeDesconectadaError();
    if (valor.endsWith('000')) return null;
    if (valor.endsWith('666')) throw new Error('page.fill: Timeout 30000ms exceeded.');
    const agora = this.clock.now();
    const digitos = valor.replace(/\D/g, '').padStart(15, '0');
    const iccid = tipo === 'ICCID' ? valor : `894450${digitos.slice(-13)}`;
    const imei = tipo === 'ICCID' ? undefined : valor;
    return {
      imei,
      iccid,
      status: valor.endsWith('9') ? 'Available' : 'Active',
      suspenso: valor.endsWith('7'),
      imsi: `72417${digitos.slice(-10)}`,
      mccMnc: '724 - 03',
      msisdn: `4474525${digitos.slice(-7)}`,
      packageId: '11467',
      lastConnected: new Date(agora.getTime() - 14 * 60_000).toISOString(),
      lastDataStart: new Date(agora.getTime() - 16 * 60_000).toISOString(),
      lastDataStop: new Date(agora.getTime() - 15 * 60_000).toISOString(),
      fonte: 'simulado',
      consultadoEm: agora.toISOString(),
    };
  }

  async enviar(): Promise<{ referencia: string }> {
    return { referencia: `FAKE-${this.clock.now().getTime()}` };
  }
}
