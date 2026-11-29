/* Fronteira Morta: bloqueio de conveniência da interface do navegador.
 * Não constitui segurança de dados nem substitui validações no servidor. */
(function () {
  'use strict';
  if (window.__fmBrowserUiGuardInstalled) return;
  window.__fmBrowserUiGuardInstalled = true;

  // Não interrompe os listeners de jogo nem os eventos de clique/arraste.
  window.addEventListener('contextmenu', function (event) {
    event.preventDefault();
  }, { capture: true, passive: false });

  window.addEventListener('keydown', function (event) {
    const key = String(event.key || '').toLowerCase();
    const modifier = event.ctrlKey || event.metaKey;
    const blocked = key === 'f12' ||
      (modifier && event.shiftKey && ['i', 'j', 'c'].includes(key)) ||
      (modifier && !event.shiftKey && key === 'u');
    if (blocked) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, { capture: true, passive: false });
})();
