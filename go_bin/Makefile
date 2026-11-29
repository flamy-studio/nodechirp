# Makefile
.PHONY: build clean install example-config build-linux build-all test

BINARY_NAME=nodechirp-agent
VERSION?=0.8.0
COMMIT=$(shell git rev-parse --short HEAD 2>/dev/null || echo "unknown")
BUILD_TIME=$(shell date -u '+%Y-%m-%d_%H:%M:%S')
LDFLAGS=-ldflags "-X main.version=$(VERSION) -X main.commit=$(COMMIT) -X main.buildTime=$(BUILD_TIME)"

build:
	@mkdir -p bin
	@echo "Building $(BINARY_NAME)..."
	@go build $(LDFLAGS) -o bin/$(BINARY_NAME) .

build-linux:
	@mkdir -p bin
	@echo "Building $(BINARY_NAME) for Linux (amd64)..."
	@CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build $(LDFLAGS) -o bin/$(BINARY_NAME)-linux-amd64 .
	@echo "Building $(BINARY_NAME) for Linux (arm64)..."
	@CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build $(LDFLAGS) -o bin/$(BINARY_NAME)-linux-arm64 .
	@echo "Building $(BINARY_NAME) for Linux (386)..."
	@CGO_ENABLED=0 GOOS=linux GOARCH=386 go build $(LDFLAGS) -o bin/$(BINARY_NAME)-linux-386 .

build-all: build-linux
	@echo "Building $(BINARY_NAME) for Windows (amd64)..."
	@CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build $(LDFLAGS) -o bin/$(BINARY_NAME)-windows-amd64.exe .
	@echo "Building $(BINARY_NAME) for Darwin (amd64)..."
	@CGO_ENABLED=0 GOOS=darwin GOARCH=amd64 go build $(LDFLAGS) -o bin/$(BINARY_NAME)-darwin-amd64 .

clean:
	@rm -rf bin/
	@echo "Cleaned"

install: build
	@sudo cp bin/$(BINARY_NAME) /usr/local/bin/
	@echo "Installed to /usr/local/bin/$(BINARY_NAME)"

example-config:
	@go run . -example-config
	@echo "Created example config: config.example.json"

test:
	@go test -v ./...

.PHONY: version
version:
	@echo "Version: $(VERSION)"
	@echo "Commit: $(COMMIT)"
	@echo "Build time: $(BUILD_TIME)"
