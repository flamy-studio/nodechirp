// SPDX-License-Identifier: Apache-2.0
// internal/sender/sender.go
package sender

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math/rand"
	"net/http"
	"time"

	"nodechirp-agent/internal/collector"
	"nodechirp-agent/internal/config"
)

type Sender struct {
	config *config.Config
	client *http.Client
}

func New(cfg *config.Config) *Sender {
	return &Sender{
		config: cfg,
		client: &http.Client{
			Timeout:       cfg.Timeout,
			CheckRedirect: func(req *http.Request, via []*http.Request) error { return http.ErrUseLastResponse },
		},
	}
}

func (s *Sender) Send(ctx context.Context, metrics *collector.Metrics) error {
	// Сериализовать метрики в JSON
	data, err := json.Marshal(metrics)
	if err != nil {
		return fmt.Errorf("marshal metrics: %w", err)
	}

	var lastErr error
	for attempt := 1; attempt <= s.config.RetryMaxAttempts; attempt++ {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		err = s.sendOnce(ctx, data)
		if err == nil {
			fmt.Printf("[%s] Metrics sent successfully (attempt=%d)\n",
				time.Now().Format("2006-01-02 15:04:05"),
				attempt,
			)
			return nil
		}

		lastErr = err
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if attempt >= s.config.RetryMaxAttempts {
			break
		}

		if !s.isRetryable(err) {
			break
		}

		delay := s.backoff(attempt)
		fmt.Printf("[%s] Send failed (attempt=%d/%d): %v; retry in %s\n",
			time.Now().Format("2006-01-02 15:04:05"),
			attempt,
			s.config.RetryMaxAttempts,
			err,
			delay,
		)

		timer := time.NewTimer(delay)
		select {
		case <-ctx.Done():
			timer.Stop()
			return fmt.Errorf("send canceled: %w", ctx.Err())
		case <-timer.C:
		}
	}

	return fmt.Errorf("send failed after %d attempts: %w", s.config.RetryMaxAttempts, lastErr)
}

func (s *Sender) sendOnce(ctx context.Context, data []byte) error {
	// Сформировать HTTP-запрос
	req, err := http.NewRequestWithContext(
		ctx,
		"POST",
		s.config.ServerURL,
		bytes.NewReader(data),
	)
	if err != nil {
		return fmt.Errorf("create request: %w", err)
	}

	// Установить обязательные заголовки
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+s.config.Token)
	req.Header.Set("User-Agent", "NodeChirp-Agent/0.8.0")

	resp, err := s.client.Do(req)
	if err != nil {
		return fmt.Errorf("http request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("server returned %s", resp.Status)
	}

	return nil
}

func (s *Sender) isRetryable(err error) bool {
	if err == nil {
		return false
	}

	if errors.Is(err, context.Canceled) {
		return false
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return true
	}

	var netErr interface{ Timeout() bool }
	if errors.As(err, &netErr) && netErr.Timeout() {
		return true
	}

	var statusCode int
	if _, scanErr := fmt.Sscanf(err.Error(), "server returned %d", &statusCode); scanErr == nil {
		if statusCode == http.StatusTooManyRequests {
			return true
		}

		retry5xx := s.config.RetryOn5xx != nil && *s.config.RetryOn5xx
		if retry5xx && statusCode >= 500 && statusCode <= 599 {
			return true
		}

		return false
	}

	return true
}

func (s *Sender) backoff(attempt int) time.Duration {
	base := s.config.RetryBaseMs
	max := s.config.RetryMaxMs

	delayMs := base << (attempt - 1)
	if delayMs > max {
		delayMs = max
	}

	jitter := s.config.RetryJitterMs
	if jitter > 0 {
		delta := rand.Intn(jitter + 1)
		delayMs += delta
		if delayMs > max {
			delayMs = max
		}
	}

	return time.Duration(delayMs) * time.Millisecond
}
