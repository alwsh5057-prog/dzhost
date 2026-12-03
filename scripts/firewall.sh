#!/bin/sh
# Network policy for bot containers. Run as root on the VPS after the platform has started once
# (so the dzhost-bots network exists). Bots may reach the public internet (Discord, npm, PyPI)
# but NOT the host, other private networks, other containers, or cloud metadata.
set -e
NET=${BOT_NETWORK:-dzhost-bots}
SUBNET=$(docker network inspect "$NET" -f '{{(index .IPAM.Config 0).Subnet}}')
[ -n "$SUBNET" ] || { echo "network $NET not found"; exit 1; }
iptables -N DZHOST 2>/dev/null || iptables -F DZHOST
for cidr in 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 169.254.0.0/16 100.64.0.0/10; do
  iptables -A DZHOST -d "$cidr" -j DROP        # includes cloud metadata 169.254.169.254, other docker nets, LAN
done
iptables -A DZHOST -j RETURN
iptables -D DOCKER-USER -s "$SUBNET" -j DZHOST 2>/dev/null || true
iptables -I DOCKER-USER -s "$SUBNET" -j DZHOST
# Block bots from reaching services on the host itself (ssh, postgres, ...).
GW=$(docker network inspect "$NET" -f '{{(index .IPAM.Config 0).Gateway}}')
iptables -D INPUT -s "$SUBNET" -d "$GW" -j DROP 2>/dev/null || true
iptables -I INPUT -s "$SUBNET" -d "$GW" -j DROP
echo "DZ HOST bot network policy applied for $SUBNET"
echo "To persist across reboots: apt install iptables-persistent && netfilter-persistent save"
