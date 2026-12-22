import { document } from '../helpers/dom.mjs';
const d = document.createElement('div'); document.body.append(d);
console.log(typeof d.getBoundingClientRect, d.getBoundingClientRect?.());
console.log(typeof document.querySelector('.x'));
