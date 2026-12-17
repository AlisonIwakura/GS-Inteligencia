/*
 * Mapeamento do portal Eseye Infinity — SOMENTE LEITURA (não clica, não envia nada).
 * Uso: na aba logada da Eseye, F12 → Console → cole este arquivo inteiro → Enter.
 * O resultado (JSON) vai para a área de transferência; cole de volta no chat.
 * Rode em 3 telas: (1) etapa da SENHA do login, (2) etapa do MFA, (3) connect-manage/select
 * depois de buscar um ICCID ou IMEI real (para a grade ter ao menos uma linha).
 * Não contém nem lê senhas: campos de senha aparecem só com id/name/tipo, sem valor.
 */
(() => {
  const txt = (el) => ((el && (el.innerText || el.textContent)) || '').replace(/\s+/g, ' ').trim();
  const campos = [...document.querySelectorAll('input, select, textarea, button')].map((e) => ({
    tag: e.tagName.toLowerCase(),
    id: e.id || undefined,
    name: e.getAttribute('name') || undefined,
    type: e.getAttribute('type') || undefined,
    formcontrolname: e.getAttribute('formcontrolname') || undefined,
    placeholder: e.getAttribute('placeholder') || undefined,
    autocomplete: e.getAttribute('autocomplete') || undefined,
    maxlength: e.getAttribute('maxlength') || undefined,
    texto: e.tagName === 'BUTTON' ? txt(e) : undefined,
    visivel: !!(e.offsetWidth || e.offsetHeight),
  }));
  const grade = document.querySelector('clr-datagrid, table');
  const cabecalhos = [...document.querySelectorAll('clr-dg-column, table thead th')].map(txt);
  const linhas = [...document.querySelectorAll('clr-dg-row, table tbody tr')].slice(0, 3).map((l) =>
    [...l.querySelectorAll('clr-dg-cell, td')].map(txt),
  );
  const alertas = [...document.querySelectorAll('clr-alert, .alert, [role="alert"], .error')].map(txt).filter(Boolean);
  const r = {
    url: location.pathname + location.search,
    titulo: document.title,
    campos,
    grade: grade ? { tag: grade.tagName.toLowerCase(), cabecalhos, linhasExemplo: linhas, placeholder: txt(document.querySelector('clr-dg-placeholder')) } : null,
    alertas,
  };
  const json = JSON.stringify(r, null, 2);
  try { copy(json); console.log('✔ Copiado para a área de transferência.'); } catch { /* fora do DevTools */ }
  console.log(json);
  return r;
})();
