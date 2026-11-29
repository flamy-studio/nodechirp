# Разработка

Используй исправленные Node.js 22/24, npm и Go 1.26/1.27. Под Linux нужны Python, make, C++-компилятор, pkg-config и dev-библиотеки Cairo, Pango, JPEG, GIF, SVG (см. Dockerfile). Под Windows при отсутствии prebuild может понадобиться Visual Studio Build Tools и зависимости canvas; предпочтителен Linux CI/WSL. Один `npm ci --ignore-scripts` не гарантирует наличие рабочих нативных бинарников. better-sqlite3 13 поставляется с готовыми N-API-бинарниками; локальные тесты и Node-матрица используют подходящий бинарник из пакета, а Docker явно компилирует модуль через node-gyp из npm и удаляет неиспользуемые prebuilds. Проверяй фактическую версию SQLite.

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

Локально пройден 21/21 тест ядра, включая SQLite/PNG, и Go tests/vet. CI проверяет Node 22/24 и свежие patch-релизы Go 1.26/1.27 с `check-latest: true`; `GOTOOLCHAIN=local` фиксирует выбранный CI toolchain. Релизные бинарники только для Linux. Production npm moderate+ и full npm high+ блокируют CI; govulncheck также обязателен. В Bookworm было 350 системных находок; в Trixie — 291, включая 67 High/Critical без указанного исправления. Принятый образ Alpine 3.24 пересобирается и сканируется без скрытия неисправленных CVE. High/Critical блокируют CI. CI также запускает Linux-агент против Compose Core, проверяет запись метрик и проверяет фактически загруженные нативные библиотеки процесса Node. Реальные Telegram-реквизиты не нужны. Нативные SQLite/Cairo и системные пакеты требуют отдельного CVE-анализа. Обновления проверяй, фиксируй lockfile.

Для локального Docker smoke нужен чистый одноразовый checkout (fixture не перезаписывает конфиг): `python3 tests/compose-smoke.py --fixture`, `HTTP_PORT=18080 docker compose up -d --build --wait`, `python3 tests/compose-smoke.py`, затем удалить тестовые контейнеры/том. Никогда не запускай fixture и `down -v` на рабочем инстансе.
