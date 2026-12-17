import 'dotenv/config';
import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => ['1', 'true', 'sim', 'yes'].includes((v ?? '').toLowerCase()));

const schema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_USER_NAME: z.string().default('Analista · Inteligência'),
  DATABASE_PATH: z.string().default('storage/gs-inteligencia.db'),
  STORAGE_DIR: z.string().default('storage'),
  PRAZO_ANALISE_DIAS_UTEIS: z.coerce.number().int().min(0).max(60).default(7),
  FERIADOS_EXTRAS: z
    .string()
    .default('')
    .transform((v) => v.split(',').map((s) => s.trim()).filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s))),
  // Login, senha e MFA são digitados na tela do módulo (CA-16/17) — não vão no .env.
  ESEYE_URL: z.string().url().default('https://infinity.anynetiot.com/auth/login'),
  ESEYE_CONSULTA_URL: z.string().url().default('https://infinity.anynetiot.com/mfe/infinity/connect-manage/select'),
  /** chrome = Google Chrome instalado na máquina (sem download); chromium = navegador baixado pelo Playwright */
  ESEYE_NAVEGADOR: z.enum(['chrome', 'msedge', 'chromium']).default('chrome'),
  ESEYE_TIMEOUT_MS: z.coerce.number().int().min(5000).max(120000).default(30000),
  ESEYE_HEADLESS: z.string().optional().transform((v) => (v ?? 'true').toLowerCase() !== 'false'),
  SMS_ENVIO_HABILITADO: bool,
  SMS_LIMITE_DIARIO_POR_CHIP: z.coerce.number().int().min(0).default(2),
  SMS_INTERVALO_MINIMO_MINUTOS: z.coerce.number().int().min(0).default(30),
  SMS_COTA_MENSAL: z.coerce.number().int().min(0).default(100),
  SMS_ALERTA_COTA_PERCENTUAL: z.coerce.number().int().min(1).max(100).default(80),
  SMS_CUSTO_UNITARIO: z.coerce.number().min(0).default(0),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(overrides: Record<string, string | undefined> = {}): Env {
  const parsed = schema.safeParse({ ...process.env, ...overrides });
  if (!parsed.success) {
    const detalhes = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuração inválida no .env — ${detalhes}`);
  }
  return parsed.data;
}
