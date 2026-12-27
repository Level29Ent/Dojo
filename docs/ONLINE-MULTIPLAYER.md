# Online Duel and Global Leaderboard

Live service: https://dojo-three-hands-multiplayer.l3v3l29.workers.dev

- Quick Play Worldwide pairs two players. After 11 seconds without a human opponent, the player fights a clearly labeled Dojo Master AI in an unranked practice duel.
- Private rooms use a five-character code. The duel starts when the second player joins.
- The server resolves simultaneous, hidden choices using Rock, Paper, and Scissors. First to three points wins. Ties score nothing. A player who does not choose within 10 seconds loses the round.
- Both players must accept a rematch. Leaving an active duel forfeits it. A disconnected player has 10 seconds to reconnect.
- Completed duels between human players, including private duels, update the persistent global leaderboard. Solo and AI practice games do not affect online rankings.
- Solo modes do not connect to the multiplayer service and continue to work offline.

## Deployment

The service uses two SQLite-backed Cloudflare Durable Objects: one for worldwide matchmaking and live duels, and one for the persistent leaderboard.

```sh
npx wrangler@4 deploy --config cloudflare/wrangler.jsonc
```

No deployment credentials are stored in this repository.

## Live verification

```sh
node scripts/test-online.mjs https://dojo-three-hands-multiplayer.l3v3l29.workers.dev --cleanup
```

The `--cleanup` option removes only the leaderboard records created by that test run.
