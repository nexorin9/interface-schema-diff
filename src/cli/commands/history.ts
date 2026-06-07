/**
 * history 子命令
 * 查看比对历史记录
 */

import { Command } from 'commander';
import {
  loadHistory,
  getHistorySummary,
  findHistoryById,
  formatHistoryTable,
  HistoryRecorder,
} from '../../engine/HistoryRecorder';

export function createHistoryCommand(): Command {
  const command = new Command('history');
  command
    .description('查看比对历史记录')
    .option('--days <number>', '查看最近天数', '7')
    .option('--detail <id>', '查看指定记录的详细信息')
    .option('--cleanup', '清理过期历史记录（保留最近30天）');

  return command;
}

/**
 * 执行历史记录查看
 */
export async function runHistory(options: {
  days?: number;
  detail?: string;
  cleanup?: boolean;
}): Promise<void> {
  // 清理模式
  if (options.cleanup) {
    console.log('========== 历史记录清理 ==========\n');
    const recorder = new HistoryRecorder();
    const result = recorder.cleanup();
    console.log(`已删除过期记录: ${result.deleted} 条`);
    if (result.errors.length > 0) {
      console.log('清理错误:');
      result.errors.forEach(e => console.log(`  - ${e}`));
    }
    return;
  }

  // 详情模式
  if (options.detail) {
    console.log('========== 历史记录详情 ==========\n');
    const recorder = new HistoryRecorder();
    const entry = recorder.findById(options.detail);

    if (!entry) {
      console.error(`未找到 ID 为 ${options.detail} 的记录`);
      process.exit(1);
    }

    console.log(`ID: ${entry.id}`);
    console.log(`时间: ${new Date(entry.timestamp).toLocaleString('zh-CN')}`);
    console.log(`系统A: ${entry.systemAId} (${entry.systemAFieldCount} 个字段)`);
    console.log(`系统B: ${entry.systemBId} (${entry.systemBFieldCount} 个字段)`);
    console.log(`差异总数: ${entry.diffCount}`);
    console.log(`  - 高置信度: ${entry.highConfidenceCount}`);
    console.log(`  - 中置信度: ${entry.mediumConfidenceCount}`);
    console.log(`  - 低置信度: ${entry.lowConfidenceCount}`);
    console.log(`状态: ${entry.success ? '成功' : '失败'}`);

    if (entry.inputFileA) {
      console.log(`输入文件A: ${entry.inputFileA}`);
    }
    if (entry.inputFileB) {
      console.log(`输入文件B: ${entry.inputFileB}`);
    }
    if (entry.pairName) {
      console.log(`配对名称: ${entry.pairName}`);
    }
    if (entry.error) {
      console.log(`错误信息: ${entry.error}`);
    }

    return;
  }

  // 列表模式
  console.log('========== 比对历史记录 ==========\n');

  const days = options.days || 7;
  const recorder = new HistoryRecorder();
  const summary = recorder.getSummary(days);

  console.log(`最近 ${days} 天统计:`);
  console.log(`  - 记录总数: ${summary.totalRecords}`);
  console.log(`  - 差异总数: ${summary.totalDiffs}`);
  console.log(`  - 按系统统计:`);
  for (const [key, count] of Object.entries(summary.bySystem)) {
    console.log(`      ${key}: ${count} 条`);
  }
  console.log();

  // 加载详细记录
  const fromDate = new Date();
  fromDate.setDate(fromDate.getDate() - days);
  const result = recorder.load(fromDate);

  if (!result.success) {
    console.error(`加载历史记录失败: ${result.error}`);
    process.exit(1);
  }

  if (result.entries.length === 0) {
    console.log('暂无历史记录');
    return;
  }

  // 显示表格
  const tableOutput = recorder.formatTable(result.entries);
  console.log(tableOutput);
  console.log();
  console.log(`共 ${result.entries.length} 条记录`);
}

/**
 * 注册 history 子命令到主程序
 */
export function registerHistoryCommand(program: Command): void {
  const historyCommand = createHistoryCommand();
  historyCommand.action(async opts => {
    try {
      await runHistory({
        days: opts.days ? parseInt(opts.days, 10) : undefined,
        detail: opts.detail,
        cleanup: opts.cleanup,
      });
    } catch (error) {
      console.error('查看历史记录失败:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });
  program.addCommand(historyCommand);
}
