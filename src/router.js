export function createRouter(model, draw) {
  history.scrollRestoration = 'manual';
  const pages = [...model.pages, ...model.ready];
  const targets = new Map(pages.map(page => [page.id, page]));
  for (const page of pages) {
    for (const item of page.items || page.questions || []) targets.set(item.id, page);
    if (page.notes?.length) targets.set('notes-' + page.id, page);
  }

  function show(restore = false) {
    const id = location.hash.slice(1) || model.start;
    const page = targets.get(id);
    const saved = restore && history.state;
    const target = page && page.id !== id ? id : null;
    draw(page, target, saved?.filters);
    const heading = document.querySelector('main h1');
    document.title = (target ? target + ' | ' : '') + heading.textContent + ' | RFI';
    const focus = document.getElementById(saved?.focus) || document.getElementById(target) || heading;
    focus.tabIndex = -1;
    focus.focus({ preventScroll: true });
    if (saved?.scroll !== undefined) window.scrollTo(0, saved.scroll);
    else if (target) focus.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
  }

  function navigate(id, focus) {
    history.replaceState({ ...history.state, scroll: window.scrollY, focus }, '');
    history.pushState({ from: location.hash.slice(1) || model.start, filters: history.state?.filters }, '', '#' + id);
    show();
  }

  document.addEventListener('click', event => {
    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor || event.defaultPrevented || event.button || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    document.querySelector('dialog[open]')?.close();
    if (anchor.dataset.return && history.state?.from === anchor.dataset.return) {
      history.back();
      return;
    }
    navigate(anchor.hash.slice(1), anchor.id);
  });
  window.addEventListener('popstate', () => show(true));

  return {
    show, navigate,
    remember(filters) {
      history.replaceState({ ...history.state, filters }, '');
    }
  };
}
