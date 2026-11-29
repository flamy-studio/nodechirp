// SPDX-License-Identifier: Apache-2.0
package sender

import (
	"context"
	"net/http"
	"net/http/httptest"
	"nodechirp-agent/internal/collector"
	"nodechirp-agent/internal/config"
	"sync/atomic"
	"testing"
	"time"
)

func TestDoesNotFollowRedirect(t *testing.T) {
	var called atomic.Bool
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { called.Store(true) }))
	defer target.Close()
	origin := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { http.Redirect(w, r, target.URL, 307) }))
	defer origin.Close()
	s := New(&config.Config{ServerURL: origin.URL, Token: "test-only-token-00000001", Timeout: time.Second, RetryMaxAttempts: 1})
	if s.Send(context.Background(), &collector.Metrics{}) == nil {
		t.Fatal("redirect accepted")
	}
	if called.Load() {
		t.Fatal("redirect followed")
	}
}
