import type { ChipStatus, TipoBusca } from '../../domain/chips/ChipStatus';
import type { ChipStatusGateway, Clock, PortalSessaoGateway } from '../ports';

/** Dados digitados pelo analista na tela do módulo. Nunca persistidos (CA-17). */
export interface ConectarEseyeInput {
  usuario: string;
  senha: string;
  mfa: string;
  /** Usuário da plataforma que abriu a sessão */
  operador: string;
}

export interface EstadoSessaoEseye {
  conectado: boolean;
  /** A sessão existia e o portal a derrubou (voltou para /auth/login) */
  expirou: boolean;
  usuarioPortal?: string;
  conectadoPor?: string;
  conectadoEm?: string;
}

export class CredenciaisEseyeInvalidasError extends Error {
  constructor(readonly erros: string[]) {
    super(erros.join(' '));
    this.name = 'CredenciaisEseyeInvalidasError';
  }
}

/** O portal recusou o login (senha, MFA ou usuário). */
export class FalhaLoginEseyeError extends Error {
  constructor(mensagem = 'Login recusado pela Eseye.') {
    super(mensagem);
    this.name = 'FalhaLoginEseyeError';
  }
}

/** A busca no portal falhou por motivo técnico (tela diferente, tempo esgotado…). */
export class FalhaConsultaEseyeError extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'FalhaConsultaEseyeError';
  }
}

/** Operação exige sessão ativa no portal. */
export class EseyeDesconectadaError extends Error {
  constructor(readonly expirou = false) {
    super(expirou ? 'A sessão na Eseye expirou. Conecte novamente.' : 'Conecte-se à Eseye para usar o módulo.');
    this.name = 'EseyeDesconectadaError';
  }
}

/**
 * Consulta o portal garantindo que falha técnica vire FalhaConsultaEseyeError (mensagem na tela),
 * nunca "Erro inesperado". Usado pela consulta e pelo fluxo de SMS.
 */
export async function consultarPortal(gateway: ChipStatusGateway, tipo: TipoBusca, valor: string): Promise<ChipStatus | null> {
  try {
    return await gateway.consultar(tipo, valor);
  } catch (e) {
    if (e instanceof EseyeDesconectadaError || e instanceof FalhaConsultaEseyeError) throw e;
    console.error('[eseye] falha na consulta', e);
    throw new FalhaConsultaEseyeError(`A busca na Eseye falhou: ${String((e as Error)?.message ?? e).split('\n')[0]}`);
  }
}

/** Sessão única do portal Eseye no servidor (CA-16 a CA-18). */
export class EseyeSessao {
  private meta: { usuarioPortal: string; conectadoPor: string; conectadoEm: string } | null = null;

  constructor(
    private readonly portal: PortalSessaoGateway,
    private readonly clock: Clock,
  ) {}

  estado(): EstadoSessaoEseye {
    const conectado = this.portal.conectado();
    if (!conectado) return { conectado: false, expirou: this.meta !== null };
    const usuarioPortal = this.meta?.usuarioPortal ?? this.portal.usuarioConectado() ?? undefined;
    return this.meta
      ? { conectado: true, expirou: false, ...this.meta }
      : { conectado: true, expirou: false, ...(usuarioPortal ? { usuarioPortal } : {}) };
  }

  async conectar(input: ConectarEseyeInput): Promise<EstadoSessaoEseye> {
    const usuario = (input.usuario ?? '').trim();
    const senha = input.senha ?? '';
    const mfa = (input.mfa ?? '').replace(/\s+/g, '');
    const erros: string[] = [];
    if (!usuario) erros.push('Informe o login da Eseye.');
    if (!senha) erros.push('Informe a senha.');
    if (!/^\d{6}$/.test(mfa)) erros.push('Código MFA deve ter 6 dígitos.');
    if (erros.length) throw new CredenciaisEseyeInvalidasError(erros);

    this.meta = null;
    try {
      await this.portal.conectar({ usuario, senha, mfa });
    } catch (e) {
      if (e instanceof FalhaLoginEseyeError) throw e;
      // Rede de segurança: qualquer falha técnica vira mensagem na tela, nunca "Erro inesperado".
      console.error('[eseye] falha ao conectar', e);
      throw new FalhaLoginEseyeError(`Não foi possível conectar à Eseye: ${String((e as Error)?.message ?? e).split('\n')[0]}`);
    }
    this.meta = { usuarioPortal: usuario, conectadoPor: input.operador, conectadoEm: this.clock.now().toISOString() };
    return this.estado();
  }

  async desconectar(): Promise<void> {
    this.meta = null;
    await this.portal.desconectar();
  }
}
