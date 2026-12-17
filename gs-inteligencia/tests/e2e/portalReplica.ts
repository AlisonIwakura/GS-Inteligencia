import express from 'express';
import type { AddressInfo } from 'node:net';

/**
 * Réplica mínima do portal Eseye Infinity para o teste de ponta a ponta do gateway.
 * Reproduz o que foi levantado no portal real em 15/12/2026: login em etapas (usuário → senha → MFA),
 * página "SIM Search" com abas #sim/#device que revelam #iccId/#lastImei, e Clarity datagrid
 * com cabeçalhos contendo o texto de acessibilidade.
 */
const A11Y = '<span class="sr">Use left or right key to resize the column</span>';
const COLS = ['ICCID', 'Last IMSI', 'MCC - MNC', 'Presentation MSISDN', 'SIM Status', 'Package ID', 'APN',
  'Total usage (Month)', 'Suspended', 'Last Connected', 'Last Data Start', 'Last Data Stop', ''];
const SIMS = [
  { imei: '', cells: ['8944538523011986182', '204046701405602', '724 - 03', '44745256625602', 'Available', '11467', '', '', '', '', '2018-06-22-22:06:11', '2018-06-22-22:11:22', ''] },
  { imei: '865901060826115', cells: ['8944538523011986257', '724170020183084', '724 - 04', '44745256625609', 'Active', '11467', 'eseye.com', '', 'No', '2026-12-15-12:40:00', '2026-12-15-12:41:10', '2026-12-15-12:45:30', ''] },
  { imei: '865901060826117', cells: ['8944538523011986299', '724170020183099', '724 - 03', '44745256625699', 'Active', '11467', '', '', 'Yes', '', '', '', ''] },
];

const LOGIN = `<!doctype html><title>Login</title><body><div id="app"></div><script>
const app = document.getElementById('app');
// Como no portal real: um indicador "Loading..." (role=alert) aparece entre as etapas e antes de entrar.
const loading = () => app.insertAdjacentHTML('afterbegin', '<div class="alert alert-info" role="alert">Loading...</div>');
// Botão "Login" desabilitado até o campo ter valor (confirmado no portal real na etapa 1).
const etapa = (html, onSubmit) => { app.innerHTML = '<form>' + html + '<button type="submit" disabled>Login</button></form>';
  const f = app.querySelector('form'), b = f.querySelector('button'), i = f.querySelector('input');
  i.addEventListener('input', () => { b.disabled = !i.value; });
  f.onsubmit = (e) => { e.preventDefault(); loading(); setTimeout(onSubmit, 700); }; };
// Etapa MFA no pior caso (reproduz o erro de 15/12): um submit oculto que sobrou no DOM vem PRIMEIRO,
// o botão visível "Login" é type=button, só habilita com 6 dígitos e Enter no campo não faz nada.
const etapaMfa = (onLogin) => {
  app.innerHTML = '<form><button type="submit" style="display:none">Next</button><input formcontrolname="code" autocomplete="one-time-code" maxlength="6"><button type="button" class="btn btn-primary" disabled>Login</button></form>';
  const f = app.querySelector('form'), i = f.querySelector('input'), b = f.querySelector('button.btn-primary');
  f.onsubmit = (e) => e.preventDefault();
  i.addEventListener('input', () => { b.disabled = !/^\\d{6}$/.test(i.value); });
  b.onclick = () => { loading(); setTimeout(() => onLogin(i.value), 700); }; };
etapa('<input id="username" name="username" formcontrolname="username"><select><option>English</option></select>', () =>
  etapa('<input type="password" formcontrolname="password">', () =>
    etapaMfa((code) => {
      if (code === '000000') { app.querySelector('[role=alert]')?.remove(); app.insertAdjacentHTML('afterbegin', '<clr-alert><span class="alert-text">Invalid MFA code</span></clr-alert>'); return; }
      loading();
      fetch('/api/login', { method: 'POST' }).then(() => setTimeout(() => { location.href = '/mfe/infinity/connect-manage/select'; }, 1200));
    })));
</script>`;

