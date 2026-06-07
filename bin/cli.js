#!/usr/bin/env node
/**
 * CLI 入口点
 * 配合 ts-node 或编译后的 js 文件使用
 */

require('ts-node').register({
  transpileOnly: true,
  compilerOptions: {
    module: 'commonjs',
    target: 'ES2020'
  }
});

const { runCLI } = require('../dist/cli/index');
runCLI();
