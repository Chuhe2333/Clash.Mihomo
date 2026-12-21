<div align="center">

<img src="assets/icon.png" alt="Clash.Mihomo" width="128" />

# Clash.Mihomo

**A TUN-only transparent proxy module for Android (Magisk / KernelSU / APatch)**

[中文](./README.md) | **English**

</div>

---

- Original authors & contributors: `kalasutra / MC2K / Chuhe`

The module does not bundle large kernel binaries or rule databases locally. During installation, it automatically fetches the latest [Mihomo Prerelease-Alpha](https://github.com/MetaCubeX/mihomo/releases/tag/Prerelease-Alpha) core and `GeoIP.dat` / `GeoSite.dat` from [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat).

## Features

- **TUN-only Mode**: Cleanly stripped of legacy TProxy rules and scripts; supports both `auto-route` and custom routing table modes.
- **Online Core Download**: Automatically detects device architecture during flashing, downloads the matching Mihomo `Prerelease-Alpha` binary, and syncs the version string to `module.prop`:
  - `arm64` → `mihomo-android-arm64-v8`
  - `arm` → `mihomo-android-armv7`
  - `x64` → `mihomo-android-amd64`
  - `x86` → `mihomo-android-386`
- **Online GeoData Download**: Fetches the latest `GeoIP.dat` and `GeoSite.dat` on install.
- **One-Tap Online Update (`action.sh`)**: Tap the Action button in Magisk / KernelSU / APatch to fetch and verify the latest Mihomo `Prerelease-Alpha` core and `GeoIP.dat` / `GeoSite.dat`, sync the version to `module.prop`, and restart; automatically rolls back to the previous working version if any step fails.
- **Live Toggle Without Reboot**: Uses `inotifyd` to watch module enable/disable state and start/stop the proxy immediately.
- **WebUI Console**: Two-level KernelSU / APatch WebUI with live kernel status, one-tap redirects to [Yacd](https://yacd.metacubex.one/#/proxies) and [MetaCubeXD](https://metacubex.github.io/metacubexd/), and dedicated code editor subpages for `/data/clash/template` (Base Config) and `/data/clash/config.yaml` (Subscriptions & Rules) with line numbers, unsaved indicator, save, and kernel restart, adapting automatically to system light/dark mode.

## Requirements

- Rooted Android device (Magisk / KernelSU / APatch)
- Kernel with TUN support (`/dev/tun`)
- **Active internet connection with access to GitHub during installation**

## Installation

1. Download the latest `Clash.Mihomo.zip` from [Releases](https://github.com/Chuhe2333/Clash.Mihomo/releases).
2. Flash the zip in Magisk / KernelSU / APatch.
3. Wait for `customize.sh` to download and extract the Mihomo core, GeoIP/GeoSite files, and set permissions.
4. Edit `/data/clash/config.yaml` (or edit it directly in the KernelSU / APatch **WebUI** after reboot) with your proxies or `proxy-providers`.
5. Reboot your device.

## Configuration

- **Configuration example**: Full official configuration example is located at [/docs/config.yaml](https://github.com/MetaCubeX/mihomo/blob/Alpha/docs/config.yaml).
- Module runtime files are stored under `/data/clash/`:

| Path | Description |
| :--- | :--- |
| `/data/clash/config.yaml` | Proxies, `proxy-providers`, proxy groups, and routing rules |
| `/data/clash/template` | Base runtime template (ports, DNS, TUN, Sniffer, etc.), automatically merged with `config.yaml` on startup |
| `/data/clash/clash.config` | Module settings (IPv6, auto-update schedules) |
| `/data/clash/run/run.logs` | Module startup and script logs |
| `/data/clash/run/kernel.log` | Mihomo core runtime log |

## Usage

- **Toggle Proxy**: Enable or disable the module switch in your root manager without rebooting.
- **One-Tap Online Update**: Tap the **Action** button on the module card to run `action.sh`, which updates the Mihomo core and `GeoIP.dat` / `GeoSite.dat`, syncs the version to `module.prop`, and restarts (automatically rolls back on failure).
- **WebUI & Dashboards**: Open the module **WebUI** in KernelSU / APatch to check core status, jump to [Yacd](https://yacd.metacubex.one/#/proxies) / [MetaCubeXD](https://metacubex.github.io/metacubexd/) (API endpoint: `http://127.0.0.1:9090`), or open the dedicated editor subpages to edit/save `/data/clash/template` and `/data/clash/config.yaml` and restart the core.
- **Manual CLI Control**:
  ```sh
  # Start core and rules
  /data/clash/scripts/clash.service -s && /data/clash/scripts/clash.iptables -s

  # Stop core and rules
  /data/clash/scripts/clash.service -k && /data/clash/scripts/clash.iptables -k

  # Update GeoIP / GeoSite
  /data/clash/scripts/clash.tool -u

  # Update subscription
  /data/clash/scripts/clash.tool -s
  ```

## Acknowledgements

- [MetaCubeX/mihomo](https://github.com/MetaCubeX/mihomo)
- [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat)
- [MetaCubeX/Yacd-meta: Yet Another Clash Dashboard](https://github.com/MetaCubeX/Yacd-meta)
- [MetaCubeX/metacubexd: Mihomo Dashboard, The Official One, XD](https://github.com/MetaCubeX/metacubexd)

