import { untouched } from './draft';

type Entry = { id: number; name: string; message: string; signedAt: string };
type Field = 'name' | 'message';
const FETCH_TIMEOUT_MS = 10_000;

const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let book: ReturnType<typeof bind> | undefined;

// The worker lets a browser keep the entries for a minute, so reading them on each open costs little.
export function opened(dialog: HTMLElement) {
  book ??= bind(dialog);
  book.turnTo(0);
  void book.load();
}

function entriesOf(body: unknown): Entry[] {
  const entries = (body as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(entries)) throw new Error('the guest book sent no list of entries');
  return entries as Entry[];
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
    const time = li.querySelector('time')!;
    time.dateTime = entry.signedAt;
    time.textContent = date.format(new Date(entry.signedAt));
    return li;
  }

  let page = 0;
  const gap = () => parseFloat(getComputedStyle(list).columnGap) || 0;
  const overflowColumns = () => Math.max(1, Math.round((list.scrollWidth + gap()) / (list.clientWidth + gap())));
  function turnTo(to: number) {
    const count = overflowColumns();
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
    const [start, end] = by > 0 ? ['inset(0 0 0 100%)', 'inset(0 100% 0 0)'] : ['inset(0 100% 0 0)', 'inset(0 0 0 100%)'];
    curl.animate([{ clipPath: start }, { clipPath: 'inset(0)' }, { clipPath: end }], { duration: 280, easing: 'steps(7, end)' });
  }
  prev.addEventListener('click', () => turn(-1));
  next.addEventListener('click', () => turn(1));
  new ResizeObserver(() => turnTo(page)).observe(list);

  async function read() {
    const res = await fetch(new URL('/entries', api), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`the guest book answered ${res.status}`);
    return entriesOf(await res.json()).map(item);
  }

  let reads = 0;
  let closedByFailedRead = false;
  async function load() {
    const run = ++reads;
    const items = await read().catch(() => null);
    if (run !== reads) return;
    if (items) {
      list.replaceChildren(...items);
      if (items.length) status.hidden = true;
      else say('No one has signed yet. The first line is yours.');
      if (closedByFailedRead) {
        form.hidden = false;
        closedByFailedRead = false;
      }
    } else {
      say('The guest book is closed for now. Come back in a while.');
      if (untouched(form) && !form.hidden) {
        form.hidden = true;
        closedByFailedRead = true;
      }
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
      const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { accept: 'application/json' }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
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
    } catch (error) {
      showNote(error instanceof DOMException && error.name === 'TimeoutError' ? 'late' : 'unsent');
    } finally {
      button.disabled = false;
    }
  });

  return { turnTo, load };
}
