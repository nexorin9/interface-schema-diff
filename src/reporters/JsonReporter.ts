/**
 * JSON 报告生成器
 * 生成结构化差异报告，供其他系统集成
 */

import * as fs from 'fs';
import * as path from 'path';
import { DiffResult, DiffEntry, DiffType, DiffConfidence } from '../engine/IDiffResult';
import { CodingSystem } from '../engine/IUnifiedField';

/** JSON 报告生成器选项 */
export interface JsonReporterOptions {
  /** 输出目录路径（不含文件名） */
  outputDir?: string;
  /** 文件名前缀 */
  fileNamePrefix?: string;
  /** 是否格式化输出（2空格缩进） */
  formatted?: boolean;
  /** 是否包含元数据 */
  includeMetadata?: boolean;
  /** 缩进空格数 */
  indentSpaces?: number;
}

/** JSON 报告元数据 */
export interface JsonReportMetadata {
  /** 报告生成时间 */
  generatedAt: string;
  /** 系统A标识 */
  systemA: string;
  /** 系统B标识 */
  systemB: string;
  /** 差异总数 */
  totalDiffs: number;
  /** 系统A字段总数 */
  systemAFieldCount: number;
  /** 系统B字段总数 */
  systemBFieldCount: number;
  /** 报告生成时间（ISO格式） */
  timestamp: string;
}

/** JSON 报告统计摘要 */
export interface JsonReportSummary {
  /** 按差异类型统计 */
  byType: Record<string, number>;
  /** 按置信度统计 */
  byConfidence: Record<string, number>;
  /** 高置信度差异数 */
  highConfidenceCount: number;
  /** 中置信度差异数 */
  mediumConfidenceCount: number;
  /** 低置信度差异数 */
  lowConfidenceCount: number;
}

/** 单条差异条目（JSON序列化格式） */
export interface JsonDiffEntry {
  /** 差异唯一标识 */
  id: string;
  /** 差异类型 */
  diffType: string;
  /** 差异类型中文标签 */
  diffTypeLabel: string;
  /** 置信度 */
  confidence: string;
  /** 置信度中文标签 */
  confidenceLabel: string;
  /** 源系统字段代码 */
  systemAFieldCode: string;
  /** 目标系统字段代码 */
  systemBFieldCode: string;
  /** 源系统原始字段名 */
  systemAOriginalField: string;
  /** 目标系统原始字段名 */
  systemBOriginalField: string;
  /** 源系统编码 */
  systemACoding: string;
  /** 目标系统编码 */
  systemBCoding: string;
  /** 源系统原始值 */
  systemAValue: string;
  /** 目标系统原始值 */
  systemBValue: string;
  /** 差异描述 */
  description: string;
  /** 差异原因分析 */
  reason: string;
  /** 建议的排查步骤 */
  suggestedAction: string;
  /** 源系统标识 */
  systemAId: string;
  /** 目标系统标识 */
  systemBId: string;
}

/** JSON 报告完整结构 */
export interface JsonReport {
  /** 元数据 */
  metadata: JsonReportMetadata;
  /** 统计摘要 */
  summary: JsonReportSummary;
  /** 差异列表 */
  diffs: JsonDiffEntry[];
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
  [DiffConfidence.HIGH]: '高',
  [DiffConfidence.MEDIUM]: '中',
  [DiffConfidence.LOW]: '低',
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
 * JSON 报告生成器
 */
export class JsonReporter {
  private options: Required<JsonReporterOptions>;

  constructor(options: JsonReporterOptions = {}) {
    this.options = {
      outputDir: options.outputDir ?? './output',
      fileNamePrefix: options.fileNamePrefix ?? 'diff-report',
      formatted: options.formatted ?? true,
      includeMetadata: options.includeMetadata ?? true,
      indentSpaces: options.indentSpaces ?? 2,
    };
  }

