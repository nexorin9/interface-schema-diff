/**
 * CLI 主命令入口
 * 注册所有子命令并提供主程序逻辑
 */

import { Command } from 'commander';
import { VERSION, PROJECT_NAME } from '../index';
import { registerDiffCommand } from './commands/diff';
import { registerConfigCheckCommand } from './commands/config-check';
import { registerDemoCommand } from './commands/demo';
import { registerHistoryCommand } from './commands/history';

/**
 * 创建主程序
 */
export function createProgram(): Command {
  const program = new Command();

  program
    .name(PROJECT_NAME)
    .version(VERSION)
    .description(
      '接口字段口径差异对照生成器 — 自动比对 HIS 与 LIS 等系统间接口报文字段口径差异，输出「字段口径矩阵」和可粘贴进工单的差异说明'
    );

  // 注册子命令
  registerDiffCommand(program);
  registerConfigCheckCommand(program);
  registerDemoCommand(program);
  registerHistoryCommand(program);

  return program;
}

/**
 * 运行 CLI
 */
export function runCLI(args: string[] = process.argv): void {
  const program = createProgram();
  program.parse(args);
}

// 导出子命令创建函数（供测试使用）
export { createDiffCommand } from './commands/diff';
export { createConfigCheckCommand } from './commands/config-check';
export { createDemoCommand } from './commands/demo';
export { createHistoryCommand } from './commands/history';
