import { scene } from '../../garden';
import { isPressOf } from './keys';

const KEY = 'garden:home';

function load(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

function save(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // storage is blocked or full, so the choice lasts until the page closes
  }
}

const outline = (colour: string) => ['2px 0', '-2px 0', '0 2px', '0 -2px'].map((at) => `drop-shadow(${at} 0 ${colour})`).join(' ');
const HOP = { filter: outline('#ffc46b'), translate: ['0 0', '0 -12px', '0 0', '0 -12px', '0 0'] };
const SHAKE = { filter: outline('#8fc7ff'), translate: ['0 0', '-6px 0', '6px 0', '-6px 0', '0 0'] };
const SHOW_MS = 900;
const ABOVE_THE_NIGHT = 300010;

export function startHomeLinks(root: HTMLElement, { reduced }: { reduced: { readonly matches: boolean } }): { stop: () => void } {
  const links = scene.objects.flatMap(({ id, href, lanHref }) =>
    href && lanHref ? [{ piece: root.querySelector<HTMLAnchorElement>(`a[data-object="${id}"]`)!, href, lanHref }] : [],
  );
  let on = load();

  function apply() {
    for (const { piece, href, lanHref } of links) piece.href = on ? lanHref : href;
  }
  apply();

  function show() {
    const { filter, translate } = on ? HOP : SHAKE;
    for (const { piece } of links) {
      piece.querySelector('.spr')!.animate({ filter: [filter, filter], ...(!reduced.matches && { translate }), easing: 'steps(3)' }, SHOW_MS);
      piece.animate({ zIndex: [ABOVE_THE_NIGHT, ABOVE_THE_NIGHT] }, SHOW_MS);
    }
  }

  const onKey = (e: KeyboardEvent) => {
    if (!isPressOf('q', e)) return;
    on = !on;
    save(on);
    apply();
    show();
  };
  const onStorage = () => {
    on = load();
    apply();
  };
  document.addEventListener('keydown', onKey);
  window.addEventListener('storage', onStorage);

  return {
    stop: () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('storage', onStorage);
    },
  };
}
