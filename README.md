# Blockland with a Global Server

Your game, plus one shared world for up to 4 players. It runs on Cloudflare's free plan.

## Put it online

This copy is set up for the D1 database `c4721dc9-110b-4847-a5fe-0299efeaf91a` and a Worker called `blockland`.

1. Unzip this folder.
2. On GitHub, create a repository called `blockland` (private is fine), or open the one you already made.
3. Upload everything inside the unzipped folder (`public`, `src`, `wrangler.jsonc`, `README.md`):
   **uploading an existing file** on a new repository, or **Add file**, then **Upload files**. Commit the changes.
4. In Cloudflare, open **Workers & Pages**, select `blockland`, then **Settings**, **Builds**, **Connect**,
   and pick the repository.
5. If no build starts, make any small edit to `README.md` on GitHub and commit it.

To update the game later, upload the changed files to GitHub. Accounts and the global world are kept.

**Updating to the 28,800-wide world:** upload `public` and `src` together. Your own worlds and the global world are widened
the first time they load: what you built stays where it was, and new land is added to the east. After that the previous
version of the game can't open them, so don't roll back. Everyone needs to reload the page.

## Playing

On the title screen, press **Join** next to **Global Server**.

- First time: type a username and password, press **Sign up**, type the password again and press **Sign up**.
- After that the device stays signed in, so just press **Play**. Press **Log out** on a shared computer.
- On another device, use **Log in**. Logging in there signs you out on the old one.
- Your inventory and position belong to your account.
- Anyone who has the address can sign up (up to 50 accounts), so only share it with people you trust.
- Use a password you don't use anywhere else.
- There is no Creative mode on the Global Server, except for one account: signed in as `Flounder-alt` (exactly, with
  that capital F), press **Ctrl+Shift+C** to turn Creative on or off for yourself only. Sign that name up before
  sharing the address, so nobody else takes it.
- **Friendly fire is on:** swords, tools, fists, arrows, the scythe and TNT hurt other players. Armor protects you,
  and a few seconds of spawn protection follow each respawn.
- **Safe zone:** 20 blocks to each side of the spawn point, marked by dashed lines. Weapons do nothing if the attacker
  or the target is inside, and TNT doesn't hurt anyone there. Only `Flounder-alt` can build or break blocks in it
  (that includes chopping trees and harvesting). Chests and doors still work, and monsters, falls and lava still hurt.
  Change `SAFE_R` in `public/net.js` to adjust the size.
- A player's name only shows while you can see them on your screen, not off screen or in the dark.
- Press **Enter** to chat, then **Enter** to send or **Esc** to cancel. Everyone also sees a message when a player dies.
- The world does not pause. Opening the menu leaves you standing in it.
- Night is skipped only when everyone is in a bed.
- One player's browser (the "host") runs the mobs, water and bosses. If they leave or switch tabs, another takes over.
  A host with a slow computer or connection makes things choppy for everyone.
- **The Void** heads for the farthest player, and attacks anyone within 20 blocks of it on the way.
  Change `VOID_NEAR` in `public/net.js` to adjust that distance.

**Forgotten password:** there is no reset button. In Cloudflare, open the D1 database, select **Console**, and run
`DELETE FROM users WHERE id = 'theirname';` (the username in lowercase). They can then sign up again with the same
name and keep their inventory.

## Free plan limits

The allowance resets at 00:00 UTC (7 PM Eastern in winter, 8 PM in summer). Going over it causes errors, not charges.

- Estimated about 11 hours a day with 4 players online, and more with fewer. This is calculated from Cloudflare's
  published limits, not measured on Cloudflare.
- If it runs out, only the Global Server stops. The game still loads and your own worlds still work.

## Your own worlds

Single-player worlds are saved in your browser, separately for each web address. Worlds you made somewhere else
will not show up at the new address. They are still where you made them.

## Testing on your own computer (optional)

With Node.js installed, run `npx wrangler@4 dev` and open the address it prints.
