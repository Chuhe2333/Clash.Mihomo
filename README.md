<div align="center">

<img src="assets/icon.png" alt="Clash.Mihomo" width="128" />

# Clash.Mihomo

**基于 TUN 模式的 Android 透明代理模块（Magisk / KernelSU / APatch）**

**中文** | [English](./README_EN.md)

</div>

---

- 原作者及贡献者：`kalasutra / MC2K / Chuhe`

模块本身不内置庞大的内核与规则文件，刷入时自动联网从 GitHub 拉取最新 [Mihomo Prerelease-Alpha](https://github.com/MetaCubeX/mihomo/releases/tag/Prerelease-Alpha) 内核以及 [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat) 的 `GeoIP.dat`、`GeoSite.dat`。

## 特性

- **纯 TUN 模式**：精简移除 TProxy 相关规则与冗余脚本，支持 `auto-route` 自动路由及自定义路由表模式。
- **云端拉取内核**：刷入时根据设备架构自动从 GitHub 下载对应版本的 Mihomo `Prerelease-Alpha` 内核，并自动同步内核版本号到 `module.prop`：
  - `arm64` → `mihomo-android-arm64-v8`
  - `arm` → `mihomo-android-armv7`
  - `x64` → `mihomo-android-amd64`
  - `x86` → `mihomo-android-386`
- **云端拉取规则库**：刷入时自动下载最新版 `GeoIP.dat` 和 `GeoSite.dat`。
- **一键在线更新（`action.sh`）**：在 Magisk / KernelSU / APatch 模块列表点击操作按钮，自动在线更新最新 Mihomo `Prerelease-Alpha` 内核与 `GeoIP.dat` / `GeoSite.dat`，同步更新版本号到 `module.prop` 并重启生效；任意环节失败自动回退旧版本，保障代理不中断。
- **免重启开关代理**：通过 `inotifyd` 监听模块启用/禁用状态，在管理器中拨动开关即可实时启停代理。
- **WebUI 控制台**：内置两级页面设计的 KernelSU / APatch WebUI，首页提供 [Yacd](https://yacd.metacubex.one/#/proxies) / [MetaCubeXD](https://metacubex.github.io/metacubexd/) 面板快捷跳转以及**配置文件**（`/data/clash/template`）与**订阅与规则**（`/data/clash/config.yaml`）二级代码编辑页（含行号、未保存提示、保存配置与重启内核），自动适配系统浅色 / 深色模式。

## 安装要求

- 已获取 Root 权限（Magisk / KernelSU / APatch）
- **刷入模块时手机需保持可访问 GitHub 的网络环境**（用于在线下载内核与 GeoIP/GeoSite 规则文件）

## 安装步骤

1. 前往 [Releases](https://github.com/Chuhe2333/Clash.Mihomo/releases) 下载最新的 `Clash.Mihomo.zip`。
2. 在 Magisk / KernelSU / APatch 中选择从本地安装该压缩包。
3. 等待刷入脚本自动下载并解压 Mihomo 内核、规则文件及设置权限。
4. 编辑 `/data/clash/config.yaml`（也可刷入重启后直接在 KernelSU / APatch 的 **WebUI** 中修改）填入你的节点或订阅（`proxy-providers`）。
5. 重启手机生效。

## 配置文件说明

- 完整官方配置示例请参考：[/docs/config.yaml](https://github.com/MetaCubeX/mihomo/blob/Alpha/docs/config.yaml)
- 模块运行数据位于 `/data/clash/`：

| 路径 | 说明 |
| :--- | :--- |
| `/data/clash/config.yaml` | 节点、订阅（`proxy-providers`）、策略组与分流规则 |
| `/data/clash/template` | 基础运行配置模板（端口、DNS、TUN、Sniffer 等），启动时会自动与 `config.yaml` 合并 |
| `/data/clash/clash.config` | 模块运行参数（IPv6、自动更新订阅/GeoX 开关与定时等） |
| `/data/clash/run/run.logs` | 模块启停与脚本运行日志 |
| `/data/clash/run/kernel.log` | Mihomo 内核输出日志 |

## 使用方法

- **实时启停代理**：在管理器中直接关闭或开启模块开关，无需重启手机。
- **一键在线更新**：在管理器中点击模块的 **Action / 操作** 按钮，执行 `action.sh` 在线更新最新 Mihomo 内核与 `GeoIP.dat` / `GeoSite.dat`，同步版本号到 `module.prop` 并重启生效（失败自动回退旧版本）。
- **WebUI 与管理面板**：在 KernelSU / APatch 中打开模块 **WebUI** 可查看内核运行状态，一键跳转 [Yacd](https://yacd.metacubex.one/#/proxies) / [MetaCubeXD](https://metacubex.github.io/metacubexd/) 面板（后端 API：`http://127.0.0.1:9090`），或进入二级编辑页修改、保存 `/data/clash/template`（配置文件）与 `/data/clash/config.yaml`（订阅与规则）并重启内核。
- **手动命令行控制**：
  ```sh
  # 启动内核与规则
  /data/clash/scripts/clash.service -s && /data/clash/scripts/clash.iptables -s

  # 停止内核与规则
  /data/clash/scripts/clash.service -k && /data/clash/scripts/clash.iptables -k

  # 手动更新 GeoIP / GeoSite
  /data/clash/scripts/clash.tool -u

  # 手动更新订阅
  /data/clash/scripts/clash.tool -s
  ```

## 目录结构

```text
Clash.Mihomo/
├── META-INF/                 # 刷机脚本
├── binary/                   # 各架构 curl 二进制（刷入时按架构提取）
├── clash/
│   ├── clash.config          # 模块配置文件
│   ├── config.yaml           # 订阅与规则模板
│   ├── template              # TUN 与 DNS 基础模板
│   └── scripts/              # 服务、路由、工具与开关监听脚本
├── webroot/                  # WebUI 控制台（面板跳转、template 与 config.yaml 二级代码编辑）
├── action.sh                 # 管理器一键更新内核与 GeoX 脚本（含失败自动回退）
├── cacert.pem                # CA 根证书
├── customize.sh              # 刷入安装与云端下载脚本
├── module.prop               # 模块元数据
├── service.sh                # 开机自启脚本
├── system.prop               # 系统属性
└── uninstall.sh              # 卸载清理脚本
```

## 致谢

- [MetaCubeX/mihomo](https://github.com/MetaCubeX/mihomo)
- [MetaCubeX/meta-rules-dat](https://github.com/MetaCubeX/meta-rules-dat)
- [MetaCubeX/Yacd-meta: Yet Another Clash Dashboard](https://github.com/MetaCubeX/Yacd-meta)
- [MetaCubeX/metacubexd: Mihomo Dashboard, The Official One, XD](https://github.com/MetaCubeX/metacubexd)

