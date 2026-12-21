#!/system/bin/sh

MODDIR="${0%/*}"
[ -d "${MODDIR}" ] || MODDIR="/data/adb/modules/Clash.Mihomo"

scripts_dir="/data/clash/scripts"
clash_data_dir="/data/clash"
Clash_run_path="${clash_data_dir}/run"
Clash_pid_file="${Clash_run_path}/clash.pid"
CFM_logs_file="${Clash_run_path}/run.logs"

system_uid="1000"
system_gid="1000"
clash_bin="${MODDIR}/system/bin/clash"
module_prop="${MODDIR}/module.prop"
geoip_file="${clash_data_dir}/GeoIP.dat"
geosite_file="${clash_data_dir}/GeoSite.dat"
cacert_file="${MODDIR}/system/etc/security/cacerts/cacert.pem"

mihomo_release_base="https://github.com/MetaCubeX/mihomo/releases/download/Prerelease-Alpha"
geodata_release_base="https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest"

log_msg() {
    echo "$1"
    [ -n "${CFM_logs_file}" ] && echo "[$(TZ=Asia/Shanghai date "+%H:%M:%S")]$2: $1" >> "${CFM_logs_file}" 2>/dev/null
}

# Detect busybox
if [ -f "${MODDIR}/busybox" ]; then
    bb="$(cat "${MODDIR}/busybox" 2>/dev/null)"
fi
[ -x "${bb}" ] || bb=""

run_gzip_dc() {
    if [ -n "${bb}" ]; then
        "${bb}" gzip -dc "$1"
    else
        gzip -dc "$1"
    fi
}

run_sed_i() {
    if [ -n "${bb}" ]; then
        "${bb}" sed -i "$1" "$2"
    else
        sed -i "$1" "$2"
    fi
}

file_size() {
    ls -lh "$1" 2>/dev/null | awk '{print $5}'
}

# Detect curl
if [ -x "${MODDIR}/system/bin/curl" ] && "${MODDIR}/system/bin/curl" --version >/dev/null 2>&1; then
    curl_bin="${MODDIR}/system/bin/curl"
elif command -v curl >/dev/null 2>&1; then
    curl_bin="curl"
else
    log_msg "- 错误：未找到可用的 curl，无法在线更新。" "err"
    exit 1
fi

curl_text() {
    if [ -f "${cacert_file}" ]; then
        "${curl_bin}" -fsSL --connect-timeout 15 --retry 3 --cacert "${cacert_file}" "$@"
    else
        "${curl_bin}" -fsSL --connect-timeout 15 --retry 3 "$@"
    fi
}

curl_download() {
    url="$1"
    out="$2"
    if [ -f "${cacert_file}" ]; then
        "${curl_bin}" -fSL --connect-timeout 15 --retry 3 --cacert "${cacert_file}" "${url}" -o "${out}" 2>&1
    else
        "${curl_bin}" -fSL --connect-timeout 15 --retry 3 "${url}" -o "${out}" 2>&1
    fi
}

# Detect architecture
raw_arch="$(uname -m)"
case "${raw_arch}" in
    aarch64|arm64*) mihomo_arch="arm64-v8" ;;
    armv7*|armeabi*) mihomo_arch="armv7" ;;
    x86_64|amd64) mihomo_arch="amd64" ;;
    i386|i686|x86) mihomo_arch="386" ;;
    *)
        log_msg "- 错误：不支持的系统架构 (${raw_arch})。" "err"
        exit 1
        ;;
esac

tmp_dir="/data/local/tmp/clash_mihomo_update_$$"
backup_dir="${tmp_dir}/backup"
mkdir -p "${backup_dir}" || {
    log_msg "- 错误：无法创建临时目录 ${tmp_dir}。" "err"
    exit 1
}

cleanup() {
    rm -rf "${tmp_dir}"
}

rollback() {
    echo ""
    echo "! 检测到更新异常，正在回退到旧版本..."
    "${scripts_dir}/clash.service" -k >/dev/null 2>&1
    "${scripts_dir}/clash.iptables" -k >/dev/null 2>&1
    rm -f "${Clash_pid_file}"

    if [ -f "${backup_dir}/clash" ]; then
        cp -f "${backup_dir}/clash" "${clash_bin}"
        chown "${system_uid}:${system_gid}" "${clash_bin}" 2>/dev/null
        chmod 6755 "${clash_bin}" 2>/dev/null
    fi
    if [ -f "${backup_dir}/GeoIP.dat" ]; then
        cp -f "${backup_dir}/GeoIP.dat" "${geoip_file}"
        chown "${system_uid}:${system_gid}" "${geoip_file}" 2>/dev/null
        chmod 0644 "${geoip_file}" 2>/dev/null
    fi
    if [ -f "${backup_dir}/GeoSite.dat" ]; then
        cp -f "${backup_dir}/GeoSite.dat" "${geosite_file}"
        chown "${system_uid}:${system_gid}" "${geosite_file}" 2>/dev/null
        chmod 0644 "${geosite_file}" 2>/dev/null
    fi
    if [ -f "${backup_dir}/module.prop" ]; then
        cp -f "${backup_dir}/module.prop" "${module_prop}"
        chmod 0644 "${module_prop}" 2>/dev/null
    fi

    sleep 1
    if "${scripts_dir}/clash.service" -s && "${scripts_dir}/clash.iptables" -s; then
        log_msg "- 已回退到旧版本并恢复运行。" "warn"
    else
        log_msg "- 已回退旧文件，但重启旧服务失败，请检查 ${CFM_logs_file}。" "err"
    fi
    cleanup
    exit 1
}

