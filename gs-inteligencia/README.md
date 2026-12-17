# GS Inteligência

Plataforma do **Departamento de Inteligência — Grupo GoldenSat**. Versão v0.2 com quatro módulos:

| Módulo | O que faz |
|---|---|
| **Gerar chamado (PDF)** | Entrada de iscas para análise em bancada. Protocolo de atendimento informado pelo analista (único, `AAAA-NNNNNN`), logo GoldenSat no cabeçalho, prazo de 7 dias úteis (feriados nacionais descontados), identificação automática de modelo/plataforma pelo ID e PDF no padrão do modelo Word. |
| **Status do chip** | Acesso com login, senha e código MFA da Eseye Infinity. Consulta por IMEI, ICCID ou ID (SIM Status, ICCID, Last Connected, Last Data Start/Stop, operadora, suspenso) sem abrir o portal. Envio de SMS com regras de custo: confirmação em duas etapas, justificativa, limite por chip, intervalo mínimo e cota mensal. |
| **Comandos** | Migração Sitallcom/Datora e comandos operacionais Suntech/Queclink. O ID digitado é aplicado nos comandos `;ID;` do modelo reconhecido. |
| **Documentos** | Biblioteca de manuais (treinamento, plataforma, dispositivos, instrução operacional, modelos) com upload, versão por título e download. |

## Rodando no VS Code

Pré-requisito: **Node.js 20.11+** (recomendado 22 LTS).

```bash
npm install                   # usa o Google Chrome já instalado para a Eseye
cp .env.example .env          # Windows (PowerShell): Copy-Item .env.example .env
npm run db:seed               # carrega os 4 documentos de seed/documentos
npm run dev                   # http://localhost:3000
```

Também há configurações prontas em `.vscode/launch.json` ("Dev server" e "Testes") para rodar com F5.

| Script | Para quê |
|---|---|
| `npm run dev` | servidor com recarga automática (tsx watch) |
| `npm test` / `npm run test:watch` | testes (Vitest) — unitários + HTTP |
| `npm run test:e2e` | ponta a ponta do gateway Eseye com o Chrome real contra uma réplica local do portal (inclui o fluxo rodando com `tsx`, igual ao `npm run dev`) |
| `npm run typecheck` | checagem de tipos |
| `npm run build && npm start` | build para produção em `dist/` |
| `npm run db:seed` | carga inicial da biblioteca (idempotente) |
| `npm run eseye:install` | baixa o Chromium do Playwright (só se usar `ESEYE_NAVEGADOR=chromium`) |

O banco é **SQLite** (`storage/gs-inteligencia.db`), criado e migrado sozinho na primeira execução. PDFs enviados ficam em `storage/documentos/`.

## Logo

O logo padrão vem no projeto (`assets/brand/logo-goldensat.png`, extraído do modelo Word) e sai sempre no menu e no cabeçalho do PDF, sobre um bloco preto. Para trocar, coloque `public/img/logo.png` (ou `.jpg`; `.svg` só no menu).

## Eseye Infinity (portal real)

A plataforma usa **sempre o portal real** — não há modo simulado. Na tela **Status do chip** o analista informa login, senha e o código MFA do autenticador; o servidor abre o portal num navegador automatizado (Playwright) e mantém **uma sessão única** (mostrada na tela, com botão Desconectar). Se o portal derrubar a sessão, a tela volta para a conexão preservando a busca. Credenciais não são gravadas.

