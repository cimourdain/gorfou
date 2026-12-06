# The template's make targets: every local development, test, lint, build and docs command, run with
# the project's pinned toolchains. `make` (or `make help`) lists the targets.
#
# The root Makefile includes this file and adds the repository's own targets. A template update
# replaces it: don't edit it in a repository created from the template. Every path is relative to the
# repository's root, where make runs.
#
# Node: the major version is read from package.json's "engines.node". When nvm has it installed
# (`nvm install <major>`) it is selected for the command, no `nvm use` needed first; otherwise the
# `node` of $PATH is used if it is recent enough. pnpm must be on $PATH.
#
# Rust: the version is read from rust-toolchain.toml. rustup applies that pin by itself; a Rust
# installed without rustup ignores it, so a different version only prints a warning.

SHELL := /bin/bash

NODE_MAJOR := $(shell sed -nE 's/.*"node":[[:space:]]*"[^0-9"]*([0-9]+).*/\1/p' package.json)
RUST_VERSION := $(shell sed -nE 's/^[[:space:]]*channel[[:space:]]*=[[:space:]]*"([^"]+)".*/\1/p' rust-toolchain.toml)
ifeq ($(NODE_MAJOR),)
$(error Cannot read the Node version from package.json's "engines.node")
endif
ifeq ($(RUST_VERSION),)
$(error Cannot read the Rust version from rust-toolchain.toml's "channel")
endif

# The application folder: app.identity.json's "appFolder", the package name by default. It holds
# the application's Tauri configuration, capabilities and icons.
BINARY_NAME := $(shell sed -nE 's/.*"packageName":[[:space:]]*"([^"]+)".*/\1/p' app.identity.json)
APP_FOLDER := $(or $(shell sed -nE 's/.*"appFolder":[[:space:]]*"([^"]+)".*/\1/p' app.identity.json),$(BINARY_NAME))

# What the local build is called: its binary (Windows, renamed after the package by the Tauri CLI)
# and its app bundle (macOS, with spaces). The Cargo workspace's target folder is at the root.
LOCAL_PRODUCT_NAME := $(shell sed -nE 's/.*"productName":[[:space:]]*"([^"]+)".*/\1/p' $(APP_FOLDER)/backend/tauri.local.conf.json 2>/dev/null)
TARGET_DIR := $(or $(CARGO_TARGET_DIR),target)
WINDOWS_EXE := $(TARGET_DIR)/release/$(BINARY_NAME).exe
MAC_APP := $(TARGET_DIR)/release/bundle/macos/$(LOCAL_PRODUCT_NAME).app

# Where nvm is installed; an already-exported $NVM_DIR wins.
NVM_DIR ?= $(HOME)/.nvm

# Put before every Node command of a recipe. The nvm bin directory goes first in $PATH, so that
# another version manager's shims can't win over it.
WITH_NODE = if [ -s "$(NVM_DIR)/nvm.sh" ]; then \
		. "$(NVM_DIR)/nvm.sh" --no-use; \
		if node_bin="$$(nvm which $(NODE_MAJOR) 2>/dev/null)"; then PATH="$$(dirname "$$node_bin"):$$PATH"; fi; \
	fi; \
	node_major="$$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null)"; \
	if [ "$${node_major:-0}" -lt $(NODE_MAJOR) ]; then \
		echo "Node $(NODE_MAJOR) or later is required (package.json engines.node), found: $$(node -v 2>/dev/null || echo none). Install it with: nvm install $(NODE_MAJOR)" >&2; \
		exit 1; \
	fi; \
	if ! command -v pnpm >/dev/null; then echo "pnpm is required and was not found in PATH." >&2; exit 1; fi

# The crates the Rust checks and tests cover: every member of the repository's Cargo workspace (the
# root Cargo.toml), built with its Cargo.lock and target folder. They are the template's Tauri
# project (gorfou/backend/host/) and plugin (gorfou/backend/plugin/), the application folder's
# crate, and the crates a repository adds to the workspace's members. rustfmt covers them too
# (`--all`).
CARGO_SELECT := --workspace
# The template plugin's optional database implementations, which no other crate enables, checked too.
CARGO_OPTIONAL := -p tauri-plugin-template --all-features
# Runs the Tauri CLI with the application folder's configuration (see the script).
TAURI := node gorfou/scripts/tauri.mjs
# The icon generator is a crate of its own, outside any Cargo workspace.
ICON_MANIFEST := --manifest-path gorfou/tools/icon-generator/Cargo.toml
# The application folder's resources: the values file of the flavors' icons, the SVG it writes for
# each flavor (<flavor>:<file in resources/>) and each flavor's icons folder, which the Tauri configs
# use. Then the files of `tauri icon` they use, and the gitignored scratch folder `tauri icon`
# writes in, as it makes many more files than those. It writes the entries of icon.icns in a random
# order: they are sorted, so that an unchanged icon gives an unchanged file.
ICON_RESOURCES := $(APP_FOLDER)/resources
ICON_VALUES := $(ICON_RESOURCES)/app-icons.toml
ICON_SOURCES := release:app-icon.svg local:app-icon-local.svg dev:app-icon-dev.svg
ICON_FILES := 32x32.png 128x128.png 128x128@2x.png icon.icns icon.ico
ICON_SCRATCH := gorfou/tools/icon-generator/target/tauri-icon

# What `lint` and `lint-check` both run after ESLint: none of these rewrites a file. The template's
# scripts are called directly, not through package.json, which an update doesn't write.
LINT_CHECKS = pnpm lint:identity && node gorfou/scripts/template-checksums.mjs && pnpm lint:md \
	&& cargo fmt --all --check \
	&& cargo clippy $(CARGO_SELECT) --all-targets -- -D warnings \
	&& cargo clippy $(CARGO_OPTIONAL) --all-targets -- -D warnings \
	&& cargo fmt $(ICON_MANIFEST) --check \
	&& cargo clippy $(ICON_MANIFEST) --all-targets -- -D warnings

# The OS checks, run before anything is built.
REQUIRE_LINUX = if [ "$$(uname -s)" != "Linux" ]; then echo "$@ only works on Linux." >&2; exit 1; fi
REQUIRE_WINDOWS = if [ "$$OS" != "Windows_NT" ]; then echo "$@ only works on Windows." >&2; exit 1; fi
REQUIRE_MAC = if [ "$$(uname -s)" != "Darwin" ]; then echo "$@ only works on macOS." >&2; exit 1; fi

.DEFAULT_GOAL := help

.PHONY: help check-rust install template-setup template-update icon-fonts icons tests lint lint-check typecheck run-dev docs-dev \
	build-system-unpacked build-linux build-win run-build-win build-mac run-build-mac build-android build-docs \
	run-build-docs

# Reads every Makefile make loaded, so that the repository's own targets are listed too.
help: ## List the targets
	@awk -F ':.*## ' '/^[a-zA-Z0-9_-]+:.*## / { printf "  %-23s %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

check-rust:
	@if ! command -v cargo >/dev/null || ! rust_found="$$(rustc --version)"; then \
		echo "Rust $(RUST_VERSION) is required (rust-toolchain.toml): cargo and rustc must be in PATH." >&2; \
		exit 1; \
	fi; \
	case "$(RUST_VERSION)" in [0-9]*) \
		case "$$rust_found" in "rustc $(RUST_VERSION)"|"rustc $(RUST_VERSION)"[.\ -]*) ;; \
			*) echo "Warning: rust-toolchain.toml pins Rust $(RUST_VERSION), found: $$rust_found." >&2 ;; \
		esac ;; \
	esac

