#!/usr/bin/env bash
# Builds out/fps_hello.xex with the open-source xsdk toolchain. Linux (or WSL).
# The first run also builds xsdk's cross GCC, which downloads sources from ftp.gnu.org and sourceware.org.
set -euo pipefail
cd "$(dirname "$0")"
HERE=$PWD
XSDK_COMMIT=6fc921789543ca47eb869419dfef9fac35912999
XSDK=$HERE/out/xsdk
PREFIX=${PREFIX:-$HOME/xsdk-gcc}
CROSS=${CROSS:-$PREFIX/bin/powerpc-xsdk-elf-}
B=$HERE/out/build

[ -d "$XSDK" ] || git clone -q https://github.com/xenosworks/xsdk "$XSDK"
git -C "$XSDK" checkout -qf "$XSDK_COMMIT"
git -C "$XSDK" apply "$HERE/xsdk/title_dll.patch"
[ -x "${CROSS}gcc" ] || PREFIX="$PREFIX" bash "$XSDK/tools/toolchain/build.sh"

rm -rf "$B"; mkdir -p "$B/imports"
python3 "$XSDK/tools/gen_imports.py" "$XSDK/imports/imports.txt" "$B/imports"
for s in "$B"/imports/*.S; do "${CROSS}gcc" -mcpu=cell -Wa,-mregnames -c "$s" -o "${s%.S}.o"; done
"${CROSS}ar" rcs "$B/libimports.a" "$B"/imports/*.o

CFLAGS=(-mcpu=cell -fno-pic -std=gnu17 -O2 -Wall -msoft-float -mno-altivec -fno-tree-loop-distribute-patterns
	-U_FORTIFY_SOURCE -fno-stack-protector
	-I"$XSDK/include" -Icore)
"${CROSS}gcc" "${CFLAGS[@]}" -c overlay/overlay.c -o "$B/overlay.o"
"${CROSS}gcc" "${CFLAGS[@]}" -c core/fps_core.c -o "$B/fps_core.o"
"${CROSS}gcc" -static -nostdlib -T xsdk/title_dll.ld -Wl,-Map,"$B/fps.map" -o "$B/fps.elf" \
	"$B/overlay.o" "$B/fps_core.o" "$B/libimports.a" -lc -lgcc
python3 "$XSDK/tools/elf2xex.py" --title-dll 0x8B000000 "$B/fps.elf" out/fps_hello.xex
echo "OK: out/fps_hello.xex"
