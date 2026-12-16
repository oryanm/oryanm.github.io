// Keeps the spot in the middle of the window there when the window changes size. Near an edge of the garden a bigger
// window has to show another spot, and the visitor's own comes back when the window shrinks again.
export function keepMiddle(pan: HTMLElement): () => void {
  // how far the middle of the window is from the middle of the garden
  const offset = () => ({ x: pan.scrollLeft + (pan.clientWidth - pan.scrollWidth) / 2, y: pan.scrollTop + (pan.clientHeight - pan.scrollHeight) / 2 });
  const now = () => [pan.clientWidth, pan.clientHeight, pan.scrollLeft, pan.scrollTop] as const;
  let middle = offset();
  let placed = now();

  const onScroll = () => {
    const [w, h, left, top] = now();
    // the browser also scrolls when a resize leaves less to scroll, and reports the scroll that onResize makes
    if (w !== placed[0] || h !== placed[1]) return;
    const at = offset();
    middle = { x: left === placed[2] ? middle.x : at.x, y: top === placed[3] ? middle.y : at.y };
    placed = [w, h, left, top];
  };
  const sizes = new ResizeObserver(() => {
    pan.scrollTo(middle.x + (pan.scrollWidth - pan.clientWidth) / 2, middle.y + (pan.scrollHeight - pan.clientHeight) / 2);
    placed = now();
  });

  pan.addEventListener('scroll', onScroll, { passive: true });
  sizes.observe(pan);
  return () => {
    sizes.disconnect();
    pan.removeEventListener('scroll', onScroll);
  };
}
