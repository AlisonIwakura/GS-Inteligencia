import fs from 'node:fs';
import path from 'node:path';
import {
  EseyeDesconectadaError,
  FalhaConsultaEseyeError,
  FalhaLoginEseyeError,
} from '../../application/chips/EseyeSessao';
import type { ChipStatusGateway, Clock, EseyeCredenciais, PortalSessaoGateway, SmsGateway } from '../../application/ports';
import type { ChipStatus, TipoBusca } from '../../domain/chips/ChipStatus';
import { escolherLinha, lerLinha } from './resultadoEseye';

/**
 * Automação do portal Eseye Infinity com Playwright — único modo da aplicação.
 *
 * Login em etapas (https://infinity.anynetiot.com/auth/login):
 *   1. #username → botão Login (desabilitado até digitar)      (confirmado)
 *   2. senha     → botão da etapa                              (seletor genérico)
 *   3. MFA code  → botão "Login" (não é o submit do form)       (confirmado em 15/12: o clique em
 *      button[type=submit] travava; agora o botão é buscado VISÍVEL e HABILITADO dentro do form da etapa)
 * Consulta — página "SIM Search" (connect-manage/select, sem filtro de status = SIM State: All):
 *   ICCID → aba #sim → #iccId (maxlength 20) · IMEI/ID → aba #device → #lastImei (maxlength 16)  (confirmados)
 *
 * Credenciais chegam a cada login pela tela do módulo e não ficam guardadas aqui (CA-17).
 * Em falha, salva print + HTML da tela em `pastaDiagnostico` (sem valores digitados).
 */
export const SELETORES = {
  login: {
    usuario: '#username',
    senha: 'input[type="password"]',
    mfa: [
      'input[autocomplete="one-time-code"]',
      'input[formcontrolname*="code" i]',
      'input[formcontrolname*="mfa" i]',
      'input[formcontrolname*="otp" i]',
      'input[formcontrolname*="token" i]',
      'input[name*="code" i]',
      'input[id*="code" i]',
      'input[id*="mfa" i]',
      'input[id*="otp" i]',
    ].join(', '),
    /** Texto dos botões que avançam uma etapa do login */
    textoBotao: /^\s*(log\s*in|login|sign\s*in|next|continue|verify|submit|confirm|entrar|continuar|verificar|confirmar|acessar)\s*$/i,
    erro: 'clr-alert .alert-text, .alert-danger, .error, [role="alert"], .clr-subtext.error',
  },
  busca: {
    abaSim: 'button#sim',
    abaDevice: 'button#device',
    iccid: '#iccId',
    imei: '#lastImei',
    /** Botão de aplicar o filtro, se existir (fallback do Enter) */
    aplicar: 'button:visible:text-matches("^\\s*(search|apply|filter|go)\\s*$", "i")',
  },
  grade: {
    cabecalho: 'clr-datagrid clr-dg-column',
    linha: 'clr-datagrid clr-dg-row',
    celula: 'clr-dg-cell',
    /** Existe sempre; só tem texto quando a busca não encontrou nada (confirmado: vazio com linhas) */
    vazio: 'clr-datagrid clr-dg-placeholder',
    /** Indicador de carregamento do Clarity datagrid */
    carregando: 'clr-datagrid .datagrid-spinner, clr-datagrid clr-spinner',
  },
};

export interface OpcoesEseye {
  loginUrl: string;
  consultaUrl: string;
  headless: boolean;
  navegador: 'chrome' | 'msedge' | 'chromium';
  timeoutMs: number;
  /** Pasta onde salvar print + HTML quando algo falhar (opcional) */
  pastaDiagnostico?: string;
}

type PlaywrightModule = typeof import('playwright');
type Browser = Awaited<ReturnType<PlaywrightModule['chromium']['launch']>>;
type Page = Awaited<ReturnType<Browser['newPage']>>;
type Locator = ReturnType<Page['locator']>;

/**
 * Código que roda DENTRO do Chrome vai como texto, nunca como função TypeScript:
 * o tsx (npm run dev) injeta um helper `__name` nas funções, que não existe no navegador
 * ("__name is not defined", 15/12/2026). Variáveis com `var` e funções anônimas de propósito.
 */
