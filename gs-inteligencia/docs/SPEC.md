# SPEC — GS Inteligência v0.1

Status: **v0.2 em implementação** (protocolo manual, logo no PDF, Eseye Infinity com MFA) · Stack: Node.js 20+, TypeScript, Express 5, EJS, SQLite (better-sqlite3), PDFKit, Playwright (opcional), Vitest.

## 1. Objetivo
Centralizar o trabalho operacional do Departamento de Inteligência: abertura de chamados de iscas em PDF, validação de chip na Eseye sem acesso direto ao portal, consulta de comandos e biblioteca de documentos.

## 2. Módulos e critérios de aceite

### 2.1 Gerar chamado (PDF)
- **CA-01** Formulário com empresa (obrigatória, ≥3 caracteres), **protocolo de atendimento (obrigatório)**, data de entrada (padrão: hoje), IDs (1 a 500, um por linha; também aceita `,` e `;`) e observações (opcional, ≤2000).
- **CA-02** IDs duplicados são ignorados; espaços removidos.
- **CA-03** Cada ID é identificado pelo prefixo (tabela 3.1); não identificado é aceito, mas destacado em vermelho na tela e no PDF.
- **CA-04** *(v0.2)* O protocolo é **informado manualmente** pelo analista — o sistema não gera nem reserva números. Formato `AAAA-NNNNNN`; digitação curta é completada com zeros (`2026-265` → `2026-000265`; aceita `-`, `/` ou `.` como separador). Formato inválido é recusado com a mensagem do formato esperado.
- **CA-05** *(v0.2)* Protocolo é único: se já existir, o chamado não é gravado e a mensagem informa a empresa e a data do chamado que já usa o número. O formulário mostra o **último protocolo registrado** como referência (sem preencher o campo).
- **CA-06** Prazo = data de entrada + `PRAZO_ANALISE_DIAS_UTEIS` dias úteis, sem sábados, domingos, feriados nacionais (inclui Sexta-feira Santa e 20/11) e `FERIADOS_EXTRAS`. Ex.: 03/12/2026 + 7 = 14/12/2026.
- **CA-07** PDF A4 com cabeçalho Grupo GoldenSat + endereço, data, faixa "ISCAS PARA ANÁLISE EM BANCADA", quadro (empresa, quantidade, protocolo), relação de iscas (paginada), observações e "PRAZO PARA ANÁLISE – N DIAS ÚTEIS" com a data prevista.
- **CA-08** Lista de chamados com busca por protocolo, empresa ou ID de isca; download do PDF.
- **CA-09** *(v0.2)* O logo GoldenSat sai **sempre** no cabeçalho do PDF, sobre um bloco preto (o texto do logo é branco). Fonte: `assets/brand/logo-goldensat.png` (extraído do modelo Word); `public/img/logo.png|jpg` substitui quando existir.

### 2.2 Status do chip (Eseye)
Portal: **Eseye Infinity** (`https://infinity.anynetiot.com`). Login em etapas: usuário → senha → código MFA (autenticador), pedido a cada login. *(v0.2)* A aplicação usa sempre o portal real (sem modo simulado); a simulação existe só nos testes.

- **CA-16** *(v0.2)* O módulo (consulta e SMS) só abre depois de **conectar à Eseye**: o analista informa login, senha e código MFA (6 dígitos) na tela do módulo. Campos vazios ou MFA fora do formato são recusados sem ir ao portal.
- **CA-17** *(v0.2)* Credenciais **não são gravadas** (banco, log, `.env`) nem devolvidas à tela: após erro, só o login volta preenchido. O portal recusando o login mostra a mensagem do portal (ou "Login recusado pela Eseye").
- **CA-18** *(v0.2)* Sessão única no servidor (o portal é uma sessão; CA-15): a tela mostra usuário Eseye, quem conectou e desde quando, com botão **Desconectar**. Se o portal derrubar a sessão (volta para `/auth/login`), o módulo retorna à tela de conexão com o aviso "sessão expirou" e preserva a busca digitada.
- **CA-19** *(v0.2)* A consulta usa a página `connect-manage/select` **sem filtro de status** (equivale a *SIM State: All*): ICCID → campo `#iccId` (aba **SIM**, botão `#sim`; até 20 dígitos); IMEI ou ID → campo `#lastImei` (aba **DEVICE**, botão `#device`; até 16 dígitos). Os campos ficam ocultos até a aba ser aberta. *(v0.2.3)* Caminho principal: filtro direto na URL (`?iccId=…` / `?lastImei=…` + `_reload`), confirmado para ICCID; o formulário é o plano B quando a grade não vem filtrada.
- **CA-11b** *(v0.2)* O resultado é lido **pelo nome da coluna** da grade *SIM Search* (a ordem não importa; o sufixo de acessibilidade "Use left or right key to resize the column" é ignorado). A grade não tem coluna IMEI: na busca por ICCID vale a linha com ICCID igual; na busca por IMEI/ID só uma linha é aceita (lista com várias = filtro não aplicado → "não encontrado"). SIM Status com "active" → Active; "available" → Available; outro → desconhecido. Chip **suspenso** nunca recebe SMS.
- **CA-10** Busca por IMEI, ICCID ou ID; somente dígitos, mínimo 6, máximo 20 (ICCID) ou 16 (IMEI/ID), limites dos campos do portal. Consultar **nunca** envia SMS.
- **CA-11** *(v0.2)* Exibe SIM Status (Active/Available), ICCID, operadora (MCC - MNC), Last Connected, Last Data Start, Last Data Stop, MSISDN, Last IMSI, Package ID, indicação de **suspenso** e horário da consulta; fabricante/modelo/plataforma quando o ID é reconhecido. Datas do portal (`AAAA-MM-DD-HH:mm:ss`, tratadas como UTC) são exibidas no horário de Brasília.
- **CA-12** ST4410/ST8410 buscados por **ID** não vão à Eseye: aviso para usar o IMEI (via SCUTI).
- **CA-13** Queclink: aviso de que o ICCID vem da Eseye (não aparece na plataforma).
- **CA-14** Passo a passo "isca sem atualização" (em viagem / em bancada), com reset físico conforme fabricante.
- **CA-15** Consultas à Eseye real são serializadas (uma sessão de portal por vez).

