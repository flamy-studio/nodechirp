# Агент

`go_bin/` — самостоятельный Go-модуль с gopsutil v4.26.10. Используй поддерживаемый исправленный Go 1.26/1.27. `go build -o bin/nodechirp-agent .` включает version.go; `-version` показывает версию/коммит/время сборки. `make build-linux` собирает Linux amd64/arm64/386. Релизные бинарники — только Linux, из принятого CI; `make build-all` остаётся вспомогательной целью разработки. `-example-config` создаёт пример без перезаписи; `-once` отправляет одну выборку с ретраями и завершает работу ненулевым кодом при ошибке.

JSON: node_name, server_url, token, interval_sec (60), timeout_sec (10), retry_max_attempts (4), retry_base_ms (500), retry_max_ms (8000), retry_jitter_ms (300 в примере), retry_on_5xx (true), collect_cpu/memory/disk/network (по умолчанию true), disk_mount_points (корень по умолчанию), network_interfaces (все при пустом списке). Требуется хотя бы одна метрика. HTTPS обязателен вне loopback, редиректы запрещены. Ретраи сетевых ошибок, 429 и опционально 5xx, но не постоянных 4xx; долговременного spool нет, Retry-After агент пока не учитывает. Shutdown отменяет HTTP и ожидания ретраев; системный сбор может занимать время. CPU измеряется 100 мс, диск — максимум загрузки по выбранным разделам, сетевые счётчики суммируются по интерфейсам. Недоступные метрики опускаются, реальные нули сохраняются. Hostname/OS не передаются. Проверь права доступа к разделам и интерфейсам.

## Linux systemd

```sh
sudo useradd --system --no-create-home --shell /usr/sbin/nologin nodechirp
sudo install -m 0755 bin/nodechirp-agent /usr/local/bin/nodechirp-agent
sudo install -d -m 0750 -o root -g nodechirp /etc/nodechirp-agent
sudo install -m 0640 -o root -g nodechirp config.json /etc/nodechirp-agent/config.json
sudo install -m 0644 nodechirp-agent.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now nodechirp-agent
journalctl -u nodechirp-agent -n 50
```

Служба работает без root и с hardening. Дай только необходимые права чтения для выбранных метрик; ProtectHome может скрывать домашние разделы, платформенные датчики могут требовать корректировки. Не запускай root по умолчанию. Перед переходом отключи старую службу. Сборки Windows/macOS предназначены только для дополнительных проверок разработчика и не публикуются как релизные бинарники.
