/**
 * CLI 彩色报告生成器
 * 在终端输出带颜色的差异摘要表格，支持 --verbose 和 --summary 两种模式
 */

import chalk from 'chalk';
import { DiffResult, DiffEntry, DiffType, DiffConfidence } from '../engine/IDiffResult';

/** CLI 报告生成器选项 */
export interface CliReporterOptions {
  /** 是否使用颜色 */
  color?: boolean;
  /** 输出模式：summary(统计摘要) / verbose(完整列表) / json(JSON格式) */
  mode?: 'summary' | 'verbose' | 'json';
  /** 输出格式：table(表格) / list(列表) / json */
  format?: 'table' | 'list' | 'json';
  /** 是否显示统计摘要 */
  showSummary?: boolean;
  /** 是否显示上下文说明 */
  showContext?: boolean;
}

/** 差异类型颜色配置 */
const DIFF_TYPE_COLORS: Record<DiffType, (s: string) => string> = {
  [DiffType.CODE_MISMATCH]: chalk.red,
  [DiffType.MISSING_IN_SYSTEM]: chalk.yellow,
  [DiffType.EXTRA_IN_SYSTEM]: chalk.blue,
  [DiffType.AMBIGUOUS_MAPPING]: chalk.cyan,
  [DiffType.VALUE_DOMAIN_MISMATCH]: chalk.magenta,
  [DiffType.TYPE_MISMATCH]: chalk.green,
};

/** 差异类型中文标签 */
const DIFF_TYPE_LABELS: Record<DiffType, string> = {
  [DiffType.CODE_MISMATCH]: '编码差异',
  [DiffType.MISSING_IN_SYSTEM]: '字段缺失',
  [DiffType.EXTRA_IN_SYSTEM]: '字段多余',
  [DiffType.AMBIGUOUS_MAPPING]: '映射歧义',
  [DiffType.VALUE_DOMAIN_MISMATCH]: '值域差异',
  [DiffType.TYPE_MISMATCH]: '类型差异',
};

/** 置信度颜色 */
const CONFIDENCE_COLORS: Record<DiffConfidence, (s: string) => string> = {
  [DiffConfidence.HIGH]: chalk.bgRed.white,
  [DiffConfidence.MEDIUM]: chalk.bgYellow.black,
  [DiffConfidence.LOW]: chalk.bgBlue.white,
};

/** 置信度中文标签 */
const CONFIDENCE_LABELS: Record<DiffConfidence, string> = {
  [DiffConfidence.HIGH]: '高',
  [DiffConfidence.MEDIUM]: '中',
  [DiffConfidence.LOW]: '低',
};

/**
 * CLI 彩色报告生成器
 */
export class CliReporter {
  private options: Required<CliReporterOptions>;

  constructor(options: CliReporterOptions = {}) {
    this.options = {
      color: options.color ?? true,
      mode: options.mode ?? 'verbose',
      format: options.format ?? 'list',
      showSummary: options.showSummary ?? true,
      showContext: options.showContext ?? true,
    };
  }

  /**
   * 生成 CLI 报告字符串
   */
  generateReport(diffResult: DiffResult): string {
    switch (this.options.mode) {
      case 'summary':
        return this.generateSummaryReport(diffResult);
      case 'json':
        return this.generateJsonMode(diffResult);
      case 'verbose':
      default:
        return this.generateVerboseReport(diffResult);
    }
  }

  /**
   * 输出到控制台
   */
  printReport(diffResult: DiffResult): void {
    const report = this.generateReport(diffResult);
    console.log(report);
  }

