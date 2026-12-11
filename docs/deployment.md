# Deploying Timebly

Timebly is one container: a Node.js server that serves the web app and its sync API, and stores everything in
one SQLite file under `/data`.

> **Timebly has no access control of its own.** It trusts every request. Never expose it directly to the
> internet: run it behind a reverse proxy that authenticates you (basic auth, Authelia, Authentik, an SSO
> forward-auth, a VPN…), and keep the container port bound to localhost or a private network.

## Run

Releases are published as a multi-arch image (`linux/amd64`, `linux/arm64`, so a Raspberry Pi 4/5 works too) at
`ghcr.io/javiermgc/timebly`. With the example [`docker-compose.yml`](../docker-compose.yml):

```sh
docker compose up -d
```

or without Compose:

```sh
docker run -d --name timebly --restart unless-stopped \
  -p 127.0.0.1:9889:9889 -v timebly-data:/data ghcr.io/javiermgc/timebly:1
```

The image runs as the unprivileged `node` user, exposes port 9889, keeps its data in the `/data` volume and has
a `HEALTHCHECK` on `/healthz`.

### Choosing a version

| Tag      | Follows                                                                             |
| -------- | ----------------------------------------------------------------------------------- |
| `X.Y.Z`  | Exactly that release. Never overwritten.                                            |
| `X.Y`    | The latest patch of `X.Y` (bug fixes only).                                         |
| `X`      | The latest `X.*` release (new features, no breaking changes). The example uses `1`. |
| `latest` | The newest release, including a future major version.                               |
| `edge`   | The pending release, for trying it before it is cut. Not meant for daily use.       |

Pin `X.Y.Z` if you want to upgrade only on purpose. Release notes are on the
[GitHub Releases](https://github.com/javiermgc/timebly/releases) page.

### Verifying the image

Every release carries a signed build provenance attestation. With the [GitHub CLI](https://cli.github.com/):

```sh
gh attestation verify oci://ghcr.io/javiermgc/timebly:1.1.0 --owner javiermgc
```

It proves the image was built by this repository's release workflow from the tagged commit. See
[releasing.md](releasing.md#supply-chain) for the SBOM.

### Building from source

To run your own changes, uncomment `build: .` in `docker-compose.yml` (and comment out `image:`), then
`docker compose up -d --build`. Without Compose:

```sh
docker build -t timebly .
docker run -d --name timebly --restart unless-stopped \
  -p 127.0.0.1:9889:9889 -v timebly-data:/data timebly
```

## Configuration

| Variable        | Default                                   | Meaning                                                                                                    |
| --------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `PORT`          | `9889`                                    | HTTP port inside the container                                                                             |
| `HOST`          | `0.0.0.0`                                 | Interface to listen on                                                                                     |
| `DATABASE_PATH` | `/data/timebly.db`                        | SQLite database file                                                                                       |
| `LOG_LEVEL`     | `info`                                    | `fatal`, `error`, `warn`, `info`, `debug` or `trace`                                                       |
| `VAPID_SUBJECT` | `mailto:timebly@users.noreply.github.com` | Contact sent to push services with notifications; set it to a `mailto:` address or `https://` URL of yours |
| `TRUST_PROXY`   | `true`                                    | Trust `X-Forwarded-*` headers from the reverse proxy (`false` to disable)                                  |

## Reverse proxy

Serve Timebly at the root of its own (sub)domain, e.g. `https://timebly.example.com/`, over **HTTPS**: browsers
only install the PWA and run its service worker on secure origins.

The live sync stream, `GET /api/sync/events`, is a long-lived server-sent events response. The proxy must
**not buffer it** and must allow it to stay open; Timebly sends a ping every 25 s. If the stream is buffered,
sync still works (devices also sync on focus, on reconnect and every 60 s), but changes stop appearing on the
other device within a second.

### Caddy

Caddy streams SSE correctly by default.

```caddy
timebly.example.com {
	# Example with Authelia; any forward_auth provider works the same way.
	forward_auth authelia:9091 {
		uri /api/verify?rd=https://auth.example.com/
		copy_headers Remote-User Remote-Groups
	}
	reverse_proxy 127.0.0.1:9889
}
```

### nginx

```nginx
server {
    listen 443 ssl http2;
    server_name timebly.example.com;
    # ssl_certificate / ssl_certificate_key …

    # Example with an auth_request provider (Authelia, Authentik, oauth2-proxy…).
    location = /internal/auth {
        internal;
        proxy_pass http://authelia:9091/api/verify;
        proxy_pass_request_body off;
        proxy_set_header Content-Length "";
        proxy_set_header X-Original-URL $scheme://$http_host$request_uri;
    }

    location / {
        auth_request /internal/auth;
        error_page 401 =302 https://auth.example.com/?rd=$scheme://$http_host$request_uri;

        proxy_pass http://127.0.0.1:9889;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Live sync: no buffering, long-lived connection.
    location = /api/sync/events {
        auth_request /internal/auth;
        proxy_pass http://127.0.0.1:9889;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 1h;
    }
}
```

When your auth session expires, API calls get redirected to the login page. The app keeps working on the device
and keeps unsynced changes there; they sync once you log in again in the browser.

## Notifications

"Aviso al empezar cada caja" and "Recordatorio de la review" use Web Push. Nothing to configure: the server
creates its VAPID key pair on first start and keeps it in the database (so keep `/data` when upgrading, or every
device has to turn notifications on again). The server checks every 30 seconds what is due, in each device's own
time zone, and sends it to every device that turned notifications on.

- Notifications need HTTPS and the service worker, so they only work through your proxy, not on plain HTTP.
- On iPhone and iPad (iOS 16.4 or later), add Timebly to the home screen first and turn notifications on from
  the installed app.
- The browser talks to its push service (Google, Mozilla or Apple); the server must be able to reach those
  hosts over HTTPS.

## Backups

All data is in `/data/timebly.db` (SQLite in WAL mode). For a consistent copy while Timebly is running, use
SQLite's online backup, for example from a throwaway container:

```sh
docker run --rm -v timebly-data:/data -v "$PWD":/backup keinos/sqlite3 \
  sqlite3 /data/timebly.db ".backup '/backup/timebly-$(date +%F).db'"
```

Or stop the container and copy the volume's files (`timebly.db`, plus `timebly.db-wal` if present). To restore,
stop Timebly, put the file back as `/data/timebly.db` (and remove any stale `-wal`/`-shm` files), and start it.

Each device also keeps a full local copy of your tasks; unsynced changes on a device are only lost if that
browser's site data is wiped before it reconnects.

## Upgrades

```sh
docker compose pull && docker compose up -d
```

With a moving tag (`1`, `1.1`, `latest`) this fetches the newest matching release; with a pinned `X.Y.Z`, change
the tag in `docker-compose.yml` first. Database migrations run automatically on start. Open apps show "Nueva
versión disponible · Actualizar" once the new version is deployed; tapping it reloads into the new version.

When building from source: `git pull && docker compose up -d --build`.

### Rolling back

Take a backup before upgrading (see above). To go back, pin the previous version in `docker-compose.yml`
(e.g. `image: ghcr.io/javiermgc/timebly:1.0.0`) and run `docker compose up -d`.

Migrations only move forward: an older version does not undo them and may not work with a database that a newer
one has already migrated. If the upgrade changed the database, stop Timebly, restore the backup taken before upgrading and then start the
older version.
