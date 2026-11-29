# Development

Use patched Node.js 22 or 24, npm and Go 1.26/1.27. On Linux install Python, make, C++ compiler, pkg-config, Cairo, Pango, JPEG, GIF and SVG development libraries (see Dockerfile). Windows native builds may require Visual Studio Build Tools and canvas prerequisites; use Linux CI/WSL if prebuilds are unavailable. Do not use only `npm ci --ignore-scripts` and assume native binaries exist. better-sqlite3 13 ships N-API prebuilds; local and Node matrix tests use the matching packaged binary, while Docker explicitly compiles with npm-bundled node-gyp and removes unused prebuilds. Verify SQLite at runtime.

```sh
npm ci --ignore-scripts
npm rebuild canvas
npm run check
npm test
npm audit --omit=dev --audit-level=moderate
npm audit --audit-level=high
cd go_bin
go mod verify
go test ./...
go vet ./...
go run golang.org/x/vuln/cmd/govulncheck@v1.10.0 ./...
make build-linux
```

Local acceptance passed 21/21 Core tests, including SQLite/PNG, and Go tests/vet. CI tests Node 22/24 and the latest patches of Go 1.26/1.27 with `check-latest: true`; `GOTOOLCHAIN=local` retains the selected CI toolchain. Distributed agent binaries are Linux-only. Production npm moderate+ and full npm high+ block CI; govulncheck is mandatory. Bookworm had 350 OS findings; Trixie had 291, including 67 High/Critical with no reported fix. The accepted Alpine 3.24 baseline is rebuilt and scanned without suppressing unfixed findings. High/Critical block CI. CI also runs the Linux agent against the Compose Core and checks the stored sample; actual loaded native libraries are checked in the Node process. No real Telegram credentials are needed. Native SQLite/Cairo and OS packages require separate CVE analysis. Review updates and commit lockfiles.

For local Docker smoke, use a clean disposable checkout (fixture creation refuses to overwrite existing config): `python3 tests/compose-smoke.py --fixture`, `HTTP_PORT=18080 docker compose up -d --build --wait`, `python3 tests/compose-smoke.py`, then remove disposable containers/volume. Never run fixture or `down -v` against production.
