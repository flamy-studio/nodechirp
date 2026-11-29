// SPDX-License-Identifier: Apache-2.0
package collector

import (
	"encoding/json"
	"testing"
)

func TestZeroMetricIsNotOmitted(t *testing.T) {
	zero := float64(0)
	bytes := uint64(0)
	b, err := json.Marshal(Metrics{CPUPercent: &zero, NetRxBytes: &bytes})
	if err != nil {
		t.Fatal(err)
	}
	var m map[string]any
	if err = json.Unmarshal(b, &m); err != nil {
		t.Fatal(err)
	}
	if m["cpu"] != float64(0) || m["net_rx_total"] != float64(0) {
		t.Fatal(string(b))
	}
	if _, ok := m["ram"]; ok {
		t.Fatal("missing metric should not appear")
	}
}
