SKIPUNZIP=1

status=""
architecture=""
system_gid="1000"
system_uid="1000"
clash_data_dir="/data/clash"
modules_dir="/data/adb/modules"
ca_path="/system/etc/security/cacerts"
mod_config="${clash_data_dir}/clash.config"
geoip_file_path="${clash_data_dir}/GeoIP.dat"
geosite_file_path="${clash_data_dir}/GeoSite.dat"

case "${ARCH}" in
    arm)
        arch_folder="armv7"
        mihomo_arch="armv7"
        ;;
    arm64)
        arch_folder="arm64"
        mihomo_arch="arm64-v8"
        ;;
    x86)
        arch_folder="386"
        mihomo_arch="386"
        ;;
    x64)
        arch_folder="amd64"
        mihomo_arch="amd64"
        ;;
    *)
        ui_print "- 错误：不支持的架构 ${ARCH}"
        exit 1
        ;;
esac

mkdir -p ${MODPATH}/system/bin
mkdir -p ${clash_data_dir}
mkdir -p ${MODPATH}${ca_path}

unzip -o "${ZIPFILE}" -x 'META-INF/*' -d $MODPATH >&2

mv -f ${clash_data_dir} ${clash_data_dir}.old
mkdir ${clash_data_dir}
mv -f ${MODPATH}/binary/${arch_folder}/* ${MODPATH}/system/bin/
mv ${MODPATH}/cacert.pem ${MODPATH}${ca_path}/cacert.pem
mv -f ${MODPATH}/clash/* ${clash_data_dir}/
rm -rf ${MODPATH}/clash
rm -rf ${MODPATH}/binary

if [ "$KSU" = "true" ]; then
    busybox_path="/data/adb/ksu/bin/busybox"
elif [ "$APATCH" = "true" ]; then
    busybox_path="/data/adb/ap/bin/busybox"
else
    busybox_path="/data/adb/magisk/busybox"
fi
echo "${busybox_path}" > "${MODPATH}/busybox"

chmod 0755 "${MODPATH}/system/bin/curl" 2>/dev/null
if [ -x "${MODPATH}/system/bin/curl" ] && "${MODPATH}/system/bin/curl" --version >/dev/null 2>&1; then
    curl_bin="${MODPATH}/system/bin/curl"
elif command -v curl >/dev/null 2>&1; then
    curl_bin="curl"
else
    ui_print "- 错误：未找到可用的 curl，无法在线下载内核"
    exit 1
fi

cacert_file="${MODPATH}${ca_path}/cacert.pem"
mihomo_release_base="https://github.com/MetaCubeX/mihomo/releases/download/Prerelease-Alpha"

ui_print "- 正在获取 Mihomo Prerelease-Alpha 最新版本 (${mihomo_arch})..."
mihomo_version=$("${curl_bin}" -fsSL --connect-timeout 15 --retry 3 --cacert "${cacert_file}" "${mihomo_release_base}/version.txt" | tr -d '\r\n ')
if [ -z "${mihomo_version}" ]; then
    ui_print "- 错误：获取 Mihomo 版本信息失败，请检查网络连接"
    exit 1
fi

mihomo_file="mihomo-android-${mihomo_arch}-${mihomo_version}.gz"
mihomo_url="${mihomo_release_base}/${mihomo_file}"
mihomo_gz="${MODPATH}/${mihomo_file}"

ui_print "- 正在从 GitHub 下载 ${mihomo_file}..."
if ! "${curl_bin}" -fsSL --connect-timeout 15 --retry 3 --cacert "${cacert_file}" "${mihomo_url}" -o "${mihomo_gz}"; then
    rm -f "${mihomo_gz}"
    ui_print "- 错误：下载 Mihomo 内核失败 (${mihomo_url})"
    exit 1
fi

ui_print "- 正在解压 Mihomo 内核..."
if [ -x "${busybox_path}" ]; then
    "${busybox_path}" gzip -dc "${mihomo_gz}" > "${MODPATH}/system/bin/clash"
else
    gzip -dc "${mihomo_gz}" > "${MODPATH}/system/bin/clash"
fi
if [ $? -ne 0 ] || [ ! -s "${MODPATH}/system/bin/clash" ]; then
    rm -f "${mihomo_gz}" "${MODPATH}/system/bin/clash"
    ui_print "- 错误：解压 Mihomo 内核失败"
    exit 1
fi
rm -f "${mihomo_gz}"
if [ -f "${MODPATH}/module.prop" ]; then
    if [ -x "${busybox_path}" ]; then
        "${busybox_path}" sed -i "s|^version=.*|version=${mihomo_version}|" "${MODPATH}/module.prop"
    else
        sed -i "s|^version=.*|version=${mihomo_version}|" "${MODPATH}/module.prop"
    fi
fi
ui_print "- Mihomo 内核 (${mihomo_version}) 下载并安装成功."

geodata_release_base="https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest"

ui_print "- 正在从 GitHub 下载 GeoIP.dat..."
if ! "${curl_bin}" -fsSL --connect-timeout 15 --retry 3 --cacert "${cacert_file}" "${geodata_release_base}/geoip.dat" -o "${geoip_file_path}"; then
    rm -f "${geoip_file_path}"
    ui_print "- 错误：下载 GeoIP.dat 失败"
    exit 1
fi

ui_print "- 正在从 GitHub 下载 GeoSite.dat..."
if ! "${curl_bin}" -fsSL --connect-timeout 15 --retry 3 --cacert "${cacert_file}" "${geodata_release_base}/geosite.dat" -o "${geosite_file_path}"; then
    rm -f "${geosite_file_path}"
    ui_print "- 错误：下载 GeoSite.dat 失败"
    exit 1
fi
ui_print "- GeoIP.dat、GeoSite.dat 下载成功."

if [ ! -f "${clash_data_dir}/packages.list" ] ; then
    touch ${clash_data_dir}/packages.list
fi

sleep 1

ui_print "- 开始设置环境权限."

set_perm_recursive ${MODPATH} 0 0 0755 0644
set_perm  ${MODPATH}/action.sh  0  0  0755
set_perm  ${MODPATH}/system/bin/setcap  0  0  0755
set_perm  ${MODPATH}/system/bin/getcap  0  0  0755
set_perm  ${MODPATH}/system/bin/getpcaps  0  0  0755
set_perm  ${MODPATH}${ca_path}/cacert.pem 0 0 0644
set_perm  ${MODPATH}/system/bin/curl 0 0 0755
set_perm_recursive ${clash_data_dir} ${system_uid} ${system_gid} 0755 0644
set_perm_recursive ${clash_data_dir}/scripts ${system_uid} ${system_gid} 0755 0755
set_perm  ${MODPATH}/system/bin/clash  ${system_uid}  ${system_gid}  6755
set_perm  ${clash_data_dir}/clash.config ${system_uid} ${system_gid} 0755
set_perm  ${clash_data_dir}/packages.list ${system_uid} ${system_gid} 0644
