import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadEnv } from '../src/config/env';
import { buildContainer } from '../src/container';
import { openDatabase } from '../src/infrastructure/db/database';
import { FakeEseyeGateway } from './fakes/FakeEseyeGateway';
import { FixedClock } from '../src/infrastructure/SystemClock';

export function makeTestContainer(
  overrides: Record<string, string> = {},
  agora = new Date(2026, 11, 11, 17, 46),
  opcoes: { conectarEseye?: boolean } = {},
) {
  const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'gs-int-'));
  const env = loadEnv({
    NODE_ENV: 'test',
    STORAGE_DIR: storage,
    DATABASE_PATH: ':memory:',
    SMS_ENVIO_HABILITADO: 'false',
    SMS_LIMITE_DIARIO_POR_CHIP: '2',
    SMS_INTERVALO_MINIMO_MINUTOS: '30',
    SMS_COTA_MENSAL: '100',
    APP_USER_NAME: 'Teste Inteligência',
    ...overrides,
  });
  const clock = new FixedClock(agora);
  const eseye = new FakeEseyeGateway(clock);
  // Por padrão os testes já começam com a Eseye conectada (sessão simulada).
  if (opcoes.conectarEseye !== false) eseye.conectarSimulado('teste');
  const container = buildContainer(env, { db: openDatabase(':memory:'), clock, eseye });
  return { container, clock, storage, eseye };
}
