# Installation

The packages are attached to the
[latest release](https://github.com/%REPOSITORY%/releases/latest) (earlier versions are in the
[releases](https://github.com/%REPOSITORY%/releases)). Nothing is built on your computer. No code
signing is set up for them, so Windows and macOS may warn you before the first start.

## Package names

Tauri names the packages after the app's display name. In the patterns below, `<version>` stands
for the release's version number:

| System                          | File name                               |
| ------------------------------- | --------------------------------------- |
| Linux (AppImage)                | `%APP_NAME%_<version>_amd64.AppImage`   |
| Linux (Debian, Ubuntu)          | `%APP_NAME%_<version>_amd64.deb`        |
| Linux (Fedora and kin)          | `%APP_NAME%-<version>-1.x86_64.rpm`     |
| Windows (installer)             | `%APP_NAME%_<version>_x64-setup.exe`    |
| Windows (MSI)                   | `%APP_NAME%_<version>_x64_en-US.msi`    |
| Windows (portable)              | `%APP_NAME%_<version>_x64-portable.zip` |
| macOS (Apple Silicon and Intel) | `%APP_NAME%_<version>_universal.dmg`    |
| Android (APK, not built yet)    | `app-universal-release.apk`             |

- **Spaces in the name.** GitHub renames uploaded files that have special characters: a space in
  the app's name usually shows as a period in the downloaded file's name. The scripts only look at
  the end of the name, so they work either way. When you type a file name that has spaces, put it
  between quotes.
- **Flavors.** Releases hold the release flavor only. A package you build yourself is of the local
  flavor, and its name contains `%APP_NAME% - Local Build`. See
  [Build flavors](../../contributing/local-usage.md#build-flavors).
- **Processors.** The Linux and Windows packages are for 64-bit x86 (Intel or AMD) only. The macOS
  disk image is universal: it runs on Apple Silicon and Intel Macs.

## Linux

**Prerequisites:**

- A 64-bit x86 computer.
- A distribution as recent as Ubuntu 24.04: the packages are built on it, and may not start on
  older ones.
- `curl`.
- FUSE 2, which AppImages need to start (the package is often called `libfuse2` or `fuse2`).
- `~/.local/bin` in your `PATH` (`echo $PATH` shows it; if it isn't there, add
  `export PATH="$HOME/.local/bin:$PATH"` to your shell's profile and open a new terminal).
- %APP_NAME% is not running.

The script downloads the AppImage of the latest release, saves it as
`~/.local/bin/%PACKAGE_NAME%` and starts it. It asks before overwriting an existing file. Change
`EXECUTABLES_PATH` to install it in another folder of your `PATH`.

```sh
EXECUTABLES_PATH=~/.local/bin
(
  set -e
  target="$EXECUTABLES_PATH/%PACKAGE_NAME%"
  case ":$PATH:" in
    *":$EXECUTABLES_PATH:"*) ;;
    *)
      echo "$EXECUTABLES_PATH is not in your PATH. Nothing was installed." >&2
      exit 1
      ;;
  esac
  if [ "$(uname -m)" != x86_64 ]; then
    echo "This script only installs the 64-bit x86 package. Nothing was installed." >&2
    exit 1
  fi
  echo "Looking for the latest release of %REPOSITORY%"
  if ! release=$(curl -fsSL "https://api.github.com/repos/%REPOSITORY%/releases/latest"); then
    echo "No release found for %REPOSITORY%, or GitHub could not be reached. Nothing was installed." >&2
    exit 1
  fi
  url=$(printf '%s\n' "$release" |
    grep -o 'https://[^"]*/releases/download/[^"]*_amd64\.AppImage"' | head -n 1 | tr -d '"') || true
  if [ -z "$url" ]; then
    echo "The latest release has no file ending in _amd64.AppImage. Nothing was installed." >&2
    exit 1
  fi
  if [ -e "$target" ]; then
    printf '%s already exists. Overwrite it? [y/N] ' "$target"
    read -r answer
    case "$answer" in
      [yY] | [yY][eE][sS]) ;;
      *)
        echo "Nothing was changed."
        exit 1
        ;;
    esac
  fi
  download=$(mktemp -d)
  trap 'rm -rf "$download"' EXIT
  echo "Downloading $url"
  curl -fL -o "$download/app" "$url"
  echo "Installing $target"
  mkdir -p "$EXECUTABLES_PATH"
  chmod +x "$download/app"
  mv -f "$download/app" "$target"
  echo "Starting %APP_NAME%"
  "$target"
)
```

Start it later with:

```sh
%PACKAGE_NAME%
```

If your distribution installs `.deb` or `.rpm` packages and you prefer one, download it from the
latest release and install it with `sudo apt install ./<file>.deb` or
`sudo dnf install ./<file>.rpm`.

## Windows

**Prerequisites:**

- A 64-bit x86 computer.
- PowerShell.
- The WebView2 runtime, which comes with up-to-date Windows 10 and 11.
- %APP_NAME% is not running.

Paste the whole block into PowerShell. It downloads the installer of the latest release to your
temporary folder, runs it (follow its steps), then deletes it.

```powershell
& {
  $ErrorActionPreference = "Stop"
  Write-Host "Looking for the latest release of %REPOSITORY%"
  try {
    $release = Invoke-RestMethod "https://api.github.com/repos/%REPOSITORY%/releases/latest"
  } catch {
    throw "No release found for %REPOSITORY%, or GitHub could not be reached. Nothing was installed. $_"
  }
  $asset = $release.assets | Where-Object name -like "*_x64-setup.exe" | Select-Object -First 1
  if (-not $asset) {
    throw "The latest release has no file ending in _x64-setup.exe. Nothing was installed."
  }
  $installer = Join-Path $env:TEMP "%PACKAGE_NAME%-setup.exe"
  Write-Host "Downloading $($asset.browser_download_url)"
  Invoke-WebRequest $asset.browser_download_url -OutFile $installer -UseBasicParsing
  Write-Host "Running the installer: follow its steps"
  $process = Start-Process $installer -PassThru
  $process.WaitForExit()
  Remove-Item $installer
  if ($process.ExitCode -ne 0) {
    throw "The installer stopped with exit code $($process.ExitCode)."
  }
}
```

Then start %APP_NAME% from the Start menu. If Windows SmartScreen warns about an unknown publisher,
choose **More info**, then **Run anyway**.

### Portable version

Pick the portable version to run %APP_NAME% without installing it: from a folder you choose, a USB
drive or a computer where you can't install software.

1. Download the file ending in `_x64-portable.zip` from the
   [latest release](https://github.com/%REPOSITORY%/releases/latest).
2. Unpack it (right-click, **Extract All**) to a folder of your choice. The unpacked folder holds
   the application, its license and a `.portable` file.
3. Run the `.exe` of that folder.

It needs the WebView2 runtime (see the prerequisites above) and, as the installer, is not code
signed: SmartScreen may warn you the first time. It keeps its settings and data in the same place
as the installed version, so both see the same data.

It does not update itself: where the installed version offers to install an update, the portable one
offers to see the release. To update it by hand, quit it, download the newer archive and unpack it
over the folder, or in a new one. Delete the `.portable` file, and the application behaves as the
installed version.

## macOS

**Prerequisites:**

- `curl` and `hdiutil` (both come with macOS).
- You can write to `/Applications`.
- %APP_NAME% is not running.

The script downloads the disk image of the latest release (the universal one, or one for your
processor if a release has it), copies the app to the `/Applications` folder and opens it. It asks before replacing an installed
version. Change `APPLICATIONS_PATH` to install it elsewhere.

```sh
APPLICATIONS_PATH=/Applications
(
  set -e
  arch=x64
  if [ "$(uname -m)" = arm64 ]; then arch=aarch64; fi
  echo "Looking for the latest release of %REPOSITORY%"
  if ! release=$(curl -fsSL "https://api.github.com/repos/%REPOSITORY%/releases/latest"); then
    echo "No release found for %REPOSITORY%, or GitHub could not be reached. Nothing was installed." >&2
    exit 1
  fi
  urls=$(printf '%s\n' "$release" |
    grep -o 'https://[^"]*/releases/download/[^"]*\.dmg"' | tr -d '"') || true
  url=$(printf '%s\n' "$urls" | grep "_$arch\.dmg\$" | head -n 1) || true
  if [ -z "$url" ]; then
    url=$(printf '%s\n' "$urls" | grep '_universal\.dmg$' | head -n 1) || true
  fi
  if [ -z "$url" ]; then
    echo "The latest release has no disk image for $arch. Nothing was installed." >&2
    exit 1
  fi
  download=$(mktemp -d)
  trap 'hdiutil detach "$download/disk" >/dev/null 2>&1 || true; rm -rf "$download"' EXIT
  echo "Downloading $url"
  curl -fL -o "$download/app.dmg" "$url"
  echo "Opening the disk image"
  hdiutil attach -nobrowse -mountpoint "$download/disk" "$download/app.dmg"
  app=$(find "$download/disk" -maxdepth 1 -name '*.app' | head -n 1)
  if [ -z "$app" ]; then
    echo "The disk image holds no application. Nothing was installed." >&2
    exit 1
  fi
  target="$APPLICATIONS_PATH/$(basename "$app")"
  if [ -e "$target" ]; then
    printf '%s already exists. Overwrite it? [y/N] ' "$target"
    read -r answer
    case "$answer" in
      [yY] | [yY][eE][sS]) ;;
      *)
        echo "Nothing was changed."
        exit 1
        ;;
    esac
    rm -rf "$target"
  fi
  echo "Copying the app to $target"
  cp -R "$app" "$target"
  echo "Starting %APP_NAME%"
  open "$target"
)
```

If macOS blocks the first start, go to **System Settings → Privacy & Security** and choose
**Open Anyway**. If it offers no such button, run
`xattr -dr com.apple.quarantine "/Applications/%APP_NAME%.app"` in a terminal.

## Android

The Android version does not exist yet: there is no APK to download and no Play Store listing.

Once a release includes it:

1. On your device, open the
   [latest release](https://github.com/%REPOSITORY%/releases/latest).
2. Download the file ending in `.apk`. An `.aab` file is meant for store publication and cannot be
   installed directly.
3. Open the downloaded file. When Android asks, allow your browser or file manager to install
   apps.

## Troubleshooting: the log

%APP_NAME% writes a log of what it does. A release logs from the `info` level; to see more, set the
`LOG_LEVEL` environment variable to `error`, `warn`, `info`, `debug` or `verbose` (the most
detailed) before starting it. An unknown value is ignored, with a warning in the log. Start the
application from a terminal with:

- **Linux** (the AppImage, from its folder): `LOG_LEVEL=debug ./%APP_NAME%_<version>_amd64.AppImage`,
  or `LOG_LEVEL=debug %PACKAGE_NAME%` after the installation script above.
- **macOS**: `LOG_LEVEL=debug /Applications/%APP_NAME%.app/Contents/MacOS/%PACKAGE_NAME%`.
- **Windows** (PowerShell): `$env:LOG_LEVEL="debug"`, then start the application from the same
  window: `& "$env:LOCALAPPDATA\%APP_NAME%\%PACKAGE_NAME%.exe"`.

Started from the Start menu, the Dock or a launcher, the application shows no console output (on
Windows, it never does). Read its log file instead:

| System  | Folder of the log file              |
| ------- | ----------------------------------- |
| Linux   | `~/.local/share/%IDENTIFIER%/logs/` |
| macOS   | `~/Library/Logs/%IDENTIFIER%/`      |
| Windows | `%LOCALAPPDATA%\%IDENTIFIER%\logs\` |

The file is named after the application, such as `%APP_NAME%.log`; the previous one is kept when it
grows too large.

## Updating

%APP_NAME% does not update itself yet. To update, quit it, then run your system's script again (on
Android, download and open the newer APK; the [portable version](#portable-version) of Windows is
unpacked again).