- **Navegador**: por padrão usa o **Google Chrome instalado** na máquina (`ESEYE_NAVEGADOR=chrome`) — nada a baixar. Sem Chrome: `ESEYE_NAVEGADOR=msedge`, ou `chromium` + `npm run eseye:install`.
- **Primeira vez**: rode com `ESEYE_HEADLESS=false` para ver a janela do navegador fazendo o login e a busca.
- **Busca**: abre a *SIM Search* já filtrada pela URL (`?iccId=…`, confirmado no portal; `?lastImei=…` para IMEI). Se o portal não filtrar pela URL, preenche o campo na aba SIM/DEVICE e aperta Enter.
- **Mapeado no portal (15/12/2026)**: login `#username`; página *SIM Search* com abas `#sim` (campo `#iccId`) e `#device` (campo `#lastImei`); grade Clarity com SIM Status, ICCID, MCC - MNC, MSISDN, Last IMSI, Package ID, Suspended, Last Connected, Last Data Start/Stop.
- **Ainda não visto no portal** (seletores genéricos, cobertos por teste numa réplica): campos das etapas **senha** e **MFA** do login e se o filtro dispara no **Enter** ou num botão. Se o login ou a busca falhar, rode `scripts/eseye-mapear-campos.js` no console da tela correspondente e ajuste `SELETORES` em `PlaywrightEseyeGateway.ts`.
- Datas da grade (`AAAA-MM-DD-HH:mm:ss`) são tratadas como **UTC** e exibidas no horário de Brasília — confirmar comparando com o portal.
- **Se algo falhar**, a tela mostra o motivo (nunca "Erro inesperado") e a etapa onde parou, e salva **print + HTML** da tela do portal em `storage/eseye-diagnostico/` (o nome aparece na mensagem; ficam os 20 mais recentes). Com `ESEYE_HEADLESS=false` você também pode clicar manualmente na janela — a automação percebe e segue.

## SMS (cobrado)

- `SMS_ENVIO_HABILITADO=false` (padrão — mantenha): o fluxo completo funciona (regras, revisão, confirmação, histórico, cota), mas o envio **só é registrado**; nada sai pelo portal.
- Envio real pelo portal ainda **não está implementado** (lança erro de propósito) — mapear o fluxo da Eseye antes.
- Limites (`SMS_LIMITE_DIARIO_POR_CHIP`, `SMS_INTERVALO_MINIMO_MINUTOS`, `SMS_COTA_MENSAL`, `SMS_CUSTO_UNITARIO`) estão com **valores de proposta** — validar com a operação.

## Arquitetura (Clean Architecture)

```
src/
  domain/            regras puras, sem I/O (testadas sem mocks)
    device/          detecção de fabricante/modelo/plataforma pelo ID
    commands/        aplicação do ID e filtros de comandos
    chamados/        Chamado, Protocolo, dias úteis/feriados
    sms/             SmsPolicy (regras de envio)
    chips/, documents/
  application/       casos de uso + ports (interfaces)
  infrastructure/    SQLite, PDFKit, Eseye (Playwright), storage local, catálogo de comandos
  interfaces/http/   Express (rotas finas) + helpers de view
  container.ts       composition root — único lugar que conhece implementações
  server.ts
views/               EJS (server-side), tema preto + amarelo
public/              CSS/JS sem framework
tests/               unit/, integration/ (supertest), e2e/ (Chrome × réplica do portal), fakes/ (Eseye simulada só p/ testes)
docs/SPEC.md         especificação funcional (SDD) com critérios de aceite
```

Regra de dependência: `interfaces → application → domain`; `infrastructure` implementa os ports de `application`. Trocar SQLite por Postgres = novos repositórios em `infrastructure/repositories` + ajuste no `container.ts`.

## Pendências conhecidas (v0.1)

- Autenticação: hoje o usuário vem de `APP_USER_NAME` (trocar por SSO/AD) e não há CSRF nos formulários.
- Eseye: seletores das etapas senha/MFA e colunas da grade a confirmar; envio de SMS real pelo portal não mapeado.
- Sessão Eseye é única no servidor (quem conecta libera o módulo para todos) até existir autenticação por usuário.
- "Desligar o modo emergência" do ST4410/ST8410 está igual ao de ligar no material de instrução — confirmar com o fabricante.
- `Material de Instrução 1` e `2` enviados eram idênticos — só um foi para o seed.
- Feriados municipais/estaduais: usar `FERIADOS_EXTRAS` no `.env`.
