import { carouselClient, enlargeClient } from './carousel-client.js';

export function nextItemIndex(at, key, cols, length) {
  const n = Math.max(1, cols | 0);
  const to =
    key === 'Home'
      ? 0
      : key === 'End'
        ? length - 1
        : key === 'ArrowRight'
          ? at + 1
          : key === 'ArrowLeft'
            ? at - 1
            : key === 'ArrowDown'
              ? at + (n === 1 ? 1 : n)
              : key === 'ArrowUp'
                ? at - (n === 1 ? 1 : n)
                : null;
  return to === null || to < 0 || to >= length ? null : to;
}

export function setOpen(list, li, open) {
  if (!li?.hasAttribute('data-opens')) return;
  if (open && list.getAttribute('data-opens') !== 'several')
    for (const o of list.querySelectorAll(':scope > .li[data-open]'))
      if (o !== li) setOpen(list, o, false);
  li.toggleAttribute('data-open', open);
  li.querySelector('.li__summary')?.setAttribute('aria-expanded', String(open));
  li.querySelector('.li__details')?.toggleAttribute('inert', !open);
}

export function opensKey(key, onSummary, isOpen) {
  if (onSummary && (key === 'Enter' || key === ' ' || key === 'Spacebar')) return 'toggle';
  if (key === 'Escape' && isOpen) return 'close';
  return null;
}

export default function listClient(el) {
  const cars = [...el.querySelectorAll('[data-carousel]')]
    .filter((c) => !c.closest('[data-enlarge-viewer]'))
    .map(carouselClient);
  cars.push(enlargeClient(el));
  const list = el.querySelector('.list__items');
  if (!list) return cars.length ? () => cars.forEach((f) => f()) : undefined;
  const links = () => [
    ...list.querySelectorAll(
      ':scope > .li--link .li__link, :scope > .li > .li__opens > .li__summary, :scope > .li > .li__enlarge',
    ),
  ];
  const colsOf = () => Math.max(1, Number(list.dataset.cols) || 1);
  const onkey = (e) => {
    const all = links();
    const at = all.indexOf(document.activeElement);
    if (at < 0) return;
    const to = nextItemIndex(at, e.key, colsOf(), all.length);
    if (to === null) return;
    e.preventDefault();
    all[to].focus();
  };
  const summaryOf = (t) => t?.closest?.('.li__summary');
  const onclick = (e) => {
    const s = summaryOf(e.target);
    if (!s || !list.contains(s)) return;
    const li = s.closest('.li');
    setOpen(list, li, !li.hasAttribute('data-open'));
  };
  const onopenkey = (e) => {
    const li = e.target?.closest?.('.li[data-opens]');
    if (!li || !list.contains(li)) return;
    const s = summaryOf(e.target);
    const what = opensKey(e.key, !!s && e.target === s, li.hasAttribute('data-open'));
    if (!what) return;
    e.preventDefault();
    if (what === 'toggle') setOpen(list, li, !li.hasAttribute('data-open'));
    else {
      setOpen(list, li, false);
      li.querySelector('.li__summary')?.focus();
    }
  };
  if (list.hasAttribute('data-opens')) {
    list.addEventListener('click', onclick);
    list.addEventListener('keydown', onopenkey);
    const id = decodeURIComponent((globalThis.location?.hash || '').slice(1));
    if (id)
      for (const li of list.querySelectorAll(':scope > .li[data-item]'))
        if (li.getAttribute('data-item') === id) setOpen(list, li, true);
  }
  list.addEventListener('keydown', onkey);
  return () => {
    cars.forEach((f) => f());
    list.removeEventListener('keydown', onkey);
    list.removeEventListener('click', onclick);
    list.removeEventListener('keydown', onopenkey);
  };
}
