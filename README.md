# Rap Battle

Live at https://rap-battle.app.space

Two people pick a topic and each write a verse of up to four short lines. While you write, rhyming end words light up and you get on-topic word suggestions that rhyme with the line you're pairing with. Neither person can see the other's verse until both submit. Then every open copy of the battle plays both verses automatically, with text-to-speech over a beat and a crowd that reacts. After that, the AI judge's scores animate in.

## How it works

- `src/actions/index.ts` holds every write: `createBattle`, `joinBattle`, `submitVerse`. When the second verse comes in, `submitVerse` copies both verses onto the battle and runs the judge.
- `src/schemas/battle-schemas.ts` defines two collections. Clients can't write to either directly. `verses` is `read: 'own'`, which is what keeps a verse hidden from the opponent until both are in. That's enforced by the server, not the UI.
- `src/actions/judge.ts` scores both verses. It gets the verses plus rhyme statistics computed by `src/lib/rhyme.ts`, and returns scores for flow, wordplay and punchlines.
- `suggestWords` (in `src/actions/index.ts`) gives word suggestions while writing. The topic is read from the battle record, not sent by the client, so suggestions stay on topic and the endpoint can't be used as a general chatbot. Only players in a battle that's still being written can call it.
- `src/actions/llm.ts` is the one place that calls the LLM, through the DeepSpace integration proxy. My first deploy used a model id the endpoint rejected (404 model_not_found), so it now tries a short list of request shapes, ending with the endpoint's default model, and remembers which one worked.
- `src/components/battle/VerseEditor.tsx` has four capped inputs. A mirror layer behind each input colours rhyming end words.
- `src/components/battle/Performance.tsx` starts on its own when both verses are in. It uses the browser's speech synthesis over a Web Audio beat (`audio.ts`). The crowd reacts to rhyming couplets and applauds after each verse and at the winner.
- `src/components/battle/Scoreboard.tsx` animates the scores.

## DeepSpace pieces used

- **Auth:** sign-in, plus the verified user id that every permission check relies on.
- **Records with permissions:** `battles` and `verses`.
- **Real-time sync:** `useQuery` updates the lobby and the battle page live, with no polling.
- **Server actions:** all writes go through them.
- **Integrations:** the AI judge, billed to the app owner and only callable from the server.

## Things I had to be careful about

- **Server actions skip permission checks** (see `src/server/action-routes.ts`). So each action checks the caller itself: only the two players can submit, each only once, and you can't join your own battle.
- **Verses go into an LLM prompt,** so they're wrapped in tags and the judge is told to score them, not follow them.
- **The judge only runs inside `submitVerse`,** and suggestions are limited to the two players while writing (plus a light per-user throttle). So only signed-in players in that battle can trigger spending. There are no API keys in the repo.

## Tradeoffs and what I left out

- **Text-to-speech is the browser's own,** not a hosted voice API. It's free, instant and needs no storage, but it sounds robotic and varies by browser. A hosted TTS voice would sound much better.
- **One four-line verse each, no rebuttal round,** to keep a battle under two minutes.
- **Autoplay depends on the browser.** Chrome only allows speech after you've interacted with the page. Players always have, by typing; a spectator who just opened the link gets a Play button instead.
- **The judge runs inside the second player's request,** so that request is slow. A background job would be cleaner.
- **Rhyme detection is spelling-based,** so "though" and "slow" don't match. A pronunciation dictionary would fix that.
- **No payments, uploads, Google sign-in or voice chat.** None of them made the game better.

## Known gaps

- **No timer,** so a player can stall a battle forever.
- **No rate limit** on creating battles. The suggestion throttle is per worker instance, not global.

## Run it

```bash
npm install
npx deepspace dev start
npm run test:unit
npx deepspace deploy
```