const JS = {
  /** Textos dos elementos visíveis que casam com o seletor */
  textosVisiveis: `function (seletor) {
    return Array.prototype.slice.call(document.querySelectorAll(seletor))
      .filter(function (e) { return e.offsetWidth > 0 || e.offsetHeight > 0; })
      .map(function (e) { return e.innerText || e.textContent || ''; });
  }`,
  /** Estado da grade: linhas, primeira linha, carregando, texto de "sem resultado" */
  estadoGrade: `function (sel) {
    var linhas = document.querySelectorAll(sel.linha);
    var carregando = Array.prototype.slice.call(document.querySelectorAll(sel.carregando))
      .some(function (e) { return e.offsetWidth > 0 || e.offsetHeight > 0; });
    var vazio = document.querySelector(sel.vazio);
    var vazioVisivel = vazio && (vazio.offsetWidth > 0 || vazio.offsetHeight > 0);
    return {
      assinatura: linhas.length + '|' + (linhas[0] ? linhas[0].innerText : ''),
      linhas: linhas.length,
      carregando: carregando,
      // Só conta "sem resultado" com o aviso VISÍVEL e nenhuma linha na grade.
      semResultado: linhas.length === 0 && vazioVisivel ? (vazio.innerText || '').trim() : ''
    };
  }`,
  /** Cabeçalhos e células da grade */
  lerGrade: `function (sel) {
    var texto = function (el) { return el.innerText || el.textContent || ''; };
    return {
      cabecalhos: Array.prototype.slice.call(document.querySelectorAll(sel.cabecalho)).map(texto),
      linhas: Array.prototype.slice.call(document.querySelectorAll(sel.linha)).map(function (l) {
        return Array.prototype.slice.call(l.querySelectorAll(sel.celula)).map(texto);
      })
    };
  }`,
};

/** Executa um dos scripts de `JS` no navegador com um argumento serializável. */
function noNavegador<T>(page: Page, script: string, arg: unknown): Promise<T> {
  return page.evaluate(`(${script})(${JSON.stringify(arg)})`) as Promise<T>;
}

interface EstadoGrade {
  assinatura: string;
  linhas: number;
  carregando: boolean;
  semResultado: string;
}

const primeiraLinha = (e: unknown) => String((e as Error)?.message ?? e).split('\n')[0].replace(/\s+/g, ' ').trim();

const naTelaDeLogin = (url: string) => /\/auth\//.test(new URL(url).pathname);

/** Indicadores de carregamento que o portal mostra em elementos de alerta — não são erro. */
const CARREGANDO = /^(loading|carregando|cargando|please wait|aguarde|wait)\b|^[.…\s]*$/i;

/** Primeira mensagem que é erro de verdade (ignora vazios e "Loading..."). */
export function mensagemDeErroReal(textos: string[]): string | null {
  for (const t of textos) {
    const v = (t ?? '').replace(/\s+/g, ' ').trim();
    if (v && !CARREGANDO.test(v)) return v;
  }
  return null;
}