  /**
   * 生成统计摘要报告
   */
  private generateSummaryReport(diffResult: DiffResult): string {
    const lines: string[] = [];

    // 标题
    lines.push(this.colorizeTitle('═'.repeat(50)));
    lines.push(this.colorizeTitle('  接口字段口径差异摘要'));
    lines.push(this.colorizeTitle('═'.repeat(50)));

    // 元数据
    lines.push('');
    lines.push(
      `  比对系统: ${chalk.bold(diffResult.systemAId)} vs ${chalk.bold(diffResult.systemBId)}`
    );
    lines.push(`  比对时间: ${diffResult.timestamp}`);
    lines.push(`  系统A字段数: ${chalk.cyan(diffResult.systemAFieldCount.toString())}`);
    lines.push(`  系统B字段数: ${chalk.cyan(diffResult.systemBFieldCount.toString())}`);
    lines.push('');

    // 差异统计
    lines.push(this.colorizeTitle('─'.repeat(50)));
    lines.push(
      `  ${chalk.bold('差异统计')} (共 ${chalk.red(diffResult.summary.totalDiffs.toString())} 项)`
    );
    lines.push(this.colorizeTitle('─'.repeat(50)));
    lines.push('');

    // 按类型统计
    lines.push(`  ${chalk.bold('按类型统计:')}`);
    for (const [diffType, count] of Object.entries(diffResult.summary.byType)) {
      if (count > 0) {
        const color = DIFF_TYPE_COLORS[diffType as DiffType] || chalk.white;
        const label = DIFF_TYPE_LABELS[diffType as DiffType] || diffType;
        lines.push(`    ${color('●')} ${label}: ${chalk.bold(count.toString())}`);
      }
    }
    lines.push('');

    // 按置信度统计
    lines.push(`  ${chalk.bold('按置信度统计:')}`);
    lines.push(
      `    ${chalk.bgRed.white(' 高 ')} 高置信度: ${chalk.bold(diffResult.summary.highConfidenceCount.toString())}`
    );
    lines.push(
      `    ${chalk.bgYellow.black(' 中 ')} 中置信度: ${chalk.bold(diffResult.summary.mediumConfidenceCount.toString())}`
    );
    lines.push(
      `    ${chalk.bgBlue.white(' 低 ')} 低置信度: ${chalk.bold(diffResult.summary.lowConfidenceCount.toString())}`
    );
    lines.push('');

    // 底部
    lines.push(this.colorizeTitle('═'.repeat(50)));

    return lines.join('\n');
  }

  /**
   * 生成详细报告（verbose模式）
   */
  private generateVerboseReport(diffResult: DiffResult): string {
    const lines: string[] = [];

    // 标题
    lines.push(this.colorizeTitle('═'.repeat(60)));
    lines.push(this.colorizeTitle('  接口字段口径差异报告'));
    lines.push(this.colorizeTitle('═'.repeat(60)));

    // 元数据
    lines.push('');
    lines.push(
      `  比对系统: ${chalk.bold(diffResult.systemAId)} vs ${chalk.bold(diffResult.systemBId)}`
    );
    lines.push(`  比对时间: ${diffResult.timestamp}`);
    lines.push(`  系统A字段数: ${chalk.cyan(diffResult.systemAFieldCount.toString())}`);
    lines.push(`  系统B字段数: ${chalk.cyan(diffResult.systemBFieldCount.toString())}`);
    lines.push(`  差异总数: ${chalk.red(diffResult.summary.totalDiffs.toString())}`);
    lines.push('');

    // 如果没有差异
    if (diffResult.diffs.length === 0) {
      lines.push(chalk.green('  ✓ 未检测到字段口径差异'));
      lines.push('');
      return lines.join('\n');
    }

    //差异列表
    lines.push(this.colorizeTitle('─'.repeat(60)));
    lines.push(`  ${chalk.bold('差异详情')}:`);
    lines.push(this.colorizeTitle('─'.repeat(60)));
    lines.push('');

    for (const diff of diffResult.diffs) {
      lines.push(this.formatDiffEntry(diff));
    }

    // 底部
    lines.push('');
    lines.push(this.colorizeTitle('═'.repeat(60)));

    return lines.join('\n');
  }

  /**
   * 格式化单条差异条目
   */
  private formatDiffEntry(diff: DiffEntry): string {
    const lines: string[] = [];
    const typeColor = DIFF_TYPE_COLORS[diff.diffType] || chalk.white;
    const confBadge = CONFIDENCE_COLORS[diff.confidence] || chalk.bgGray.white;
    const typeLabel = DIFF_TYPE_LABELS[diff.diffType] || diff.diffType;
    const confLabel = CONFIDENCE_LABELS[diff.confidence] || diff.confidence;

    // 类型色块 + 字段路径
    lines.push(`  ${typeColor('█')} ${typeColor(typeLabel)} ${confBadge(` ${confLabel} `)}`);
    lines.push(
      `    字段: ${chalk.bold(diff.systemAFieldCode || '-')} vs ${chalk.bold(diff.systemBFieldCode || '-')}`
    );
    lines.push(
      `    原始名: ${diff.systemAOriginalField || '-'} / ${diff.systemBOriginalField || '-'}`
    );

    // 描述
    if (diff.description) {
      lines.push(`    说明: ${diff.description}`);
    }

    // 上下文说明
    if (this.options.showContext && diff.suggestedAction) {
      lines.push(`    排查: ${diff.suggestedAction}`);
    }

    lines.push('');
    return lines.join('\n');
  }

