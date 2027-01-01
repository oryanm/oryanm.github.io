const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || !!target.closest('input, textarea, select'));

export const isPressOf = (key: string, e: KeyboardEvent) =>
  e.key === key && !(e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat || isTyping(e.target) || document.querySelector(':modal'));
