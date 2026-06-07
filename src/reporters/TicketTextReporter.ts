/**
 * 工单文本导出模块
 * 输出符合信息科工单格式的纯文本，可直接复制进工单系统
 */

import * as fs from 'fs';
import * as path from 'path';
import { DiffResult, DiffEntry, DiffType, DiffConfidence } from '../engine/IDiffResult';
import { DiffContextGenerator, DiffContext } from '../engine/DiffContextGenerator';
import { CodingSystem } from '../engine/IUnifiedField';

/** 工单文本生成器选项 */
export interface TicketTextReporterOptions {
  /** 输出目录路径（不含文件名） */
  outputDir?: string;
  /** 文件名前缀 */
  fileNamePrefix?: string;
  /** 是否包含头部元数据 */
  includeHeader?: boolean;
  /** 是否按接口名称分组输出 */
  groupByInterface?: boolean;
  /** 工单格式模板 */
  template?: 'minimal' | 'standard' | 'detailed';
}

/** 差异类型中文标签映射 */
const DIFF_TYPE_LABELS: Record<DiffType, string> = {
  [DiffType.CODE_MISMATCH]: '编码差异',
  [DiffType.MISSING_IN_SYSTEM]: '字段缺失',
  [DiffType.EXTRA_IN_SYSTEM]: '字段多余',
  [DiffType.AMBIGUOUS_MAPPING]: '映射歧义',
  [DiffType.VALUE_DOMAIN_MISMATCH]: '值域差异',
  [DiffType.TYPE_MISMATCH]: '类型差异',
};

/** 置信度中文标签映射 */
const CONFIDENCE_LABELS: Record<DiffConfidence, string> = {
  [DiffConfidence.HIGH]: '高置信度',
  [DiffConfidence.MEDIUM]: '中置信度',
  [DiffConfidence.LOW]: '低置信度',
};

/** 编码系统中文字典 */
const CODING_SYSTEM_LABELS: Record<CodingSystem, string> = {
  [CodingSystem.INTRA]: '院内编码',
  [CodingSystem.NATIONAL]: '国家标准编码',
  [CodingSystem.HL7]: 'HL7编码',
  [CodingSystem.LOCAL]: '本地/厂商编码',
  [CodingSystem.UNKNOWN]: '未知编码',
};

/**
 * 工单文本导出模块
 * 生成符合信息科工单格式的纯文本，可直接复制进工单系统
 */
export class TicketTextReporter {
  private options: Required<TicketTextReporterOptions>;
  private contextGenerator: DiffContextGenerator;

  constructor(options: TicketTextReporterOptions = {}) {
    this.options = {
      outputDir: options.outputDir ?? './output',
      fileNamePrefix: options.fileNamePrefix ?? 'ticket',
      includeHeader: options.includeHeader ?? true,
      groupByInterface: options.groupByInterface ?? true,
      template: options.template ?? 'standard',
    };

    this.contextGenerator = new DiffContextGenerator({
      ticketTemplate:
        this.options.template === 'detailed'
          ? 'detailed'
          : this.options.template === 'minimal'
            ? 'minimal'
            : 'standard',
    });
  }

  /**
   * 生成工单文本字符串
   */
  generateTicketText(diffResult: DiffResult): string {
    const contexts = this.contextGenerator.generateContexts(diffResult.diffs);

    if (this.options.groupByInterface) {
      return this.generateGroupedText(diffResult, contexts);
    } else {
      return this.generateFlatText(diffResult, contexts);
    }
  }

  /**
   * 生成工单文本文件
   */
  async generateReport(diffResult: DiffResult): Promise<string> {
    // 确保输出目录存在
    if (!fs.existsSync(this.options.outputDir)) {
      fs.mkdirSync(this.options.outputDir, { recursive: true });
    }

    // 生成文件名（基于时间戳）
    const timestamp = this.getTimestamp();
    const fileName = `${this.options.fileNamePrefix}-${timestamp}.txt`;
    const filePath = path.join(this.options.outputDir, fileName);

    // 生成工单文本内容
    const ticketText = this.generateTicketText(diffResult);

    // 写入文件
    return new Promise((resolve, reject) => {
      fs.writeFile(filePath, ticketText, 'utf8', err => {
        if (err) {
          reject(err);
        } else {
          resolve(filePath);
        }
      });
    });
  }

  /**
   * 批量生成工单文本文件
   */
  async generateBatchReports(diffResults: DiffResult[]): Promise<string[]> {
    const filePaths: string[] = [];

    for (const result of diffResults) {
      const filePath = await this.generateReport(result);
      filePaths.push(filePath);
    }

    return filePaths;
  }

