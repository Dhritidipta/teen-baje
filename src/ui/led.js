import { draw } from './dom.js';

// Which of the seven bars are lit for each digit, in the order
// top, top right, bottom right, bottom, bottom left, top left, middle.
const LIT = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011'];
const BARS = [
  'M4 0h20l-4 4H8z', 'M28 4v18l-4-3V8z', 'M28 26v18l-4-4V29z', 'M4 48h20l-4-4H8z',
  'M0 26v18l4-4V29z', 'M0 4v18l4-3V8z', 'M4 24l4-2.5h12l4 2.5-4 2.5H8z',
];
const DIGIT_WIDTH = 36;

/** The bedside alarm clock. `time` is "03:07". */
export function renderClock(time) {
  let x = 0;
  const parts = [...time].map((letter) => {
    const group = draw('g', { transform: `translate(${x} 0)` });
    if (letter === ':') {
      for (const y of [13, 31]) group.append(draw('rect', { x: 1, y, width: 5, height: 5, class: 'lit' }));
      x += 15;
    } else {
      BARS.forEach((path, i) => group.append(draw('path', { d: path, class: LIT[letter][i] === '1' ? 'lit' : 'unlit' })));
      x += DIGIT_WIDTH;
    }
    return group;
  });
  return draw('svg', { viewBox: `-4 -4 ${x} 56`, role: 'img', 'aria-label': `The time is ${time}` },
    draw('g', { transform: 'skewX(-5) translate(3 0)' }, ...parts));
}
