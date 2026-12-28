import { FAULTS } from '../faults.js';
import { make } from './dom.js';

/** Every kind of trouble there is. Those not solved yet keep their name to themselves. */
export function renderCasebook(solved) {
  const faults = Object.entries(FAULTS);
  const found = faults.filter(([id]) => solved.has(id));
  const missing = faults.length - found.length;
  return [
    make('summary', { text: `Your casebook, ${found.length} of ${faults.length}` }),
    make('ul', {}, ...found.map(([, { title, lesson }]) => make('li', {}, make('b', { text: title }), make('p', { text: lesson })))),
    make('p', { text: missing ? `${missing} ${missing === 1 ? 'kind' : 'kinds'} of trouble you have not solved yet. Extra nights bring those first.`
      : 'You have solved every kind of trouble there is. Sleep well.' }),
  ];
}
