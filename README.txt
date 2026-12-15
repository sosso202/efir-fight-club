EFIR FIGHT CLUB | Windows host
Use Node.js 24 LTS. Extract into a dedicated folder. In PowerShell there run
npm.cmd ci
npm.cmd start
Open http://localhost:8771 and use the same server through HTTPS for remote players.
Point your tunnel at localhost:8771, keeping the public Host header. Serve everything
from this Node process. Static hosting alone cannot run accounts or multiplayer.
Use a new folder and stop the previous server on this port before starting.
Keep club.sqlite private, outside public. Back it up with the server stopped and
preserve it during updates. Losing it loses all accounts, codes and progress.
Use unique passwords. No email recovery is included. Sessions last 30 days.
Before a broad launch configure rate limiting at your tunnel or reverse proxy.
The built-in login limiter permits 30 attempts per minute per connecting IP,
which can be shared by all players behind a tunnel.
Each account picks three once. New accounts get new picks. CPU can use all fighters.
In a second terminal in this same folder, after collecting payment run
node club.js Yacine
Replace Yacine with the fighter name. Give the printed code only to the buyer.
Each code works once. Players open CLUB and redeem. Codes are stored hashed.
Ad targets in roster order
Mohammed 3, Ahmed 3, Yacine 3, Adam 4, Michael 4, Medjo 5, Moayad 4,
Abdallah 4, Rayen 6, Amine 7, Carlo 6, RayenB 7, Hassan 8.
Iyes, Sems, Lassaad and Fahd require one-use codes.
These are game settings. Ads are disabled until a provider adapter is connected.
Integration for developers
REWARD_URL is the HTTPS adapter page, not an ad unit. It receives ?ticket=...
REWARD_SECRET is a private random key (at least 32 characters) shared only with
the trusted adapter. After verifying provider completion server-side, POST JSON
{ "ticket": "...", "event": "unique-provider-event-id" } to /club/reward.
X-Signature is lowercase hex HMAC-SHA256 of JSON.stringify([ticket,event]) using
that secret. Tickets last 15 minutes. Return player to game root to refresh.
Never sign client claims. Browser-only reward events cannot prove completion.
