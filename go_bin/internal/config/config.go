// SPDX-License-Identifier: Apache-2.0
// internal/config/config.go
package config

import (
	"encoding/json"
	"fmt"
	"net"
	"net/url"
	"os"
	"strings"
	"time"
)

type Config struct {
	// Основные настройки
	NodeName    string        `json:"node_name"`
	ServerURL   string        `json:"server_url"`
	Token       string        `json:"token"`
	IntervalSec int           `json:"interval_sec"`
	TimeoutSec  int           `json:"timeout_sec"`
	Interval    time.Duration `json:"-"`
	Timeout     time.Duration `json:"-"`

	RetryMaxAttempts int   `json:"retry_max_attempts"`
	RetryBaseMs      int   `json:"retry_base_ms"`
	RetryMaxMs       int   `json:"retry_max_ms"`
	RetryJitterMs    int   `json:"retry_jitter_ms"`
	RetryOn5xx       *bool `json:"retry_on_5xx"`

	// Флаги сбора метрик
	CollectCPU     bool `json:"collect_cpu"`
	CollectMemory  bool `json:"collect_memory"`
	CollectDisk    bool `json:"collect_disk"`
	CollectNetwork bool `json:"collect_network"`

	// Точки монтирования диска для мониторинга
	DiskMountPoints []string `json:"disk_mount_points"`

	// Сетевые интерфейсы для мониторинга
	NetworkInterfaces []string `json:"network_interfaces"`
}

func Load(path string) (*Config, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read config file: %w", err)
	}

	cfg := Config{CollectCPU: true, CollectMemory: true, CollectDisk: true, CollectNetwork: true}
	if err := json.Unmarshal(data, &cfg); err != nil {
		return nil, fmt.Errorf("parse config: %w", err)
	}

	// Валидация
	if cfg.NodeName == "" || len(cfg.NodeName) > 80 {
		return nil, fmt.Errorf("node_name is required")
	}
	if cfg.ServerURL == "" {
		return nil, fmt.Errorf("server_url is required")
	}
	if cfg.Token == "" {
		return nil, fmt.Errorf("token is required")
	}
	if cfg.IntervalSec < 0 || cfg.TimeoutSec < 0 || cfg.RetryMaxAttempts < 0 || cfg.RetryBaseMs < 0 || cfg.RetryMaxMs < 0 {
		return nil, fmt.Errorf("negative timing setting")
	}
	if cfg.IntervalSec == 0 {
		cfg.IntervalSec = 60 // значение по умолчанию: 1 минута
	}
	if cfg.TimeoutSec == 0 {
		cfg.TimeoutSec = 10 // значение по умолчанию: 10 секунд
	}
	if cfg.RetryMaxAttempts == 0 {
		cfg.RetryMaxAttempts = 4
	}
	if cfg.RetryBaseMs == 0 {
		cfg.RetryBaseMs = 500
	}
	if cfg.RetryMaxMs == 0 {
		cfg.RetryMaxMs = 8000
	}
	if cfg.RetryJitterMs < 0 {
		cfg.RetryJitterMs = 0
	}
	if cfg.RetryOn5xx == nil {
		v := true
		cfg.RetryOn5xx = &v
	}

	if !cfg.CollectCPU && !cfg.CollectMemory && !cfg.CollectDisk && !cfg.CollectNetwork {
		return nil, fmt.Errorf("at least one metric must be enabled")
	}
	u, err := url.Parse(cfg.ServerURL)
	if err != nil || u.Hostname() == "" || u.User != nil || u.Fragment != "" || u.RawQuery != "" {
		return nil, fmt.Errorf("invalid server_url")
	}
	ip := net.ParseIP(u.Hostname())
	if u.Scheme != "https" && !(u.Scheme == "http" && (strings.EqualFold(u.Hostname(), "localhost") || (ip != nil && ip.IsLoopback()))) {
		return nil, fmt.Errorf("server_url requires HTTPS except loopback HTTP")
	}
	if strings.HasPrefix(cfg.Token, "REPLACE_WITH_") || len(cfg.Token) < 16 || len(cfg.Token) > 512 || strings.ContainsAny(cfg.Token, " \r\n\t") {
		return nil, fmt.Errorf("invalid token")
	}
	if cfg.IntervalSec > 86400 || cfg.TimeoutSec > 120 || cfg.RetryMaxAttempts > 10 || cfg.RetryMaxMs > 60000 || cfg.RetryBaseMs > cfg.RetryMaxMs || cfg.RetryJitterMs > 60000 {
		return nil, fmt.Errorf("retry or timing settings out of range")
	}

	cfg.Interval = time.Duration(cfg.IntervalSec) * time.Second
	cfg.Timeout = time.Duration(cfg.TimeoutSec) * time.Second

	// Если точки монтирования не указаны — мониторить корень по умолчанию
	if len(cfg.DiskMountPoints) == 0 {
		cfg.DiskMountPoints = []string{"/"}
	}

	return &cfg, nil
}

// SaveExample создаёт пример файла конфигурации
func SaveExample(path string) error {
	cfg := Config{
		NodeName:    "node-1",
		ServerURL:   "https://monitor.example.com/api/ingest",
		Token:       "REPLACE_WITH_RANDOM_NODE_1_TOKEN",
		IntervalSec: 60,
		TimeoutSec:  10,
		Interval:    60 * time.Second,
		Timeout:     10 * time.Second,

		RetryMaxAttempts: 4,
		RetryBaseMs:      500,
		RetryMaxMs:       8000,
		RetryJitterMs:    300,
		RetryOn5xx:       boolPtr(true),

		CollectCPU:     true,
		CollectMemory:  true,
		CollectDisk:    true,
		CollectNetwork: true,

		DiskMountPoints:   []string{"/", "/data"},
		NetworkInterfaces: []string{"eth0", "ens3"},
	}

	data, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}

	file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return err
	}
	defer file.Close()
	_, err = file.Write(data)
	return err
}

func boolPtr(v bool) *bool {
	return &v
}
