import { MAX_NAME, MAX_WORDS } from '../arranged.js';
import { FAULTS } from '../faults.js';
import { make } from './dom.js';

const COPY = 'Copy the link';

const field = (label, control, hint) => make('label', {}, label, control, ...(hint ? [make('small', { text: hint })] : []));
const option = (value, text) => make('option', { value, text });

/** The form for arranging a night. `onCopy` and `onTry` get what was filled in. */
export function renderArrange({ onCopy, onTry }) {
  const fault = make('select', { name: 'faultId' }, ...Object.entries(FAULTS).map(([id, { title }]) => option(id, title)));
  const root = make('select', { name: 'root' });
  const showServices = () => root.replaceChildren(...FAULTS[fault.value].where.map((name) => option(name, name)));
  fault.addEventListener('change', showServices);
  showServices();

  const from = make('input', { name: 'from', maxLength: MAX_NAME, autocomplete: 'name' });
  const opening = make('textarea', { name: 'opening', maxLength: MAX_WORDS, rows: 2 });
  const closing = make('textarea', { name: 'closing', maxLength: MAX_WORDS, rows: 2 });
  const copy = make('button', { type: 'submit', className: 'primary', text: COPY });
  const tryIt = make('button', { type: 'button', text: 'Look at it first' });
  const form = make('form', {},
    field('What breaks', fault),
    field('Where', root),
    field('Your name', from),
    field('First message in the team chat', opening, 'Optional. It is fine to mislead.'),
    field('Note at the end of the report', closing, 'Optional. For example, how this went at your work.'),
    make('div', { className: 'looks' }, copy, tryIt));

  const filledIn = () => Object.fromEntries(new FormData(form));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    onCopy(filledIn(), copy);
  });
  // Once something has changed, the link that was copied is an old one.
  form.addEventListener('input', () => { copy.textContent = COPY; });
  tryIt.addEventListener('click', () => onTry(filledIn()));
  return [
    make('summary', { text: 'Arrange a night for someone' }),
    make('p', { text: 'Choose what goes wrong and send the link to a friend, or to whoever goes on call next. The list below gives away kinds of trouble you may not have met yet.' }),
    form,
  ];
}
