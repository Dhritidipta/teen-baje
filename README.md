# Teen Baje

An on-call mystery game. *Teen baje* is Hindi for three o'clock, which is when
your pager goes off.

**[Play Teen Baje](https://dhritidipta.github.io/teen-baje/)**

![A red alarm clock, a map of services and the metrics of a struggling database](docs/night.jpg)

## What it is for

Practice at finding the cause of an outage, without an outage. Each night teaches
one real kind of failure and the evidence it leaves behind.

Dabba Dash, an invented lunch-delivery company, is losing orders by the minute.
One of its fourteen services is the cause. Everything that needs it suffers too,
so what paged you is often not what broke. Look at metrics, logs and recent
changes, find the culprit, and choose the right fix before your manager is woken.

## Play

Open [the website](https://dhritidipta.github.io/teen-baje/). A night takes about five minutes. Your browser can
install it as an app, which then opens without a connection too. Or download `teen-baje.html` from the
[latest release](https://github.com/Dhritidipta/teen-baje/releases/latest) and open it in a browser. Your results stay in
that browser.

- Looking costs one or two minutes of game time. A wrong fix costs five.
- Everyone gets the same incident on the same date. You can also take as many
  random extra nights as you like. **Copy result** gives you a link to share, and
  the link of an extra night lets a friend play the same one.
- **Arrange a night for someone** lets you choose what breaks and where, open the
  team chat with your own message and close the report with your own note. Send the
  link to a friend, or use it to prepare whoever goes on call next with something
  that really happened to your team.
- Closing the page is fine. The night goes on where you left it.
- Each night ends with a short report: what happened, how you could tell, and
  what would have prevented it. The lessons are real even though the company
  isn't.
- The casebook collects every kind of trouble you have solved, with its lesson.
  Extra nights bring the kinds you haven't solved yet.

<details>
<summary>A tip, if you are stuck</summary>

Follow the trouble downwards from whatever paged you. The sick service with only
healthy ones below it is usually the cause. Usually.
</details>

## How it works

| Part | Does |
|---|---|
| `src/system.js` | The services and what each one needs |
| `src/faults.js` | Seventeen things that can go wrong, with their metrics, logs and lessons |
| `src/incident.js` | Builds a night: picks a fault, spreads it to dependents, adds innocent deploys |
| `src/arranged.js` | Puts a night somebody arranged in a link, and reads it back |
| `src/metrics.js` | Answers "what was this metric at 02:51?" the same way every time |
| `src/game.js` | The rules, as functions that take a game and return a new one |
| `src/ui/` | The clock, map, charts, report and casebook |

The tests play 600 nights and check that each is fair: the errors in the logs
always lead from the page to the culprit, the culprit has evidence that nobody
else has, and every innocent deploy can be ruled out.

To add a fault, add an entry to `FAULTS` in `src/faults.js`. The tests cover it
from there.

## Develop

Needs Node 22 or later.

```
npm install
npm test
npm run build    # writes dist/index.html
```

## Releases

Every push to `main` runs the tests and updates the website. To release, raise the version in
`package.json` in your change. When that reaches `main`, GitHub makes the release with
its notes and download. A version that is already out is never replaced.

## Licence

MIT. The IBM Plex fonts are under the SIL Open Font License; their licence is in
`src/fonts/`.