### 2.3 SMS (cobrado)
- **CA-20** Fluxo em duas etapas: **Revisar** (mostra comando final, custo, regras) → **Confirmar**. As regras são reavaliadas na confirmação.
- **CA-21** Regras (`SmsPolicy`): chip Active; justificativa ≥10 caracteres; ≤ `SMS_LIMITE_DIARIO_POR_CHIP` por chip/dia; intervalo ≥ `SMS_INTERVALO_MINIMO_MINUTOS` por chip; ≤ `SMS_COTA_MENSAL` no mês; alerta a partir de `SMS_ALERTA_COTA_PERCENTUAL`.
- **CA-22** Só comandos operacionais do modelo detectado podem ser escolhidos; `;ID;` é substituído pelo ID.
- **CA-23** Todo envio é registrado (chip, comando, ação, justificativa, usuário, gateway, referência, simulado, data/hora) e aparece no histórico do chip.
- **CA-24** Com `SMS_ENVIO_HABILITADO=false` nada é enviado: o registro é marcado como simulado.

### 2.4 Comandos
- **CA-30** Abas Migração (12 comandos; filtro Sitallcom/Datora) e Operacionais (26; filtro Suntech/Queclink); busca textual.
- **CA-31** ID informado é aplicado em `;ID;` **somente** nos comandos do modelo reconhecido; nos demais o marcador continua e aparece o aviso "ID não aplicado".
- **CA-32** Opção "Mostrar só comandos deste modelo". Botão copiar.

### 2.5 Documentos
- **CA-40** Upload de PDF, DOCX, XLSX ou PPTX (≤30 MB) com título, categoria e descrição.
- **CA-41** Arquivo idêntico (SHA-256) é recusado; mesmo título gera nova versão.
- **CA-42** Filtro por categoria e busca; abrir no navegador ou baixar.

## 3. Regras de domínio

### 3.1 Identificação pelo ID (Material de Instrução, item 01)
| Padrão | Fabricante | Modelo | Plataforma |
|---|---|---|---|
| 15 dígitos iniciando em 865 | Queclink | GL33 (2G) | Sitallcom |
| 15 dígitos iniciando em 863 | Queclink | GL33CG (4G) | Sitallcom |
| 8 dígitos iniciando em 60 | Queclink | GL33 (2G) | Datora |
| 8 dígitos iniciando em 50 | Queclink | GL33CG (4G) | Datora |
| 1099/1098/1097/1096/0076 | Suntech | ST410 | — |
| 511/807 | Suntech | ST419 | — |
| 20100 | Suntech | ST4410 | — |
| 244000 | Suntech | ST8410 | — |

### 3.2 Pontos a validar com a operação
1. Valores das regras de SMS e custo unitário.
2. Portal Eseye Infinity: confirmar seletores das etapas senha e MFA do login e como a busca dispara (Enter × botão); fuso das datas da grade (assumido UTC); valores possíveis de "Suspended"; fluxo de envio de SMS no portal.
3. Comando "Desligar o modo emergência" ST4410/ST8410 (igual ao de ligar no material).
4. Comando `ReqICCID` do ST410 (vem do manual do fabricante).

## 4. Próximas versões (sugestão)
- Autenticação (SSO/AD) e perfis; CSRF.
- Consulta de chip em lote (até 50 IMEIs) com exportação.
- Status do chamado (em análise → concluído) e laudo de retorno.
- Postgres + deploy padrão (EC2 + nginx), CI com testes.
