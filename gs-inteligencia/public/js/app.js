// GS Inteligência — interações leves (sem framework)
(function () {
  'use strict';

  // Copiar comando
  document.addEventListener('click', async (ev) => {
    const btn = ev.target.closest('[data-copiar]');
    if (!btn) return;
    const alvo = document.querySelector(btn.getAttribute('data-copiar'));
    if (!alvo) return;
    const texto = alvo.textContent.trim();
    const rotulo = btn.querySelector('span');
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      const t = document.createElement('textarea');
      t.value = texto;
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.appendChild(t);
      t.select();
      document.execCommand('copy');
      t.remove();
    }
    btn.dataset.copiado = '1';
    if (rotulo) rotulo.textContent = 'Copiado!';
    setTimeout(() => {
      delete btn.dataset.copiado;
      if (rotulo) rotulo.textContent = 'Copiar';
    }, 1400);
  });

  // Diálogos
  document.addEventListener('click', (ev) => {
    const abrir = ev.target.closest('[data-abrir-dialog]');
    if (abrir) document.querySelector(abrir.getAttribute('data-abrir-dialog'))?.showModal();
    const fechar = ev.target.closest('[data-fechar-dialog]');
    if (fechar) fechar.closest('dialog')?.close();
  });
  document.querySelectorAll('dialog[data-abrir-ao-carregar]').forEach((d) => d.showModal());

  // Filtros que enviam sozinhos (checkbox)
  document.querySelectorAll('form[data-autosubmit] input[type=checkbox]').forEach((el) =>
    el.addEventListener('change', () => el.form.submit()),
  );

  // Identificação automática dos IDs no formulário de chamado
  const campo = document.querySelector('textarea[data-identificar]');
  if (campo) {
    const lista = document.querySelector(campo.dataset.identificar);
    const total = document.getElementById('identificacao-total');
    let timer;
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const atualizar = async () => {
      const r = await fetch('/api/dispositivos/identificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: campo.value }),
      });
      if (!r.ok) return;
      const { dispositivos } = await r.json();
      total.textContent = dispositivos.length ? `${dispositivos.length} isca(s)` : '';
      lista.innerHTML = dispositivos.length
        ? dispositivos
            .map((d) =>
              d.identificado
                ? `<div class="ident-item"><span class="mono">${esc(d.id)}</span><span class="tag tag-ok">${esc(d.fabricante)} · ${esc(d.modeloRotulo)}</span><span class="small muted">${esc(d.plataforma || '')}</span></div>`
                : `<div class="ident-item"><span class="mono">${esc(d.id)}</span><span class="tag tag-danger">Não identificado — conferir</span></div>`,
            )
            .join('')
        : '<span class="small muted">Cole os IDs para ver modelo e plataforma.</span>';
    };
    campo.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(atualizar, 250);
    });
    if (campo.value.trim()) atualizar();
  }
})();