  /**
   * 生成 JSON 报告对象
   */
  generateJsonReport(diffResult: DiffResult): JsonReport {
    return {
      metadata: this.buildMetadata(diffResult),
      summary: this.buildSummary(diffResult),
      diffs: this.buildDiffs(diffResult.diffs),
    };
  }

  /**
   * 生成 JSON 字符串
   */
  generateJsonString(diffResult: DiffResult): string {
    const report = this.generateJsonReport(diffResult);
    const indent = this.options.formatted ? this.options.indentSpaces : 0;

    if (indent > 0) {
      return JSON.stringify(report, null, indent);
    }
    return JSON.stringify(report);
  }

  /**
   * 生成 JSON 报告文件
   */
  async generateReport(diffResult: DiffResult): Promise<string> {
    // 确保输出目录存在
    if (!fs.existsSync(this.options.outputDir)) {
      fs.mkdirSync(this.options.outputDir, { recursive: true });
    }

    // 生成文件名（基于时间戳）
    const timestamp = this.getTimestamp();
    const fileName = `${this.options.fileNamePrefix}-${timestamp}.json`;
    const filePath = path.join(this.options.outputDir, fileName);

    // 生成 JSON 内容
    const jsonContent = this.generateJsonString(diffResult);

    // 写入文件
    return new Promise((resolve, reject) => {
      fs.writeFile(filePath, jsonContent, 'utf8', err => {
        if (err) {
          reject(err);
        } else {
          resolve(filePath);
        }
      });
    });
  }

  /**
   * 批量生成 JSON 报告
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
   * 生成汇总 JSON 报告（所有差异合并）
   */
  async generateSummaryReport(diffResults: DiffResult[]): Promise<string> {
    // 确保输出目录存在
    if (!fs.existsSync(this.options.outputDir)) {
      fs.mkdirSync(this.options.outputDir, { recursive: true });
    }

    const timestamp = this.getTimestamp();
    const fileName = `${this.options.fileNamePrefix}-summary-${timestamp}.json`;
    const filePath = path.join(this.options.outputDir, fileName);

    // 合并所有差异
    const allDiffs: JsonDiffEntry[] = [];
    const combinedSummary = this.combineSummaries(diffResults);

    for (const diffResult of diffResults) {
      allDiffs.push(...this.buildDiffs(diffResult.diffs));
    }

    const summaryReport: JsonReport = {
      metadata: {
        generatedAt: new Date().toISOString(),
        systemA: diffResults.length > 0 ? diffResults[0].systemAId : '',
        systemB: diffResults.length > 0 ? diffResults[0].systemBId : '',
        totalDiffs: allDiffs.length,
        systemAFieldCount: diffResults.reduce((sum, r) => sum + r.systemAFieldCount, 0),
        systemBFieldCount: diffResults.reduce((sum, r) => sum + r.systemBFieldCount, 0),
        timestamp: new Date().toISOString(),
      },
      summary: combinedSummary,
      diffs: allDiffs,
    };

    const indent = this.options.formatted ? this.options.indentSpaces : 0;
    const jsonContent =
      indent > 0 ? JSON.stringify(summaryReport, null, indent) : JSON.stringify(summaryReport);

    return new Promise((resolve, reject) => {
      fs.writeFile(filePath, jsonContent, 'utf8', err => {
        if (err) {
          reject(err);
        } else {
          resolve(filePath);
        }
      });
    });
  }

  /**
   * 构建元数据
   */
  private buildMetadata(diffResult: DiffResult): JsonReportMetadata {
    return {
      generatedAt: new Date().toISOString(),
      systemA: diffResult.systemAId,
      systemB: diffResult.systemBId,
      totalDiffs: diffResult.summary.totalDiffs,
      systemAFieldCount: diffResult.systemAFieldCount,
      systemBFieldCount: diffResult.systemBFieldCount,
      timestamp: diffResult.timestamp,
    };
  }

