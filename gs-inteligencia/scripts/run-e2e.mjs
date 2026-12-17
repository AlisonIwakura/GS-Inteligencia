// Roda o teste de ponta a ponta do gateway Eseye (Windows, macOS e Linux).
import { spawnSync } from 'node:child_process';
const r = spawnSync('npx', ['vitest', 'run', 'tests/e2e', '--testTimeout=60000', '--hookTimeout=60000'], { stdio: 'inherit', shell: true, env: { ...process.env, ESEYE_E2E: '1' } });
process.exit(r.status ?? 1);
