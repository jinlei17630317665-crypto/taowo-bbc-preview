const frame = document.querySelector('.phone-frame');
const sheet = document.getElementById('buyer-dialog');
const viewport = window.visualViewport;

if (frame && sheet) {
  function alignSheet() {
    const rect = frame.getBoundingClientRect();
    const contentTop = rect.top + frame.clientTop;
    const visibleTop = Math.max(contentTop, viewport?.offsetTop ?? 0);
    const viewportBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
    const visibleBottom = Math.min(contentTop + frame.clientHeight, viewportBottom);

    // Native modal dialogs use viewport coordinates even when opened inside another element.
    sheet.style.setProperty('--sheet-left', `${rect.left + frame.clientLeft}px`);
    sheet.style.setProperty('--sheet-width', `${frame.clientWidth}px`);
    sheet.style.setProperty('--sheet-bottom', `${Math.max(0, window.innerHeight - visibleBottom)}px`);
    sheet.style.setProperty('--sheet-height', `${Math.max(0, visibleBottom - visibleTop)}px`);
  }

  new ResizeObserver(alignSheet).observe(frame);
  sheet.addEventListener('beforetoggle', alignSheet);
  window.addEventListener('resize', alignSheet);
  window.addEventListener('scroll', alignSheet, { passive: true });
  viewport?.addEventListener('resize', alignSheet);
  viewport?.addEventListener('scroll', alignSheet);
  alignSheet();
}
