import { clock } from '../clock.js';
import { FIXES } from '../faults.js';
import { LOOKS, ordersLost, verdictOf } from '../game.js';
import { PAGED_AT } from '../incident.js';
import { make } from './dom.js';

/** The write-up after the night is over: what happened, how you could tell, what to change. */
export function renderReport(game, { onAgain, onShare, standing }) {
  const { fault, context, root, onset } = game.incident;
  const verdict = verdictOf(game);
  const again = make('button', { type: 'button', className: 'primary', text: 'Take another night' });
  again.addEventListener('click', onAgain);
  const share = make('button', { type: 'button', text: 'Copy result' });
  share.addEventListener('click', onShare);

  const right = FIXES[fault.fixes[0]];
  return [
    make('h2', { text: verdict.title, id: 'report-title', tabIndex: -1 }),
    make('p', { className: 'lead', text: `${verdict.text} ${ordersLost(game).toLocaleString('en-IN')} orders were lost in ${game.elapsed} minutes.` }),
    make('h3', { text: 'What happened' }),
    make('p', { text: fault.story(context) }),
    ...(game.outcome === 'escalated' ? [make('p', { text: `The way out was on ${root}: ${right.label.toLowerCase()}.` })] : []),
    make('h3', { text: 'How you could tell' }),
    make('p', { text: fault.clue(context) }),
    make('h3', { text: 'So that it never happens again' }),
    make('p', { text: fault.lesson }),
    make('h3', { text: 'Timeline' }),
    make('ol', { className: 'timeline' },
      ...[[onset, `Trouble began in ${root}`], [PAGED_AT, 'Your pager went off'], ...game.history.map(describe)]
        .map(([at, text]) => make('li', {}, make('time', { text: clock(at) }), make('span', { text })))),
    make('div', { className: 'looks' }, again, share),
    make('p', { className: 'standing', text: standing }),
  ];
}

function describe({ at, type, service, kind, fixId, isRight }) {
  if (type === 'look') return [at, `You looked at the ${LOOKS[kind].label.toLowerCase()} of ${service}`];
  return [at, `You ${FIXES[fixId].past} ${service}${isRight ? ', and it recovered' : '. No luck'}`];
}
