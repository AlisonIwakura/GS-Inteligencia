# CLAUDE.md — GS Inteligência

Contexto para assistentes de código neste repositório.

- Stack: Node.js 20+, TypeScript (CommonJS), Express 5, EJS, SQLite (better-sqlite3), PDFKit, Vitest + supertest.
- Arquitetura limpa: `domain` (puro, sem I/O) ← `application` (casos de uso + ports) ← `infrastructure` (implementações) / `interfaces/http` (rotas finas). Só `src/container.ts` instancia implementações.
- Fluxo: **SDD → TDD**. Toda mudança de regra começa em `docs/SPEC.md` (critério de aceite com id CA-xx), depois teste que falha, depois código.
- Testes: `npm test`. Unitários do domínio sem mocks; casos de uso usam `tests/helpers.ts` (SQLite em memória, `FixedClock`, Eseye simulada de `tests/fakes`). A aplicação não tem modo simulado: `FakeEseyeGateway` nunca vai para `src/`. Gateway real: `npm run test:e2e` (Chrome × réplica em `tests/e2e/portalReplica.ts` — atualize a réplica quando mapear algo novo do portal). Não use relógio real em teste.
- Rotas não têm regra de negócio: validam entrada (zod), chamam caso de uso, renderizam.
- Datas de negócio como `AAAA-MM-DD` (sem fuso). Timestamps em ISO UTC; exibição em America/Sao_Paulo.
- Eseye: credenciais (login/senha/MFA) só trafegam em `EseyeSessao.conectar` → gateway; nunca persistir, logar ou devolver para a view.
- Protocolo do chamado é digitado pelo analista (`Protocolo.informado`); não reintroduzir sequência automática.
- Playwright: código que roda no navegador vai como TEXTO (objeto `JS` em `PlaywrightEseyeGateway.ts`), nunca como função TS em `page.evaluate` — o tsx injeta `__name` e quebra no Chrome.
- SMS é cobrado: nunca relaxe `SmsPolicy` nem chame `SmsGateway.enviar` fora de `RequestSms.confirmar`.
- Textos de interface em português do Brasil.
