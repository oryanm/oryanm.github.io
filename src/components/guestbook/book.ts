// What the open guest book does: reads its entries from the worker, turns their pages and signs. Book.astro loads it the
// first time the book opens.
type Entry = { id: number; name: string; message: string; site: string | null; signedAt: string };
type Field = 'name' | 'message' | 'site';

const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let book: { turnTo: (page: number) => void } | undefined;

// Called on every opening. The entries are read on the first.
export function opened(dialog: HTMLElement) {
  book ??= bind(dialog);
  book.turnTo(0);
}

// The worker's answer crosses the network, so take only a list, and only a web address as a link.
function entriesOf(body: unknown): Entry[] {
  const entries = (body as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(entries)) throw new Error('the guest book sent no list of entries');
  return entries as Entry[];
}
function webAddress(site: string | null): URL | null {
  try {
    const url = new URL(site ?? '');
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

function bind(dialog: HTMLElement) {
  const api = dialog.dataset.api!;
  const left = dialog.querySelector<HTMLElement>('.left')!;
  const status = left.querySelector<HTMLElement>('.status')!;
  const list = left.querySelector('ol')!;
  const template = left.querySelector('template')!;
  const turns = left.querySelector<HTMLElement>('.turns')!;
  const prev = turns.querySelector('.prev')!;
  const next = turns.querySelector('.next')!;
  const folio = turns.querySelector('.folio')!;
  const curl = left.querySelector<HTMLElement>('.curl')!;
  const form = dialog.querySelector('form')!;
  const button = form.querySelector('button')!;
  const notes = [...dialog.querySelectorAll<HTMLElement>('.note')];
  const errors = [...form.querySelectorAll<HTMLElement>('.error')];
  const field = (name: string) => form.querySelector<HTMLElement>(`#book-${name}`)!;

  const say = (text: string) => {
    status.textContent = text;
    status.hidden = false;
  };
  const showNote = (id: string) => notes.forEach((n) => (n.hidden = n.id !== id));

  function item(entry: Entry): Node {
    const li = (template.content.cloneNode(true) as DocumentFragment).firstElementChild!;
    li.querySelector('.message')!.textContent = entry.message;
    li.querySelector('.name')!.textContent = entry.name;
    const link = li.querySelector('a')!;
    const site = webAddress(entry.site);
    if (site) {
      link.href = site.href;
      link.textContent = site.host;
    } else link.remove();
    const time = li.querySelector('time')!;
    time.dateTime = entry.signedAt;
    time.textContent = date.format(new Date(entry.signedAt));
    return li;
  }

  // The list is one column as tall as the page, and what does not fit runs on into columns beside it, each a page
  // wide. Turning a page scrolls the list one column over.
  let page = 0;
  const gap = () => parseFloat(getComputedStyle(list).columnGap) || 0;
  const pages = () => Math.max(1, Math.round((list.scrollWidth + gap()) / (list.clientWidth + gap())));
  function turnTo(to: number) {
    const count = pages();
    page = Math.min(Math.max(to, 0), count - 1);
    list.scrollLeft = page * (list.clientWidth + gap());
    turns.hidden = count < 2;
    folio.textContent = `${page + 1} / ${count}`;
    prev.setAttribute('aria-disabled', String(page === 0));
    next.setAttribute('aria-disabled', String(page === count - 1));
  }
  function turn(by: 1 | -1) {
    const from = page;
    turnTo(page + by);
    if (page === from || reduced.matches) return;
    // A sheet sweeps over the page from the corner that was pressed, and leaves the new page behind it.
    const [start, end] = by > 0 ? ['inset(0 0 0 100%)', 'inset(0 100% 0 0)'] : ['inset(0 100% 0 0)', 'inset(0 0 0 100%)'];
    curl.animate([{ clipPath: start }, { clipPath: 'inset(0)' }, { clipPath: end }], { duration: 280, easing: 'steps(7, end)' });
  }
  prev.addEventListener('click', () => turn(-1));
  next.addEventListener('click', () => turn(1));
  // Tab onto a site link on another page turns to that page, rather than let the list scroll off the page's edges.
  list.addEventListener('focusin', (e) => {
    const at = (e.target as Element).getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft;
    turnTo(Math.floor(at / (list.clientWidth + gap())));
  });
  new ResizeObserver(() => turnTo(page)).observe(list);

  // A worker that hangs reads as closed after 10 s, not as turning pages for ever.
  async function load() {
    try {
      const res = await fetch(new URL('/entries', api), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`the guest book answered ${res.status}`);
      const entries = entriesOf(await res.json());
      list.replaceChildren(...entries.map(item));
      if (entries.length) status.hidden = true;
      else say('No one has signed yet. The first line is yours.');
    } catch {
      say('The guest book is closed for now. Come back in a while.');
      // The same worker takes signatures, so put the form away, unless the visitor has started writing.
      if ([...new FormData(form).values()].every((v) => v === '')) form.hidden = true;
    }
    list.removeAttribute('aria-busy');
    turnTo(0);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showNote('');
    errors.forEach((e) => (e.hidden = true));
    form.querySelectorAll('[aria-invalid]').forEach((f) => f.removeAttribute('aria-invalid'));
    button.disabled = true;
    try {
      const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { accept: 'application/json' } });
      if (res.status === 201) {
        form.reset();
        form.hidden = true;
        showNote('signed');
      } else if (res.status === 400) {
        const { errors: wrong } = (await res.json()) as { errors: Partial<Record<Field, string>> };
        for (const [name, text] of Object.entries(wrong)) {
          const error = field(`${name}-error`);
          error.textContent = text;
          error.hidden = false;
          field(name).setAttribute('aria-invalid', 'true');
        }
        form.querySelector<HTMLElement>('[aria-invalid]')?.focus();
      } else if (res.status === 429) showNote('busy');
      else throw new Error(`the guest book answered ${res.status}`);
    } catch {
      showNote('unsent');
    } finally {
      button.disabled = false;
    }
  });

  void load();
  return { turnTo };
}
