#!/usr/bin/env bash
set -eu
repo=$(realpath "${1:-.}")
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp -r "$repo/helpers" "$tmp/"
cp "$repo/sensors.js" "$repo/values.js" "$here/check.js" "$tmp/"
cd "$tmp"
mkdir -p devices/0000:01:00.0/power bin
cat > bin/nvidia-smi <<'SIM'
#!/bin/sh
echo "$*" >> commands
if test -f block; then exec sleep 50; fi
if test -f partial; then echo "Fake GPU,12,42"; exit 0; fi
if test -f fail; then exit 1; fi
case "$*" in
 *' -l '*) exec sleep 2;;
 *'temperature.gpu.tlimit'*) extra=',90,100,4,16,ATS,550,123,abc,0,1,0,42,55';;
esac
echo "Test GPU,20,60,68,8192,123,100,7969,25,16,0,0,1234,5000,900,10,9,4,16$extra"
SIM
chmod +x bin/nvidia-smi
export PATH="$tmp/bin:$PATH"
touch commands
gjs -m check.js