install: check-rust ## Install the dependencies
	@$(WITH_NODE); pnpm install

# Once, in a copy of the template, after editing app.identity.json. Needs no `make install`.
template-setup: ## Turn a copy of the template into your project, once app.identity.json is edited
	@$(WITH_NODE); node gorfou/scripts/template-setup.mjs

# VERSION and TEMPLATE_SOURCE reach the script as environment variables, which make sets from its
# command line. The script replaces this file: make has already read it.
template-update: ## Bring a template version: make template-update VERSION=vX.Y.Z
	@$(WITH_NODE); node gorfou/scripts/template-update.mjs --version "$$VERSION"

icon-fonts: ## Download the icon generator's fonts, which the repository doesn't carry
	@$(WITH_NODE); node gorfou/scripts/fetch-icon-fonts.mjs

icons: check-rust icon-fonts ## Regenerate the flavors' icons from the application folder's resources/app-icons.toml
	@$(WITH_NODE); \
	set -e; \
	cargo run --release $(ICON_MANIFEST) -- --config $(ICON_VALUES); \
	for source in $(ICON_SOURCES); do \
		flavor="$${source%%:*}"; \
		pnpm tauri icon "$(ICON_RESOURCES)/$${source#*:}" -o "$(ICON_SCRATCH)/$$flavor"; \
		node gorfou/scripts/sort-icns.mjs "$(ICON_SCRATCH)/$$flavor/icon.icns"; \
		mkdir -p "$(ICON_RESOURCES)/icons-$$flavor"; \
		for file in $(ICON_FILES); do cp "$(ICON_SCRATCH)/$$flavor/$$file" "$(ICON_RESOURCES)/icons-$$flavor/$$file"; done; \
	done

