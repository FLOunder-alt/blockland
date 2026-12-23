# Blockland with a Global Server

Your game, plus one shared world for up to 4 players. It runs on Cloudflare's free plan.

## Put it online (once)

You need a free Cloudflare account (https://dash.cloudflare.com/sign-up) and Node.js 22.19 or newer (the current download from https://nodejs.org is fine).

1. Unzip this folder, then open a terminal inside it (the folder that has `wrangler.jsonc`).
2. Sign in: `npx wrangler@4 login` (a browser window opens; click Allow).
3. Publish: `npx wrangler@4 deploy`
   The first time, it may ask you to pick a `workers.dev` name. At the end it prints your game's address,
   like `https://blockland.yourname.workers.dev`.
4. Set the server password: `npx wrangler@4 secret put WORLD_PASSWORD`, then type a password.
   Nobody can join until this is set.
5. Send your friends the address and the password.

To update the game later, change the files and run `npx wrangler@4 deploy` again. The global world is kept.

## Playing

On the title screen, press **Join** next to **Global Server**, type a name and the password, and press **Connect**.

- Your inventory and position are saved under your name, so use the same name each time.
- There is no Creative mode on the Global Server.
- The world does not pause. Opening the menu leaves you standing in it.
- Night is skipped only when everyone is in a bed.
- One player's browser (the "host") runs the mobs, water and bosses. If they leave or switch tabs, another takes over.
  A host with a slow computer or connection makes things choppy for everyone.
- **The Void** heads for the farthest player, and attacks anyone within 20 blocks of it on the way.
  Change `VOID_NEAR` in `public/net.js` to adjust that distance.

## Free plan limits

The allowance resets at 00:00 UTC (7 PM Eastern in winter, 8 PM in summer). Going over it causes errors, not charges.

- Estimated about 11 hours a day with 4 players online, and more with fewer. This is calculated from Cloudflare's
  published limits, not measured on Cloudflare.
- If it runs out, only the Global Server stops. The game still loads and your own worlds still work.

## Your own worlds

Single-player worlds are saved in your browser, separately for each web address. Worlds you made somewhere else
will not show up at the new address. They are still where you made them.

## Testing on your own computer (optional)

Make a file called `.dev.vars` containing `WORLD_PASSWORD=anything`, run `npx wrangler@4 dev`,
and open the address it prints.
