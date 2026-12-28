// Dabba Dash, an invented lunch-delivery company, drawn as services and the
// things each one needs. `x` and `y` place it on the map.

export const SERVICES = {
  gateway: { kind: 'app', x: 50, y: 9, needs: ['orders', 'menu', 'users'], about: 'The front door. Every tap in the app arrives here.' },
  menu: { kind: 'app', x: 18, y: 32, needs: ['menu-cache', 'menu-db'], about: 'Lists kitchens and dishes.' },
  orders: { kind: 'app', x: 50, y: 32, needs: ['orders-db', 'payments', 'riders'], about: 'Takes an order from basket to doorstep.' },
  users: { kind: 'app', x: 82, y: 32, needs: ['users-db'], about: 'Sign-in, addresses and sessions.' },
  payments: { kind: 'app', x: 35, y: 56, needs: ['paynow'], about: 'Charges cards and UPI, and refunds them.' },
  riders: { kind: 'app', x: 65, y: 56, needs: ['maps'], about: 'Finds a rider and plans the route.' },
  notify: { kind: 'app', x: 91, y: 56, needs: ['queue'], about: 'Sends the texts that say lunch is on its way.' },
  'menu-cache': { kind: 'cache', x: 11, y: 56, needs: [], about: 'Keeps popular menus in memory so the database can rest.' },
  'menu-db': { kind: 'database', x: 19, y: 80, needs: [], about: 'Kitchens, dishes and prices.' },
  'orders-db': { kind: 'database', x: 50, y: 80, needs: [], about: 'Every order ever placed.' },
  'users-db': { kind: 'database', x: 80, y: 80, needs: [], about: 'Accounts and addresses.' },
  paynow: { kind: 'partner', x: 35, y: 95, needs: [], about: 'An outside company that moves the money.' },
  maps: { kind: 'partner', x: 65, y: 95, needs: [], about: 'An outside company that knows the roads.' },
  queue: { kind: 'queue', x: 91, y: 95, needs: [], about: 'Messages waiting to be sent, in order.' },
};

export const KIND_NAMES = {
  app: 'Our service', cache: 'Cache', database: 'Database', partner: 'Outside partner', queue: 'Message queue',
};

/** Services that need `name`, directly or through others, with how many steps away they are. */
export function dependentsOf(name) {
  const distance = new Map();
  let frontier = [name];
  for (let steps = 1; frontier.length; steps += 1) {
    const next = Object.keys(SERVICES)
      .filter((other) => !distance.has(other) && SERVICES[other].needs.some((need) => frontier.includes(need)));
    for (const other of next) distance.set(other, steps);
    frontier = next;
  }
  return distance;
}

/** The dependency through which trouble at `root` reaches `name`. */
export function pathTowards(name, root) {
  const reached = dependentsOf(root);
  return SERVICES[name].needs.find((need) => need === root || reached.has(need));
}