  /**
   * 生成按接口分组的工单文本
   */
  private generateGroupedText(diffResult: DiffResult, contexts: DiffContext[]): string {
    const lines: string[] = [];

    // 头部元数据
    if (this.options.includeHeader) {
      lines.push('='.repeat(60));
      lines.push('接口字段口径差异工单');
      lines.push('='.repeat(60));
      lines.push(`比对时间：${this.formatTimestamp(diffResult.timestamp)}`);
      lines.push(`系统A：${diffResult.systemAId}`);
      lines.push(`系统B：${diffResult.systemBId}`);
      lines.push(`差异总数：${diffResult.summary.totalDiffs}`);
      lines.push(`系统A字段数：${diffResult.systemAFieldCount}`);
      lines.push(`系统B字段数：${diffResult.systemBFieldCount}`);
      lines.push('='.repeat(60));
      lines.push('');
    }

    // 按涉及系统分组
    const grouped = this.groupByInterface(contexts);

    if (grouped.size === 0) {
      lines.push('（无差异）');
      return lines.join('\n');
    }

    let groupIndex = 0;
    for (const [groupKey, groupContexts] of grouped) {
      groupIndex++;
      lines.push('='.repeat(40));
      lines.push(`【分组 ${groupIndex}】${groupKey}`);
      lines.push(`差异数量：${groupContexts.length}`);
      lines.push('='.repeat(40));
      lines.push('');

      for (const ctx of groupContexts) {
        lines.push(this.formatSingleDiff(ctx));
        lines.push('');
      }

      lines.push('');
    }

    // 尾部
    lines.push('='.repeat(60));
    lines.push('工单生成完毕');
    lines.push('='.repeat(60));

    return lines.join('\n');
  }

  /**
   * 生成扁平化工单文本（不分组）
   */
  private generateFlatText(diffResult: DiffResult, contexts: DiffContext[]): string {
    const lines: string[] = [];

    // 头部元数据
    if (this.options.includeHeader) {
      lines.push('='.repeat(60));
      lines.push('接口字段口径差异工单');
      lines.push('='.repeat(60));
      lines.push(`比对时间：${this.formatTimestamp(diffResult.timestamp)}`);
      lines.push(`系统A：${diffResult.systemAId}`);
      lines.push(`系统B：${diffResult.systemBId}`);
      lines.push(`差异总数：${diffResult.summary.totalDiffs}`);
      lines.push('='.repeat(60));
      lines.push('');
    }

    // 逐条输出差异
    for (let i = 0; i < contexts.length; i++) {
      const ctx = contexts[i];
      lines.push(`【差异 ${i + 1}】`);
      lines.push(this.formatSingleDiff(ctx));
      lines.push('');
      lines.push('-'.repeat(40));
      lines.push('');
    }

    // 尾部
    lines.push('='.repeat(60));
    lines.push('工单生成完毕');
    lines.push('='.repeat(60));

    return lines.join('\n');
  }

  /**
   * 格式化单条差异为工单文本
   * 输出格式：[系统A字段] vs [系统B字段]：差异类型（置信度）\n说明：...\n建议排查：...
   */
  private formatSingleDiff(ctx: DiffContext): string {
    const lines: string[] = [];

    // 系统A字段 vs 系统B字段
    const systemAField =
      ctx.fieldComparison.systemA.fieldCode ||
      ctx.fieldComparison.systemA.originalField ||
      '(未知)';
    const systemBField =
      ctx.fieldComparison.systemB.fieldCode ||
      ctx.fieldComparison.systemB.originalField ||
      '(缺失)';
    lines.push(
      `[${systemAField}] vs [${systemBField}]：${ctx.diffTypeLabel}（${ctx.confidenceLabel}）`
    );

    // 说明
    lines.push(
      `说明：${
        ctx.ticketBody
          .split('\n')
          .filter(l => l.trim())
          .slice(1)
          .join(' ')
          .replace(/##/g, '')
          .trim() || ctx.ticketTitle
      }`
    );

    // 建议排查步骤
    if (ctx.suggestedSteps.length > 0) {
      lines.push(`建议排查：${ctx.suggestedSteps.join('；')}`);
    }

    return lines.join('\n');
  }

  /**
   * 按接口名称分组差异
   */
  private groupByInterface(contexts: DiffContext[]): Map<string, DiffContext[]> {
    const grouped = new Map<string, DiffContext[]>();

    for (const ctx of contexts) {
      const key = `${ctx.involvedSystems.systemA} >>> ${ctx.involvedSystems.systemB}`;
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key)!.push(ctx);
    }

    return grouped;
  }

  /**
   * 格式化时间戳
   */
  private formatTimestamp(timestamp: string): string {
    try {
      const date = new Date(timestamp);
      return date.toLocaleString('zh-CN');
    } catch {
      return timestamp;
    }
  }

  /**
   * 获取时间戳字符串
   */
  private getTimestamp(): string {
    const now = new Date();
    return now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  }

  /**
   * 获取当前选项
   */
  getOptions(): Readonly<Required<TicketTextReporterOptions>> {
    return { ...this.options };
  }
}

/**
 * 创建工单文本导出器实例（快捷函数）
 */
export function createTicketTextReporter(options?: TicketTextReporterOptions): TicketTextReporter {
  return new TicketTextReporter(options);
}
