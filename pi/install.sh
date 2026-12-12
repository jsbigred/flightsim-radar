#!/bin/bash
# Puts the radar on a Raspberry Pi and starts it, now and every time the Pi starts. Run it again to update.
#   sudo ./install.sh            install or update
#   sudo ./install.sh remove     take it off again
set -euo pipefail
name=flight-sim-radar; to=/opt/$name; unit=/etc/systemd/system/$name.service
[ "$(id -u)" = 0 ] || { echo "Run it with sudo:  sudo ./install.sh"; exit 1; }

if [ "${1:-}" = remove ]; then
  systemctl disable --now $name 2>/dev/null || true
  rm -rf "$unit" "$to"
  systemctl daemon-reload
  if id $name >/dev/null 2>&1; then userdel $name; fi
  echo "The radar is off this Pi."
  exit
fi

if [ "$(dpkg --print-architecture 2>/dev/null || uname -m)" != arm64 ]; then
  echo "This needs the 64-bit Raspberry Pi OS, on a Pi 3, 4, 5 or Zero 2 W."
  echo "In Raspberry Pi Imager, pick Raspberry Pi OS (64-bit)."
  exit 1
fi

cd "$(dirname "$0")/program"
./node --version >/dev/null || { echo "The radar can't run on this system."; exit 1; }
id $name >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin $name
systemctl stop $name 2>/dev/null || true
mkdir -p $to
if [ -f $to/config.json ]; then cp -p $to/config.json $to/config.keep; fi      # an update keeps your place and port
cp -r node radar.js config.json "Node license.txt" public $to/
if [ -f $to/config.keep ]; then mv $to/config.keep $to/config.json; fi
chown -R root:root $to
chown $name: $to/config.json                         # the one file the radar may change: it remembers your place

cat > $unit <<UNIT
[Unit]
Description=Flight Sim Radar
After=network-online.target
Wants=network-online.target

[Service]
User=$name
ExecStart=$to/node --permission --allow-fs-read=$to --allow-fs-write=$to/config.json --disable-warning=SecurityWarning $to/radar.js
Restart=always
RestartSec=5
# It can't change anything on the Pi but its own settings file
ProtectSystem=strict
ReadWritePaths=$to/config.json
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
NoNewPrivileges=yes
CapabilityBoundingSet=
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX AF_NETLINK
RestrictSUIDSGID=yes

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now $name 2>/dev/null

port=$(grep -o '"port": *[0-9]*' $to/config.json | grep -o '[0-9]*$' || echo 8080)
for _ in $(seq 60); do
  if (exec 3<>/dev/tcp/127.0.0.1/"$port") 2>/dev/null; then
    echo; echo "  The radar is running. On the iPad, open Safari and go to:"; echo
    echo "      http://$(hostname | tr '[:upper:]' '[:lower:]').local:$port"
    for ip in $(hostname -I); do case $ip in *:*|172.17.*) ;; *) echo "      http://$ip:$port" ;; esac; done
    echo; echo "  It starts by itself whenever the Pi does."; echo
    exit
  fi
  sleep 1
done
echo "The radar didn't start. This shows why:  sudo journalctl -u $name -n 30"
exit 1
