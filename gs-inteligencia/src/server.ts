import { loadEnv } from './config/env';
import { buildContainer } from './container';
import { createApp } from './interfaces/http/app';

const env = loadEnv();
const container = buildContainer(env);
const app = createApp(container);

const server = app.listen(env.PORT, () => {
  console.log(`GS Inteligência rodando em http://localhost:${env.PORT}  (Eseye: ${container.eseye.nome})`);
});

async function encerrar() {
  server.close();
  const eseye = container.eseye as { fechar?: () => Promise<void> };
  await eseye.fechar?.();
  container.db.close();
  process.exit(0);
}
process.on('SIGINT', encerrar);
process.on('SIGTERM', encerrar);