const SELECT = (filtroPelaUrl: boolean) => `<!doctype html><title>SIM Search</title><style>.oculto{display:none}.sr{position:absolute;left:-9999px}</style><body>
<button id="package" type="button">PACKAGE</button><button id="sim" type="button">SIM</button><button id="device" type="button">DEVICE</button>
<div id="painel-sim" class="oculto"><input id="iccId" formcontrolname="iccId" maxlength="20" placeholder="ICCID"></div>
<div id="painel-device" class="oculto"><input id="lastImei" formcontrolname="lastImei" maxlength="16" placeholder="IMEI"></div>
<button type="button" id="buscar" class="btn btn-primary">Search</button>
<clr-datagrid><div>${COLS.map((c) => `<clr-dg-column>${c} ${A11Y}</clr-dg-column>`).join('')}</div><div id="linhas"></div></clr-datagrid>
<script>
const SIMS = ${JSON.stringify(SIMS)};
fetch('/api/sessao').then((r) => { if (r.status === 401) location.href = '/auth/login'; });
// Como no portal real: o clr-dg-placeholder existe sempre (vazio quando há linhas) e um spinner aparece enquanto filtra.
const render = (lista) => { document.getElementById('linhas').innerHTML =
  lista.map((s) => '<clr-dg-row><input type="checkbox">' + s.cells.map((c) => '<clr-dg-cell>' + c + '</clr-dg-cell>').join('') + '</clr-dg-row>').join('')
  + '<clr-dg-placeholder>' + (lista.length ? '' : 'No SIMs found') + '</clr-dg-placeholder>'; };
// Como no portal real (confirmado p/ ICCID em 15/12): filtro direto na URL (?iccId=...&_reload=...).
const q = new URLSearchParams(location.search);
const porUrl = ${filtroPelaUrl} && (q.get('iccId') || q.get('lastImei'));
// Como no portal real (15/12): ao abrir, a grade aparece VAZIA com aviso de "sem resultado" (sem spinner)
// e só ~1,5 s depois os dados chegam da API.
render([]);
setTimeout(() => render(porUrl ? SIMS.filter((s) => (q.get('iccId') ? s.cells[0].includes(q.get('iccId')) : s.imei.includes(q.get('lastImei')))) : SIMS), 1500);
const abrir = (id) => { document.getElementById('painel-sim').classList.add('oculto'); document.getElementById('painel-device').classList.add('oculto'); document.getElementById(id).classList.remove('oculto'); };
document.getElementById('sim').onclick = () => abrir('painel-sim');
document.getElementById('device').onclick = () => abrir('painel-device');
// Como no portal real (print de 15/12): o filtro é aplicado pelo botão "Search"; Enter não faz nada.
document.getElementById('buscar').onclick = () => {
  const iccid = document.getElementById('painel-sim').classList.contains('oculto') ? '' : document.getElementById('iccId').value;
  const imei = document.getElementById('painel-device').classList.contains('oculto') ? '' : document.getElementById('lastImei').value;
  document.querySelector('clr-datagrid').insertAdjacentHTML('afterbegin', '<div class="datagrid-spinner"><clr-spinner>Loading</clr-spinner></div>');
  setTimeout(() => { document.querySelector('.datagrid-spinner')?.remove();
    render(SIMS.filter((s) => (iccid ? s.cells[0].includes(iccid) : imei ? s.imei.includes(imei) : true))); }, 900);
};
</script>`;

export async function subirReplica(opcoes: { filtroPelaUrl?: boolean } = {}) {
  const filtroPelaUrl = opcoes.filtroPelaUrl ?? true;
  let logado = false;
  const app = express();
  app.get('/auth/login', (_q, r) => r.type('html').send(LOGIN));
  app.post('/api/login', (_q, r) => { logado = true; r.json({ ok: true }); });
  app.get('/api/sessao', (_q, r) => r.status(logado ? 200 : 401).json({ logado }));
  app.get('/mfe/infinity/connect-manage/select', (_q, r) => r.type('html').send(SELECT(filtroPelaUrl)));
  const server = await new Promise<import('node:http').Server>((ok) => { const s = app.listen(0, () => ok(s)); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    loginUrl: `${base}/auth/login`,
    consultaUrl: `${base}/mfe/infinity/connect-manage/select`,
    expirar: () => { logado = false; },
    fechar: () => new Promise<void>((ok) => server.close(() => ok())),
  };
}