tests: check-rust icon-fonts ## Run the frontend, script and Rust tests
	@$(WITH_NODE); pnpm test && pnpm test:scripts && cargo test $(CARGO_SELECT) \
		&& cargo test $(CARGO_OPTIONAL) && cargo test $(ICON_MANIFEST)

lint: check-rust ## ESLint (fixes files), rustfmt, clippy, identity sync and Markdown checks
	@$(WITH_NODE); pnpm lint && $(LINT_CHECKS)

lint-check: check-rust ## Same checks as lint, without fixing any file (what the CI runs)
	@$(WITH_NODE); pnpm lint:check && $(LINT_CHECKS)

typecheck: check-rust ## Type check the frontend (vue-tsc) and the Rust crates (cargo check)
	@$(WITH_NODE); pnpm typecheck && cargo check $(CARGO_SELECT) --all-targets \
		&& cargo check $(CARGO_OPTIONAL) --all-targets \
		&& cargo check $(ICON_MANIFEST) --all-targets

run-dev: check-rust ## Run the app in development (dev flavor)
	@$(WITH_NODE); $(TAURI) dev --flavor dev

docs-dev: ## Serve the documentation with live reload
	@$(WITH_NODE); pnpm docs:dev

build-system-unpacked: check-rust ## Build the app for this system, without packages (local flavor)
	@$(WITH_NODE); $(TAURI) build --flavor local --no-bundle

build-linux: ## Build the Linux packages (local flavor, on Linux only)
	@$(REQUIRE_LINUX)
	@$(MAKE) --no-print-directory check-rust
	@$(WITH_NODE); $(TAURI) build --flavor local

build-win: ## Build the Windows installers and portable archive (local flavor, on Windows only)
	@$(REQUIRE_WINDOWS)
	@$(MAKE) --no-print-directory check-rust
	@$(WITH_NODE); $(TAURI) build --flavor local && node gorfou/scripts/portable-archive.mjs --flavor local

# From a shell such as Git Bash: `start` opens the app detached from the terminal.
run-build-win: ## Build the Windows installers, then run the app (on Windows only)
	@$(REQUIRE_WINDOWS)
	@$(MAKE) --no-print-directory build-win
	@cmd.exe //c start "" "$(subst /,\,$(WINDOWS_EXE))"

build-mac: ## Build the macOS app and disk image (local flavor, on macOS only)
	@$(REQUIRE_MAC)
	@$(MAKE) --no-print-directory check-rust
	@$(WITH_NODE); $(TAURI) build --flavor local

run-build-mac: ## Build the macOS app, then run it (on macOS only)
	@$(REQUIRE_MAC)
	@$(MAKE) --no-print-directory build-mac
	@open "$(MAC_APP)"

build-android: ## Not available yet: Android is not initialized
	@echo "build-android is not available yet: the Android project is not initialized (Story AND in TODO.md)." >&2
	@exit 1

build-docs run-build-docs: export APP_BUILD := local

build-docs: ## Build the documentation site (local flavor)
	@$(WITH_NODE); pnpm docs:build

run-build-docs: build-docs ## Build the documentation site, then serve it
	@$(WITH_NODE); pnpm docs:preview
