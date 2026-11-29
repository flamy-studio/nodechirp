// SPDX-License-Identifier: Apache-2.0
// internal/collector/collector.go
package collector

import (
	"fmt"
	"time"

	"nodechirp-agent/internal/config"

	"github.com/shirou/gopsutil/v4/cpu"
	"github.com/shirou/gopsutil/v4/disk"
	"github.com/shirou/gopsutil/v4/host"
	"github.com/shirou/gopsutil/v4/mem"
	"github.com/shirou/gopsutil/v4/net"
)

type Metrics struct {
	NodeName  string `json:"node"`
	Timestamp int64  `json:"ts"`

	CPUPercent  *float64 `json:"cpu,omitempty"`
	RAMPercent  *float64 `json:"ram,omitempty"`
	DiskPercent *float64 `json:"disk,omitempty"`

	NetRxBytes *uint64 `json:"net_rx_total,omitempty"`
	NetTxBytes *uint64 `json:"net_tx_total,omitempty"`

	// Дополнительная информация о хосте для диагностики
	Hostname string `json:"-"`
	OS       string `json:"-"`
}

type Collector struct {
	config *config.Config

	// Зарезервировано для будущих расчётов сетевых дельт
	lastNetRx   uint64
	lastNetTx   uint64
	lastNetTime time.Time
}

func New(cfg *config.Config) *Collector {
	return &Collector{
		config: cfg,
	}
}

func (c *Collector) Collect() (*Metrics, error) {
	metrics := &Metrics{
		NodeName:  c.config.NodeName,
		Timestamp: time.Now().Unix(),
	}

	// Сбор информации о хосте (для логов)
	if hostInfo, err := host.Info(); err == nil {
		metrics.Hostname = hostInfo.Hostname
		metrics.OS = fmt.Sprintf("%s %s", hostInfo.OS, hostInfo.PlatformVersion)
	}

	// CPU
	if c.config.CollectCPU {
		if percent, err := c.getCPUPercent(); err == nil {
			metrics.CPUPercent = &percent
		} else {
			fmt.Printf("Warning: failed to get CPU stats: %v\n", err)
		}
	}

	// Память
	if c.config.CollectMemory {
		if percent, err := c.getMemoryPercent(); err == nil {
			metrics.RAMPercent = &percent
		} else {
			fmt.Printf("Warning: failed to get memory stats: %v\n", err)
		}
	}

	// Диск
	if c.config.CollectDisk {
		if percent, err := c.getDiskPercent(); err == nil {
			metrics.DiskPercent = &percent
		} else {
			fmt.Printf("Warning: failed to get disk stats: %v\n", err)
		}
	}

	// Сеть
	if c.config.CollectNetwork {
		if rx, tx, err := c.getNetworkStats(); err == nil {
			metrics.NetRxBytes = &rx
			metrics.NetTxBytes = &tx
		} else {
			fmt.Printf("Warning: failed to get network stats: %v\n", err)
		}
	}

	if metrics.CPUPercent == nil && metrics.RAMPercent == nil && metrics.DiskPercent == nil && metrics.NetRxBytes == nil && metrics.NetTxBytes == nil {
		return nil, fmt.Errorf("no metrics collected")
	}
	return metrics, nil
}

func (c *Collector) getCPUPercent() (float64, error) {
	// Измерение загрузки CPU на коротком интервале
	percents, err := cpu.Percent(100*time.Millisecond, false)
	if err != nil {
		return 0, err
	}
	if len(percents) == 0 {
		return 0, fmt.Errorf("no CPU data")
	}
	return percents[0], nil
}

func (c *Collector) getMemoryPercent() (float64, error) {
	v, err := mem.VirtualMemory()
	if err != nil {
		return 0, err
	}
	return v.UsedPercent, nil
}

func (c *Collector) getDiskPercent() (float64, error) {
	var maxUsedPercent float64
	var mountCount int

	for _, mount := range c.config.DiskMountPoints {
		usage, err := disk.Usage(mount)
		if err != nil {
			fmt.Printf("Warning: failed to get disk usage for %s: %v\n", mount, err)
			continue
		}
		if usage.UsedPercent > maxUsedPercent {
			maxUsedPercent = usage.UsedPercent
		}
		mountCount++
	}

	if mountCount == 0 {
		return 0, fmt.Errorf("no disk mounts available")
	}

	return maxUsedPercent, nil
}

func (c *Collector) getNetworkStats() (rx uint64, tx uint64, err error) {
	stats, err := net.IOCounters(true) // true = по интерфейсам
	if err != nil {
		return 0, 0, err
	}

	var totalRx, totalTx uint64
	interfaces := make(map[string]bool)

	// Построить lookup-карту выбранных интерфейсов
	for _, iface := range c.config.NetworkInterfaces {
		interfaces[iface] = true
	}

	// Суммировать только выбранные интерфейсы
	matched := 0
	for _, stat := range stats {
		// Если список интерфейсов пустой — учитывать все
		if len(interfaces) == 0 || interfaces[stat.Name] {
			matched++
			totalRx += stat.BytesRecv
			totalTx += stat.BytesSent
		}
	}

	if matched == 0 {
		return 0, 0, fmt.Errorf("no matching network interfaces")
	}
	return totalRx, totalTx, nil
}
