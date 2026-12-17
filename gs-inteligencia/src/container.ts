import fs from 'node:fs';
import path from 'node:path';
import { CreateChamado } from './application/chamados/CreateChamado';
import { ChamadoQueries } from './application/chamados/ChamadoQueries';
import { ConsultChipStatus } from './application/chips/ConsultChipStatus';
import { RequestSms } from './application/chips/RequestSms';
import { SearchCommands } from './application/commands/SearchCommands';
import { DocumentService } from './application/documents/DocumentService';
import { EseyeSessao } from './application/chips/EseyeSessao';
import type { ChipStatusGateway, Clock, PortalSessaoGateway, SmsGateway } from './application/ports';
import type { Env } from './config/env';
import { SmsPolicy } from './domain/sms/SmsPolicy';
import { StaticCommandCatalog } from './infrastructure/catalog/commands';
import { openDatabase, type Db } from './infrastructure/db/database';
import { PlaywrightEseyeGateway } from './infrastructure/eseye/PlaywrightEseyeGateway';
import { EMPRESA_PADRAO, PdfKitChamadoRenderer } from './infrastructure/pdf/PdfKitChamadoRenderer';
import { SqliteChamadoRepository } from './infrastructure/repositories/SqliteChamadoRepository';
import { SqliteDocumentoRepository } from './infrastructure/repositories/SqliteDocumentoRepository';
import { SqliteSmsLogRepository } from './infrastructure/repositories/SqliteSmsLogRepository';
import { LocalFileStorage } from './infrastructure/storage/LocalFileStorage';
import { SystemClock } from './infrastructure/SystemClock';

export const ROOT_DIR = path.resolve(__dirname, '..');

/** Logo padrão, extraído do modelo Word "Entrada de iscas para manutenção" (servido em /brand). */
export const LOGO_PADRAO = path.join(ROOT_DIR, 'assets', 'brand', 'logo-goldensat.png');

/** Logo da tela e do PDF: public/img/logo.(png|svg|jpg) substitui o padrão quando existir (CA-09). */
export function findLogo(): { url: string; arquivo: string } | null {
  for (const nome of ['logo.png', 'logo.svg', 'logo.jpg', 'logo.jpeg']) {
    const arquivo = path.join(ROOT_DIR, 'public', 'img', nome);
    if (fs.existsSync(arquivo)) return { url: `/img/${nome}`, arquivo };
  }
  return fs.existsSync(LOGO_PADRAO) ? { url: '/brand/logo-goldensat.png', arquivo: LOGO_PADRAO } : null;
}

export interface ContainerOverrides {
  db?: Db;
  clock?: Clock;
  eseye?: ChipStatusGateway & SmsGateway & PortalSessaoGateway;
}

/** Composition root: único lugar que conhece as implementações concretas. */
export function buildContainer(env: Env, o: ContainerOverrides = {}) {
  const clock = o.clock ?? new SystemClock();
  const db = o.db ?? openDatabase(path.resolve(ROOT_DIR, env.DATABASE_PATH));
  const storage = new LocalFileStorage(path.resolve(ROOT_DIR, env.STORAGE_DIR));
  const catalogo = new StaticCommandCatalog();

  // Sempre o portal real. (A simulação existe só nos testes, via override.)
  const eseye =
    o.eseye ??
    new PlaywrightEseyeGateway(
      {
        loginUrl: env.ESEYE_URL,
        consultaUrl: env.ESEYE_CONSULTA_URL,
        headless: env.ESEYE_HEADLESS,
        navegador: env.ESEYE_NAVEGADOR,
        timeoutMs: env.ESEYE_TIMEOUT_MS,
        pastaDiagnostico: path.resolve(ROOT_DIR, env.STORAGE_DIR, 'eseye-diagnostico'),
      },
      clock,
    );

  const chamadoRepo = new SqliteChamadoRepository(db);
  const logo = findLogo();
  const pdf = new PdfKitChamadoRenderer({
    ...EMPRESA_PADRAO,
    // PDFKit não desenha SVG: nesse caso o PDF usa o PNG padrão.
    logoPath: logo && !logo.arquivo.endsWith('.svg') ? logo.arquivo : LOGO_PADRAO,
  });
  const policy = new SmsPolicy({
    limiteDiarioPorChip: env.SMS_LIMITE_DIARIO_POR_CHIP,
    intervaloMinimoMinutos: env.SMS_INTERVALO_MINIMO_MINUTOS,
    cotaMensal: env.SMS_COTA_MENSAL,
    alertaCotaPercentual: env.SMS_ALERTA_COTA_PERCENTUAL,
  });

  return {
    env,
    db,
    clock,
    eseye,
    createChamado: new CreateChamado(chamadoRepo, clock, {
      prazoDiasUteis: env.PRAZO_ANALISE_DIAS_UTEIS,
      feriadosExtras: env.FERIADOS_EXTRAS,
    }),
    chamados: new ChamadoQueries(chamadoRepo, pdf),
    eseyeSessao: new EseyeSessao(eseye, clock),
    consultChip: new ConsultChipStatus(eseye),
    sms: new RequestSms(eseye, eseye, new SqliteSmsLogRepository(db), catalogo, policy, clock, {
      envioHabilitado: env.SMS_ENVIO_HABILITADO,
      custoUnitario: env.SMS_CUSTO_UNITARIO,
    }),
    searchCommands: new SearchCommands(catalogo),
    documentos: new DocumentService(new SqliteDocumentoRepository(db), storage, clock),
  };
}

export type Container = ReturnType<typeof buildContainer>;
