// SPDX-License-Identifier: Apache-2.0
package config

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoad(t *testing.T) {
	for _, tc := range []struct {
		name, url, extra string
		ok               bool
	}{
		{"https", "https://monitor.example.com/api/ingest", "", true},
		{"loopback", "http://127.0.0.1:3000/api/ingest", "", true},
		{"plain remote", "http://monitor.example.com/api/ingest", "", false},
		{"negative", "https://monitor.example.com/api/ingest", `,"interval_sec":-1`, false},
		{"all disabled", "https://monitor.example.com/api/ingest", `,"collect_cpu":false,"collect_memory":false,"collect_disk":false,"collect_network":false`, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			p := filepath.Join(t.TempDir(), "config.json")
			if err := os.WriteFile(p, []byte(`{"node_name":"node-1","token":"test-only-token-00000001","server_url":"`+tc.url+`"`+tc.extra+`}`), 0600); err != nil {
				t.Fatal(err)
			}
			c, err := Load(p)
			if (err == nil) != tc.ok {
				t.Fatalf("unexpected error: %v", err)
			}
			if err == nil && !c.CollectCPU {
				t.Fatal("default CPU disabled")
			}
		})
	}
}
func TestExampleDoesNotOverwrite(t *testing.T) {
	p := filepath.Join(t.TempDir(), "config.json")
	if err := SaveExample(p); err != nil {
		t.Fatal(err)
	}
	if err := SaveExample(p); err == nil {
		t.Fatal("overwrote existing config")
	}
}