export class PlaywrightEseyeGateway implements ChipStatusGateway, SmsGateway, PortalSessaoGateway {
  readonly nome = 'eseye-playwright';
  private browser: Browser | null = null;
  private page: Page | null = null;
  private usuario: string | null = null;
  /** Uma operação por vez: o portal é uma única sessão (CA-15). */
  private fila: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly opcoes: OpcoesEseye,
    private readonly clock: Clock,
  ) {}

  conectado(): boolean {
    return this.usuario !== null && this.page !== null && !this.page.isClosed() && !naTelaDeLogin(this.page.url());
  }

  usuarioConectado(): string | null {
    return this.conectado() ? this.usuario : null;
  }

  conectar(cred: EseyeCredenciais): Promise<void> {
    return this.enfileirar(() => this.login(cred));
  }

  desconectar(): Promise<void> {
    return this.enfileirar(() => this.fechar());
  }

  consultar(tipo: TipoBusca, valor: string): Promise<ChipStatus | null> {
    return this.enfileirar(() => this.consultarAgora(tipo, valor));
  }

  async enviar(): Promise<{ referencia: string }> {
    // Envio de SMS pelo portal ainda não mapeado. Mantido desligado de propósito (SMS é cobrado).
    throw new Error('Envio de SMS pela Eseye ainda não implementado — mapear o fluxo do portal primeiro.');
  }

  async fechar(): Promise<void> {
    this.usuario = null;
    this.page = null;
    const b = this.browser;
    this.browser = null;
    await b?.close().catch(() => undefined);
  }

  private enfileirar<T>(fn: () => Promise<T>): Promise<T> {
    const tarefa = this.fila.then(fn);
    this.fila = tarefa.catch(() => undefined);
    return tarefa;
  }

  private async novaPagina(): Promise<Page> {
    let pw: PlaywrightModule;
    try {
      pw = await import('playwright');
    } catch {
      throw new Error('Playwright não instalado. Rode: npm install');
    }
    await this.fechar();
    const channel = this.opcoes.navegador === 'chromium' ? undefined : this.opcoes.navegador;
    try {
      this.browser = await pw.chromium.launch({ headless: this.opcoes.headless, channel });
    } catch (e) {
      throw new Error(
        channel
          ? `Não encontrei o navegador "${channel}" instalado. Instale o Google Chrome ou use ESEYE_NAVEGADOR=chromium e rode npm run eseye:install. (${(e as Error).message.split('\n')[0]})`
          : `Chromium do Playwright não instalado. Rode: npm run eseye:install. (${(e as Error).message.split('\n')[0]})`,
      );
    }
    const ctx = await this.browser.newContext({ locale: 'en-US' });
    // Seguro extra contra o helper do tsx (ver JS acima).
    await ctx.addInitScript('globalThis.__name = globalThis.__name || function (f) { return f; };');
    const page = await ctx.newPage();
    page.setDefaultTimeout(this.opcoes.timeoutMs);
    return page;
  }

  /** Textos dos elementos de alerta visíveis na página. */
  private async alertasVisiveis(page: Page): Promise<string[]> {
    return noNavegador<string[]>(page, JS.textosVisiveis, SELETORES.login.erro).catch(() => [] as string[]);
  }

  /**
   * Espera até `pronto()` OU até o portal mostrar um erro de verdade (que vira FalhaLoginEseyeError).
   * Verifica a cada 250 ms; "Loading..." e afins são ignorados.
   */
  private async aguardar(page: Page, pronto: () => Promise<boolean>, oQue: string): Promise<void> {
    const limite = Date.now() + this.opcoes.timeoutMs;
    while (Date.now() < limite) {
      if (await pronto().catch(() => false)) return;
      const erro = mensagemDeErroReal(await this.alertasVisiveis(page));
      if (erro) throw new FalhaLoginEseyeError(erro);
      await page.waitForTimeout(250);
    }
    throw new FalhaLoginEseyeError(`A Eseye não ${oQue} a tempo (${Math.round(this.opcoes.timeoutMs / 1000)} s).`);
  }

  private proximaEtapa(page: Page, seletor: string, etapa: string): Promise<void> {
    return this.aguardar(page, () => page.locator(seletor).first().isVisible(), `mostrou a etapa de ${etapa}`);
  }

  /** Preenche o campo da etapa. MFA em 6 caixinhas (maxlength=1) é digitado dígito a dígito. */
  private async preencher(campos: Locator, valor: string): Promise<void> {
    const n = await campos.count();
    if (n >= valor.length && n > 1 && (await campos.first().getAttribute('maxlength')) === '1') {
      for (let i = 0; i < valor.length; i++) await campos.nth(i).fill(valor[i]);
      return;
    }
    await campos.first().fill(valor);
  }

  /**
   * Avança a etapa do login: clica o botão VISÍVEL e HABILITADO do próprio formulário do campo
   * (preferindo textos como Login/Next/Verify); se não houver, aperta Enter no campo.
   * Não usa button[type=submit]: na etapa MFA do portal isso travava (botão oculto/desabilitado).
   */
  private async avancar(page: Page, campo: Locator): Promise<void> {
    const form = campo.locator('xpath=ancestor::form[1]');
    const escopo = (await form.count()) > 0 ? form : page.locator('body');
    const visiveis = escopo.locator('button:visible, input[type="submit"]:visible');
    const preferidos = visiveis.filter({ hasText: SELETORES.login.textoBotao });
    const botao = (await preferidos.count()) > 0 ? preferidos.first() : visiveis.last();

    if ((await botao.count()) > 0) {
      const limite = Date.now() + 5_000; // Angular habilita o botão logo após o input
      while (Date.now() < limite && !(await botao.isEnabled().catch(() => false))) await page.waitForTimeout(150);
      if (await botao.isEnabled().catch(() => false)) {
        await botao.click({ timeout: 5_000 });
        return;
      }
    }
    await campo.press('Enter');
  }

  /** Salva print + HTML da tela atual para diagnóstico. Devolve o nome base dos arquivos. */
  private async salvarDiagnostico(page: Page | null, etapa: string): Promise<string | null> {
    const pasta = this.opcoes.pastaDiagnostico;
    if (!pasta || !page || page.isClosed()) return null;
    try {
      fs.mkdirSync(pasta, { recursive: true });
      const carimbo = this.clock.now().toISOString().replace(/[:.]/g, '-');
      const base = `${carimbo}-${etapa.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
      await page.screenshot({ path: path.join(pasta, `${base}.png`), fullPage: true }).catch(() => undefined);
      const html = await page.content().catch(() => '');
      fs.writeFileSync(path.join(pasta, `${base}.html`), `<!-- ${page.url()} -->\n${html}`);
      // Mantém só os 20 diagnósticos mais recentes
      const arquivos = fs.readdirSync(pasta).filter((a) => /\.(png|html)$/.test(a)).sort();
      for (const a of arquivos.slice(0, Math.max(0, arquivos.length - 40))) fs.rmSync(path.join(pasta, a), { force: true });
      return base;
    } catch {
      return null;
    }
  }

  private async login(cred: EseyeCredenciais): Promise<void> {
    const page = await this.novaPagina();
    const s = SELETORES.login;
    let etapa = 'abertura do portal';
    try {
      await page.goto(this.opcoes.loginUrl, { waitUntil: 'domcontentloaded' });

      etapa = 'usuário';
      await this.proximaEtapa(page, s.usuario, etapa);
      await this.preencher(page.locator(s.usuario), cred.usuario);
      await this.avancar(page, page.locator(s.usuario).first());

      etapa = 'senha';
      await this.proximaEtapa(page, s.senha, etapa);
      await this.preencher(page.locator(`${s.senha} >> visible=true`), cred.senha);
      await this.avancar(page, page.locator(`${s.senha} >> visible=true`).first());

      etapa = 'código MFA';
      await this.proximaEtapa(page, s.mfa, etapa);
      const mfa = page.locator(`${s.mfa} >> visible=true`);
      await this.preencher(mfa, cred.mfa);
      await this.avancar(page, mfa.first());

      etapa = 'entrada no portal';
      // Entrou quando a URL sai de /auth/ (o "Loading..." do portal no meio do caminho é ignorado).
      await this.aguardar(page, async () => !naTelaDeLogin(page.url()), 'concluiu o login');
      this.page = page;
      this.usuario = cred.usuario;
    } catch (e) {
      const diag = await this.salvarDiagnostico(page, `login-${etapa}`);
      await this.fechar();
      const sufixo = diag ? ` [diagnóstico: ${diag}]` : '';
      if (e instanceof FalhaLoginEseyeError) throw new FalhaLoginEseyeError(`${e.message}${sufixo}`);
      console.error(`[eseye] falha na automação do login (etapa: ${etapa})`, e);
      throw new FalhaLoginEseyeError(`A automação do login parou na etapa de ${etapa}: ${primeiraLinha(e)}${sufixo}`);
    }
  }

  private async consultarAgora(tipo: TipoBusca, valor: string): Promise<ChipStatus | null> {
    try {
      return await this.buscar(tipo, valor);
    } catch (e) {
      if (e instanceof EseyeDesconectadaError) {
        if (e.expirou) await this.fechar();
        throw e;
      }
      const diag = await this.salvarDiagnostico(this.page, `busca-${tipo}`);
      console.error(`[eseye] falha na busca por ${tipo}`, e);
      throw new FalhaConsultaEseyeError(
        `A busca por ${tipo} na Eseye falhou: ${primeiraLinha(e)}${diag ? ` [diagnóstico: ${diag}]` : ''}`,
      );
    }
  }

  /**
   * Espera a grade ficar PRONTA e ESTÁVEL: sem spinner, com linhas ou aviso de "sem resultado",
   * e sem mudar por 1 s (com linhas) ou 3 s (vazia). Ao abrir, o portal mostra a grade vazia com
   * "sem resultado" por um instante antes dos dados chegarem (15/12/2026) — por isso a estabilidade.
   * Com `antes`, exige também que a grade tenha mudado em relação a esse estado (ou ficado vazia).
   */
  private async aguardarGrade(page: Page, antes?: string, timeoutMs = 20_000): Promise<EstadoGrade> {
    const limite = Date.now() + timeoutMs;
    let estado: EstadoGrade = { assinatura: '', linhas: 0, carregando: true, semResultado: '' };
    let chaveAnterior = '';
    let desde = Date.now();
    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
    while (Date.now() < limite) {
      // O portal pode redirecionar para o login no meio da leitura (sessão expirada).
      if (naTelaDeLogin(page.url())) throw new EseyeDesconectadaError(true);
      const lido = await noNavegador<EstadoGrade>(page, JS.estadoGrade, SELETORES.grade).catch(() => null);
      if (lido) {
        const chave = JSON.stringify(lido);
        if (chave !== chaveAnterior) {
          chaveAnterior = chave;
          desde = Date.now();
        }
        estado = lido;
        const pronto = !lido.carregando && (lido.linhas > 0 || lido.semResultado.length > 0);
        const mudou = antes === undefined || lido.assinatura !== antes || lido.semResultado.length > 0;
        const estavelPor = Date.now() - desde;
        if (pronto && mudou && estavelPor >= (lido.linhas > 0 ? 1_000 : 3_000)) return lido;
      }
      await page.waitForTimeout(200);
    }
    if (naTelaDeLogin(page.url())) throw new EseyeDesconectadaError(true);
    return estado;
  }

  private async lerResultado(page: Page, tipo: TipoBusca, valor: string): Promise<ChipStatus | null> {
    const dados = await noNavegador<{ cabecalhos: string[]; linhas: string[][] }>(page, JS.lerGrade, SELETORES.grade);
    const agora = this.clock.now().toISOString();
    const linhas = dados.linhas.filter((l) => l.length).map((l) => lerLinha(dados.cabecalhos, l, agora));
    const chip = escolherLinha(linhas, tipo, valor);
    // A grade não tem coluna IMEI: guarda o IMEI buscado.
    return chip && tipo !== 'ICCID' ? { ...chip, imei: valor } : chip;
  }

  private async buscar(tipo: TipoBusca, valor: string): Promise<ChipStatus | null> {
    const page = this.page;
    if (!page || !this.usuario) throw new EseyeDesconectadaError();
    const b = SELETORES.busca;
    const campoUrl = tipo === 'ICCID' ? 'iccId' : 'lastImei';

    // Caminho 1 (confirmado em 15/12 para ICCID): filtro direto na URL — ?iccId=...&_reload=...
    const url = new URL(this.opcoes.consultaUrl);
    url.searchParams.set(campoUrl, valor);
    url.searchParams.set('_reload', String(Date.now()));
    await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
    if (naTelaDeLogin(page.url())) throw new EseyeDesconectadaError(true);
    const estado = await this.aguardarGrade(page);
    const pelaUrl = await this.lerResultado(page, tipo, valor);
    if (pelaUrl) return pelaUrl;

    // Caminho 2 (plano B, e confirmação de "não encontrado"): preenche o campo na aba SIM/DEVICE
    // e aciona Search. Só depois disso a resposta pode ser "não encontrado".
    const antes = estado.assinatura;
    const [abaAlvo, campo] = tipo === 'ICCID' ? [b.abaSim, b.iccid] : [b.abaDevice, b.imei];
    if (!(await page.locator(campo).isVisible())) await page.click(abaAlvo);
    await page.locator(campo).waitFor({ state: 'visible' });
    await page.fill(campo, valor);
    // Botão "Search" visível no painel (confirmado no print de 15/12); sem ele, Enter no campo.
    const aplicar = page.locator(b.aplicar).first();
    if (await aplicar.isVisible().catch(() => false)) await aplicar.click();
    else await page.press(campo, 'Enter');
    // Se a grade já estava filtrada pela URL, ela não muda: aceita o estado estável igual ao anterior.
    const depois = await this.aguardarGrade(page, estado.semResultado ? undefined : antes, 20_000);
    if (depois.semResultado) return null;
    // Se a grade não mudou, escolherLinha recusa a lista sem filtro (nunca devolve o chip errado).
    return this.lerResultado(page, tipo, valor);
  }
}
