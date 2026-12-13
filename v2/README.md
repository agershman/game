# Unicorn Rush

A new isometric version of Race to Candy Mountain for one to four players. The big screen shows the race. Each phone steers one unicorn through a browser. No accounts or mobile app are required.

## Play on a TV

1. Open the game in Samsung Internet, LG Web Browser or another modern browser. Choose **Host game**. You can also connect a laptop over HDMI or mirror its screen. Roku TVs need the latter approach because they have no built-in web browser.
2. On each phone scan the QR code, or open the address shown on the display and choose **Join game**. Enter the five-letter code. Nicknames are optional. **Join race** assigns a unicorn.
3. The first phone or the host can select the rules and start the race. The first phone can also pause, resume and start a rematch. Use **Join game** and **Watch on this TV** on another display to follow the same race.
4. Each phone starts on **Touch**. Drag the joystick to steer and release to stop. For **Tilt**, hold the phone comfortably, tap **Tilt** and allow motion access if prompted. Lower the edge facing the direction you want to travel. Return to your starting position to stop. Use **Recenter** if you change your grip. You can still drag the joystick or switch back to **Touch**.
5. In **Play solo** on a phone, choose **Touch** or **Tilt** before starting or from the pause menu. With tilt on, the target button in the upper left recenters your grip. Hold a spot on the island to override tilt until you lift your finger. With touch on, tap a destination. Keyboard players can use WASD or arrows, Space to dash and Escape to pause. Three CPU opponents join.

| Rule | Rush | Classic |
| --- | --- | --- |
| Goal | Collect the most points in 60 seconds | Hold the most stars when all nine have been taken |
| Contact with the rim or another racer | Lose one point, down to zero | Drop all held stars back at their original locations |
| Stars | Return after about 2.65 seconds once clear. Double points during the final 10 seconds | Stay claimed until dropped |
| Dash | Leap through racers every three seconds. The rim still counts | Disabled |

In both modes a bump affects both racers. A short recovery shield prevents repeated penalties for the same collision. Tied leaders share the win. A disconnected phone pauses an active round and holds its seat for 30 seconds. Reload in the same tab to reclaim the seat. Resume from the display or first phone. The room expires after 20 idle minutes or 45 seconds without its host. Closing the room ends everyone's session.

## Host on Cloudflare

Use Node.js 24 and npm. Run these commands from the v2 directory.

```sh
npm ci
npm test
npx wrangler login
npx wrangler whoami
npm run deploy
```

Verify the personal account before deploying. If your login spans multiple accounts, set `CLOUDFLARE_ACCOUNT_ID` to your personal account ID for the deploy command. The default Worker name is `unicorn-rush`. Change the name in `wrangler.jsonc` before deploying if it is already in use. The deploy command builds the 3D client and publishes the Worker, static assets and SQLite-backed Durable Object. Open the resulting HTTPS workers.dev address on the TV and phones. Bookmark it for the next game.

For [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/), connect this repository, select branch `v2-unicorn-rush` and set the root directory to `v2`. Use `npm run build` for the build command and `npx wrangler deploy` for deployment. For a packaging check without publishing, run `npx wrangler deploy --dry-run`.

**Access and privacy.** The deployed address is public. Anyone with the address can host their own room. Anyone with a live room code can watch or join an open seat. Keep codes within the family and use the built-in unicorn names if preferred. There is no public room list, chat or persistent game history. Room codes expire. A code is a convenience for casual play and does not authenticate a household. The Worker limits repeated connection attempts per IP. Game state lives in memory, so a Worker restart or deployment can end a race. For network-only access use the local host below.

**Cost.** [Workers](https://developers.cloudflare.com/workers/platform/pricing/) and [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) have free allowances. Three phones sending 20 messages per second for an hour result in 216,000 incoming messages, about 10,800 billable request units at the current 20-to-1 ratio, plus connections and heartbeats. One active room uses roughly 461 GB-seconds per hour including time in the lobby. Ordinary family use should fit the Free plan, assuming sufficient capacity remains on the account. On Free, reaching a limit can interrupt play.

## Home Wi-Fi without Cloudflare

The bundled assets are committed. A computer with Node.js can host the game without installing npm packages. In the v2 directory run the following command.

```sh
node host/start.js
```

Use the displayed home network address, such as `http://192.168.1.20:8080`, on the TV. Choose the address for the Wi-Fi or Ethernet interface your phones can reach. Keep that computer awake. Port 8080 is configurable with `PORT`. Use a trusted LAN and keep the port off the public internet. Browsers may block tilt and screen wake locks over plain HTTP. The touch joystick works without those permissions. Opening `public/index.html` directly is also sufficient for solo play.

## Development

- `public/game.js` runs the same fixed 60 Hz rules for solo races, the local host and the Worker.
- `host/room.js` manages seats, authorization for host commands, timeouts and reconnects. Three simulation steps run per 20 Hz broadcast. The TV smooths positions between updates. The phones never submit scores.
- `host/worker.mjs` routes secure WebSockets to one Durable Object per room. `host/start.js` uses EventSource and HTTP on the LAN.
- `src/arena.js` builds the 3D scene, characters, poses and lighting. Run `npm run build` after changing the source. Run `npm run bake` to regenerate the WebP views for TVs that cannot create a WebGL context. The baked poses use the same model geometry.
- `npm run preview` runs the Cloudflare version locally through Wrangler. `npm test` covers both modes and runs the Worker in Miniflare with real socket pairs.
- The sky and title artwork were generated for this game. The project includes Three.js under its MIT license, Nunito under the SIL Open Font License, and Kazuhiko Arase's QRCode JavaScript library as distributed with qrcode-terminal. See the notices in `public` and `host/qr`.

The original Ruby server and game remain in [v1](../v1/).