  /**
   * 构建统计摘要
   */
  private buildSummary(diffResult: DiffResult): JsonReportSummary {
    return {
      byType: this.convertRecordToStringKeys(diffResult.summary.byType, DIFF_TYPE_LABELS),
      byConfidence: this.convertRecordToStringKeys(
        diffResult.summary.byConfidence,
        CONFIDENCE_LABELS
      ),
      highConfidenceCount: diffResult.summary.highConfidenceCount,
      mediumConfidenceCount: diffResult.summary.mediumConfidenceCount,
      lowConfidenceCount: diffResult.summary.lowConfidenceCount,
    };
  }

  /**
   * 构建差异列表
   */
  private buildDiffs(diffs: DiffEntry[]): JsonDiffEntry[] {
    return diffs.map(diff => this.buildDiffEntry(diff));
  }

  /**
   * 构建单条差异条目
   */
  private buildDiffEntry(diff: DiffEntry): JsonDiffEntry {
    return {
      id: diff.id,
      diffType: diff.diffType,
      diffTypeLabel: DIFF_TYPE_LABELS[diff.diffType] || diff.diffType,
      confidence: diff.confidence,
      confidenceLabel: CONFIDENCE_LABELS[diff.confidence] || diff.confidence,
      systemAFieldCode: diff.systemAFieldCode || '',
      systemBFieldCode: diff.systemBFieldCode || '',
      systemAOriginalField: diff.systemAOriginalField || '',
      systemBOriginalField: diff.systemBOriginalField || '',
      systemACoding: CODING_SYSTEM_LABELS[diff.systemACoding] || diff.systemACoding,
      systemBCoding: CODING_SYSTEM_LABELS[diff.systemBCoding] || diff.systemBCoding,
      systemAValue: diff.systemAValue || '',
      systemBValue: diff.systemBValue || '',
      description: diff.description || '',
      reason: diff.reason || '',
      suggestedAction: diff.suggestedAction || '',
      systemAId: diff.systemAId,
      systemBId: diff.systemBId,
    };
  }

  /**
   * 合并多个统计摘要
   */
  private combineSummaries(diffResults: DiffResult[]): JsonReportSummary {
    const combined: JsonReportSummary = {
      byType: {},
      byConfidence: {},
      highConfidenceCount: 0,
      mediumConfidenceCount: 0,
      lowConfidenceCount: 0,
    };

    // 初始化计数
    Object.values(DiffType).forEach(type => {
      combined.byType[type] = 0;
    });
    Object.values(DiffConfidence).forEach(conf => {
      combined.byConfidence[conf] = 0;
    });

    // 合并统计
    for (const result of diffResults) {
      const summary = this.buildSummary(result);

      for (const [key, value] of Object.entries(summary.byType)) {
        combined.byType[key] = (combined.byType[key] || 0) + value;
      }

      for (const [key, value] of Object.entries(summary.byConfidence)) {
        combined.byConfidence[key] = (combined.byConfidence[key] || 0) + value;
      }

      combined.highConfidenceCount += summary.highConfidenceCount;
      combined.mediumConfidenceCount += summary.mediumConfidenceCount;
      combined.lowConfidenceCount += summary.lowConfidenceCount;
    }

    return combined;
  }

  /**
   * 将枚举键转换为中文字符串
   */
  private convertRecordToStringKeys<T extends string | number>(
    record: Record<string, number>,
    labelMap: Record<string, string>
  ): Record<string, number> {
    const result: Record<string, number> = {};

    for (const [key, value] of Object.entries(record)) {
      const label = labelMap[key] || key;
      result[label] = value;
    }

    return result;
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
  getOptions(): Readonly<Required<JsonReporterOptions>> {
    return { ...this.options };
  }
}

/**
 * 创建 JSON 报告生成器实例（快捷函数）
 */
export function createJsonReporter(options?: JsonReporterOptions): JsonReporter {
  return new JsonReporter(options);
}
