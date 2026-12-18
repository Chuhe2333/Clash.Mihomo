#!/system/bin/sh

scripts_dir="/data/clash/scripts"
. /data/clash/clash.config

echo "- 正在重启 Mihomo 内核..."

${scripts_dir}/clash.service -k >/dev/null 2>&1
${scripts_dir}/clash.iptables -k >/dev/null 2>&1
rm -f "${Clash_pid_file}"
sleep 1

if ${scripts_dir}/clash.service -s && ${scripts_dir}/clash.iptables -s; then
    echo "[$(TZ=Asia/Shanghai date "+%H:%M:%S")]info: 内核成功重启." >> "${CFM_logs_file}"
    echo "- Mihomo 内核重启成功."
else
    echo "[$(TZ=Asia/Shanghai date "+%H:%M:%S")]err: 内核重启失败." >> "${CFM_logs_file}"
    echo "- Mihomo 内核重启失败，请检查 ${CFM_logs_file}"
    exit 1
fi
