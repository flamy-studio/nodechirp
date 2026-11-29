# Конфигурация

Скопируй `config.example.yml` в `config.yml`. Путь задаёт `CONFIG_PATH`. YAML проверяется Zod. Примеры используют документальные IP 192.0.2.0/24 и синтетические ID/токены. Генерируй отдельные случайные токены не менее 32 байт энтропии, например `openssl rand -hex 32`; минимум схемы — 16 символов. Храни токены в защищённом локальном файле, не в Git. Имя и токен агента должны соответствовать узлу. Токены-заглушки включённых узлов отклоняются до замены.

| Параметр | По умолчанию / смысл |
|---|---|
| telegram.enabled | true; false отключает всё взаимодействие с Telegram |
| telegram.bot_token, chat_id, admin_user_ids | обязательны; для отключённого режима допустимы тестовые заглушки |
| telegram.rate_limit | глобально 10/с, чат 2/с, burst 20, очередь 500, 5 попыток, база 500 мс |
| storage.sqlite_path | обязателен; /app/data/monitor.db или ./data/monitor.db |
| storage.wal_enabled | true |
| checker.interval_sec / timeout_sec | 30 / 5 секунд |
| checker.down_after / up_after | 3 / 2 проверки |
| checker.alert_cooldown_sec | 300 с (0 отключает cooldown) |
| checker.degraded | включён; slow TCP 1200 мс; degraded_after 2; healthy_after 2; cooldown 300 с |
| checker.degraded.agent_stale_sec | 180 с; ignore_agent_until_first_seen true |
| checker.degraded.metric_fresh_sec / cpu_high_pct | 180 с / 95% |
| metrics.retention_hours | 24; диапазон 1–8760 |
| metrics.graph_bucket_sec | 60; положительное целое |
| metrics.graph_request_window_hours | 6; максимум 168, не больше retention |
| metrics.graph_max_concurrent_renders / graph_user_cooldown_sec | 1 / 15; не более 4 рендеров |
| http.listen_addr / base_path | 0.0.0.0:3000 / /api; IPv6 в квадратных скобках |
| startup.precheck | включён, уведомление в чат; флаги фатальных ошибок Telegram/чата false |
| nodes | до 100 записей; уникальные имена/токены, enabled, host и port |

Переопределения узла: interval_sec, timeout_sec, down_after, up_after, а также degraded.slow_connect_ms, agent_stale_sec, cpu_high_pct. Имя — латиница, цифры, точка, дефис или подчёркивание (1–80); порт 1–65535. Бюджет графиков — до 5000 бакетов на ряд, 100000 слотов суммарно и 100000 исходных измерений на график. Таймаут до 120 секунд. Недопустимые значения отклоняются.

`/reload` применяет nodes, checker и metrics; изменения Telegram, storage, HTTP и startup требуют рестарта. Невалидный конфиг и неудачная синхронизация БД не заменяют действующий конфиг. Очистка запускается сразу после reload. Уменьшение retention удаляет старые записи; предварительно создай резервную копию. При смене идентичности узла состояние сбрасывается, история по имени сохраняется. Compose healthcheck рассчитан на внутренний порт 3000; внешний порт меняй через HTTP_PORT, не listen_addr.
