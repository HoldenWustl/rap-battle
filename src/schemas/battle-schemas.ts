/**
 * Rap battle collections.
 *
 * Every write goes through a server action (src/actions/index.ts), so clients
 * get create/update/delete: false everywhere. The actions run RBAC-off and do
 * their own authorization checks; these permissions are what stop a client
 * from skipping the actions and writing records directly over the WebSocket.
 *
 * `verses` is read: 'own', so until both people have submitted, nobody else
 * (opponent and spectators included) can read your verse, even from devtools.
 * Once both are in, the action copies them onto the battle, which everyone
 * can read.
 *
 * All fields are plain text; JSON is stored as a string and parsed in
 * src/lib/battle.ts.
 */

import type { CollectionSchema } from 'deepspace/schema'

const text = (name: string) => ({ name, storage: 'text', interpretation: 'plain' }) as const

const readOnlyForClients = {
  read: true,
  create: false,
  update: false,
  delete: false,
} as const

export const battlesSchema: CollectionSchema = {
  name: 'battles',
  columns: [
    text('code'), // 4-letter join code
    text('topic'),
    text('status'), // waiting | writing | judging | final
    text('playerA'),
    text('playerB'),
    text('nameA'),
    text('nameB'),
    text('lockedA'), // round number player A has submitted for ('' = none)
    text('lockedB'),
    text('roundsJson'), // revealed rounds: [{ a, b }]
    text('judgeJson'), // AI verdict, or { error }
  ],
  permissions: {
    viewer: readOnlyForClients,
    member: readOnlyForClients,
    admin: { read: true, create: false, update: false, delete: true },
  },
}

export const versesSchema: CollectionSchema = {
  name: 'verses',
  columns: [text('battleId'), text('round'), text('side'), text('text')],
  permissions: {
    viewer: { read: 'own', create: false, update: false, delete: false },
    member: { read: 'own', create: false, update: false, delete: false },
    admin: { read: 'own', create: false, update: false, delete: true },
  },
}