  /**
   * 生成 JSON 格式报告
   */
  private generateJsonMode(diffResult: DiffResult): string {
    const report = {
      metadata: {
        systemA: diffResult.systemAId,
        systemB: diffResult.systemBId,
        timestamp: diffResult.timestamp,
        systemAFieldCount: diffResult.systemAFieldCount,
        systemBFieldCount: diffResult.systemBFieldCount,
        totalDiffs: diffResult.summary.totalDiffs,
      },
      summary: {
        byType: {} as Record<string, number>,
        byConfidence: {} as Record<string, number>,
        highConfidenceCount: diffResult.summary.highConfidenceCount,
        mediumConfidenceCount: diffResult.summary.mediumConfidenceCount,
        lowConfidenceCount: diffResult.summary.lowConfidenceCount,
      },
      diffs: diffResult.diffs.map(diff => ({
        id: diff.id,
        diffType: DIFF_TYPE_LABELS[diff.diffType] || diff.diffType,
        confidence: CONFIDENCE_LABELS[diff.confidence] || diff.confidence,
        systemAField: diff.systemAFieldCode,
        systemBField: diff.systemBFieldCode,
        systemAOriginal: diff.systemAOriginalField,
        systemBOriginal: diff.systemBOriginalField,
        description: diff.description,
        reason: diff.reason,
        suggestedAction: diff.suggestedAction,
      })),
    };

    // 转换枚举键为中文
    for (const [key, value] of Object.entries(diffResult.summary.byType)) {
      report.summary.byType[DIFF_TYPE_LABELS[key as DiffType] || key] = value;
    }
    for (const [key, value] of Object.entries(diffResult.summary.byConfidence)) {
      report.summary.byConfidence[CONFIDENCE_LABELS[key as DiffConfidence] || key] = value;
    }

    return JSON.stringify(report, null, 2);
  }

  /**
   * 生成表格形式报告
   */
  private generateTableReport(diffResult: DiffResult): string {
    if (diffResult.diffs.length === 0) {
      return chalk.green('  ✓ 未检测到字段口径差异');
    }

    const lines: string[] = [];
    const typeWidth = 8;
    const fieldWidth = 20;
    const confWidth = 4;

    // 表头
    lines.push('');
    lines.push(
      `  ${chalk.bold('类型'.padEnd(typeWidth))}` +
        ` ${chalk.bold('置信度'.padEnd(confWidth))}` +
        ` ${chalk.bold('系统A字段'.padEnd(fieldWidth))}` +
        ` ${chalk.bold('系统B字段'.padEnd(fieldWidth))}` +
        ` ${chalk.bold('说明')}`
    );
    lines.push(this.colorizeTitle('─'.repeat(80)));

    // 数据行
    for (const diff of diffResult.diffs) {
      const typeLabel = DIFF_TYPE_LABELS[diff.diffType] || diff.diffType;
      const typeColor = DIFF_TYPE_COLORS[diff.diffType] || chalk.white;
      const confLabel = CONFIDENCE_LABELS[diff.confidence] || diff.confidence;

      lines.push(
        `  ${typeColor(typeLabel.padEnd(typeWidth))}` +
          ` ${confLabel.padEnd(confWidth)}` +
          ` ${(diff.systemAFieldCode || '-').padEnd(fieldWidth)}` +
          ` ${(diff.systemBFieldCode || '-').padEnd(fieldWidth)}` +
          ` ${diff.description || '-'}`
      );
    }

    lines.push('');
    return lines.join('\n');
  }

  /**
   * 颜色化标题分隔线
   */
  private colorizeTitle(line: string): string {
    return chalk.cyan(line);
  }

  /**
   * 获取当前选项
   */
  getOptions(): Readonly<Required<CliReporterOptions>> {
    return { ...this.options };
  }
}

/**
 * 创建 CLI 报告生成器实例（快捷函数）
 */
export function createCliReporter(options?: CliReporterOptions): CliReporter {
  return new CliReporter(options);
}
