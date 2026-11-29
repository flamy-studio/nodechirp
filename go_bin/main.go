// SPDX-License-Identifier: Apache-2.0
// main.go
package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"nodechirp-agent/internal/collector"
	"nodechirp-agent/internal/config"
	"nodechirp-agent/internal/sender"
)

var (
	showVersion   = flag.Bool("version", false, "Print version and exit")
	configFile    = flag.String("config", "config.json", "Path to config file")
	once          = flag.Bool("once", false, "Run once and exit")
	exampleConfig = flag.Bool("example-config", false, "Generate config.example.json and exit")
)

func main() {
	flag.Parse()
	if *showVersion {
		fmt.Printf("NodeChirp Agent %s (%s, %s)\n", version, commit, buildTime)
		return
	}

	if *exampleConfig {
		if err := config.SaveExample("config.example.json"); err != nil {
			log.Fatalf("Failed to create example config: %v", err)
		}
		log.Println("Created example config: config.example.json")
		return
	}

	// Загрузить конфигурацию
	cfg, err := config.Load(*configFile)
	if err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}

	// Создать сборщик метрик
	metricsCollector := collector.New(cfg)

	// Создать отправитель
	metricsSender := sender.New(cfg)

	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()

	// Обработка сигналов завершения

	if *once {
		// Режим однократного запуска
		log.Println("Running once...")
		metrics, err := metricsCollector.Collect()
		if err != nil {
			log.Fatalf("Failed to collect metrics: %v", err)
		}

		if err := metricsSender.Send(ctx, metrics); err != nil {
			log.Fatalf("Failed to send metrics: %v", err)
		}

		log.Println("Done")
		return
	}

	// Непрерывный режим
	log.Printf("Starting agent for node: %s", cfg.NodeName)
	log.Printf("Sending metrics every %v", cfg.Interval)

	ticker := time.NewTicker(cfg.Interval)
	defer ticker.Stop()

	// Первый сбор сразу при старте
	if err := collectAndSend(ctx, metricsCollector, metricsSender); err != nil {
		log.Printf("Error: %v", err)
	}

	for {
		select {
		case <-ticker.C:
			if err := collectAndSend(ctx, metricsCollector, metricsSender); err != nil {
				log.Printf("Error: %v", err)
			}
		case <-ctx.Done():
			log.Println("Shutting down...")
			cancel()
			return
		}
	}
}

func collectAndSend(ctx context.Context, c *collector.Collector, s *sender.Sender) error {
	metrics, err := c.Collect()
	if err != nil {
		return fmt.Errorf("collect metrics: %w", err)
	}

	if err := s.Send(ctx, metrics); err != nil {
		return fmt.Errorf("send metrics: %w", err)
	}

	return nil
}
