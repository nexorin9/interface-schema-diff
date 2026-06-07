#!/bin/bash
# 构建脚本 -编译 TypeScript 项目

set -e

echo "=== Building interface-schema-diff ==="

# 编译 src/ 目录
echo "[1/2] Compiling src/ to dist/"
npx tsc

# 复制 bin/cli.ts 到 bin/cli.js（直接复制，因为 bin 只需要 ts-node 注册后直接执行）
echo "[2/2] Setting up bin/cli.js"
cp bin/cli.ts bin/cli.js

echo "=== Build complete ==="
echo "Output: dist/"
echo "CLI entry: bin/cli.js"