old_version="$(grep '^version=' "${module_prop}" 2>/dev/null | cut -d '=' -f 2)"
echo "=========================================="
echo "  Clash.Mihomo 一键更新 (内核 + GeoX)"
echo "  架构: ${mihomo_arch} | 当前版本: ${old_version:-未知}"
echo "=========================================="

echo "[1/6] 正在查询 Mihomo Prerelease-Alpha 最新版本..."
mihomo_version="$(curl_text "${mihomo_release_base}/version.txt" | tr -d '\r\n ')"
if [ -z "${mihomo_version}" ]; then
    log_msg "- 错误：获取 Mihomo 版本信息失败，已取消更新（原服务未受影响）。" "err"
    cleanup
    exit 1
fi
echo "      最新版本: ${mihomo_version}"

mihomo_file="mihomo-android-${mihomo_arch}-${mihomo_version}.gz"
mihomo_url="${mihomo_release_base}/${mihomo_file}"

echo "[2/6] 正在下载 ${mihomo_file}..."
if ! curl_download "${mihomo_url}" "${tmp_dir}/${mihomo_file}"; then
    log_msg "- 错误：下载 Mihomo 内核失败，已取消更新（原服务未受影响）。" "err"
    cleanup
    exit 1
fi

echo "      正在解压并校验新内核..."
if ! run_gzip_dc "${tmp_dir}/${mihomo_file}" > "${tmp_dir}/clash" || [ ! -s "${tmp_dir}/clash" ]; then
    log_msg "- 错误：解压 Mihomo 内核失败，已取消更新（原服务未受影响）。" "err"
    cleanup
    exit 1
fi
chmod 0755 "${tmp_dir}/clash"
new_ver_out="$("${tmp_dir}/clash" -v 2>&1)"
if [ $? -ne 0 ]; then
    log_msg "- 错误：新内核可执行校验失败，已取消更新（原服务未受影响）。" "err"
    cleanup
    exit 1
fi
echo "      校验通过 ($(file_size "${tmp_dir}/clash")): $(echo "${new_ver_out}" | head -n 1)"

echo "[3/6] 正在下载最新 GeoIP.dat..."
if ! curl_download "${geodata_release_base}/geoip.dat" "${tmp_dir}/GeoIP.dat" || [ ! -s "${tmp_dir}/GeoIP.dat" ]; then
    log_msg "- 错误：下载 GeoIP.dat 失败，已取消更新（原服务未受影响）。" "err"
    cleanup
    exit 1
fi
echo "      GeoIP.dat 下载完成 ($(file_size "${tmp_dir}/GeoIP.dat"))"

echo "[4/6] 正在下载最新 GeoSite.dat..."
if ! curl_download "${geodata_release_base}/geosite.dat" "${tmp_dir}/GeoSite.dat" || [ ! -s "${tmp_dir}/GeoSite.dat" ]; then
    log_msg "- 错误：下载 GeoSite.dat 失败，已取消更新（原服务未受影响）。" "err"
    cleanup
    exit 1
fi
echo "      GeoSite.dat 下载完成 ($(file_size "${tmp_dir}/GeoSite.dat"))"

echo "[5/6] 正在备份旧文件并替换内核与规则库..."
[ -f "${clash_bin}" ] && cp -f "${clash_bin}" "${backup_dir}/clash"
[ -f "${geoip_file}" ] && cp -f "${geoip_file}" "${backup_dir}/GeoIP.dat"
[ -f "${geosite_file}" ] && cp -f "${geosite_file}" "${backup_dir}/GeoSite.dat"
[ -f "${module_prop}" ] && cp -f "${module_prop}" "${backup_dir}/module.prop"

"${scripts_dir}/clash.service" -k >/dev/null 2>&1
"${scripts_dir}/clash.iptables" -k >/dev/null 2>&1
rm -f "${Clash_pid_file}"
sleep 1

if ! cp -f "${tmp_dir}/clash" "${clash_bin}"; then
    rollback
fi
chown "${system_uid}:${system_gid}" "${clash_bin}" 2>/dev/null
chmod 6755 "${clash_bin}" 2>/dev/null

if ! cp -f "${tmp_dir}/GeoIP.dat" "${geoip_file}" || ! cp -f "${tmp_dir}/GeoSite.dat" "${geosite_file}"; then
    rollback
fi
chown "${system_uid}:${system_gid}" "${geoip_file}" "${geosite_file}" 2>/dev/null
chmod 0644 "${geoip_file}" "${geosite_file}" 2>/dev/null

if [ -f "${module_prop}" ]; then
    run_sed_i "s|^version=.*|version=${mihomo_version}|" "${module_prop}"
    echo "      module.prop 已同步: version=${mihomo_version}"
fi

echo "[6/6] 正在启动新版本 Mihomo 内核..."
if "${scripts_dir}/clash.service" -s && "${scripts_dir}/clash.iptables" -s; then
    echo "=========================================="
    log_msg "- 更新成功：Mihomo (${mihomo_version})、GeoIP.dat 与 GeoSite.dat 已生效。" "info"
    echo "=========================================="
    cleanup
    exit 0
else
    rollback
fi
