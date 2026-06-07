/**
 * CSV 报告生成器
 * 生成字段口径对照矩阵 CSV，支持 Excel 直接打开
 */

import { stringify } from 'csv-stringify';
import * as fs from 'fs';
import * as path from 'path';
import { DiffResult, DiffEntry, DiffType, DiffConfidence } from '../engine/IDiffResult';
import { DiffContextGenerator, DiffContext } from '../engine/DiffContextGenerator';
import { CodingSystem } from '../engine/IUnifiedField';

/** CSV 列配置 */
export interface CsvColumnConfig {
  /** 列名（中文） */
  header: string;
  /** 对应的 DiffEntry 字段路径 */
  fieldPath: string;
  /** 是否启用 */
  enabled: boolean;
}

/** CSV 报告生成器选项 */
export interface CsvReporterOptions {
  /** 输出文件路径（不含文件名） */
  outputDir?: string;
  /** 是否包含表头 */
  includeHeader?: boolean;
  /** 列配置（默认全部启用） */
  columnConfig?: CsvColumnConfig[];
  /** 是否生成上下文说明 */
  includeContext?: boolean;
  /** 是否包含元数据行 */
  includeMetadata?: boolean;
  /** 文件名前缀 */
  fileNamePrefix?: string;
}

/** 默认列配置 */
export const DEFAULT_CSV_COLUMNS: CsvColumnConfig[] = [
  { header: '系统A字段', fieldPath: 'systemAFieldCode', enabled: true },
  { header: '系统B字段', fieldPath: 'systemBFieldCode', enabled: true },
  { header: '标准字段代码', fieldPath: 'fieldCode', enabled: true },
  { header: '差异类型', fieldPath: 'diffType', enabled: true },
  { header: '置信度', fieldPath: 'confidence', enabled: true },
  { header: '差异描述', fieldPath: 'description', enabled: true },
  { header: '系统A原始字段', fieldPath: 'systemAOriginalField', enabled: true },
  { header: '系统B原始字段', fieldPath: 'systemBOriginalField', enabled: true },
  { header: '系统A编码', fieldPath: 'systemACoding', enabled: true },
  { header: '系统B编码', fieldPath: 'systemBCoding', enabled: true },
  { header: '系统A原始值', fieldPath: 'systemAValue', enabled: true },
  { header: '系统B原始值', fieldPath: 'systemBValue', enabled: true },
  { header: '差异原因', fieldPath: 'reason', enabled: true },
  { header: '建议排查', fieldPath: 'suggestedAction', enabled: true },
];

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
 * CSV 报告生成器
 */
export class CsvReporter {
  private options: Required<CsvReporterOptions>;
  private columnConfig: CsvColumnConfig[];
  private contextGenerator: DiffContextGenerator;

  constructor(options: CsvReporterOptions = {}) {
    this.options = {
      outputDir: options.outputDir ?? './output',
      includeHeader: options.includeHeader ?? true,
      includeContext: options.includeContext ?? true,
      includeMetadata: options.includeMetadata ?? false,
      fileNamePrefix: options.fileNamePrefix ?? 'diff-report',
      columnConfig: options.columnConfig ?? DEFAULT_CSV_COLUMNS.filter(c => c.enabled),
    };

    // 只保留启用的列
    this.columnConfig = (options.columnConfig ?? DEFAULT_CSV_COLUMNS).filter(c => c.enabled);

    this.contextGenerator = new DiffContextGenerator();
  }

  /**
   * 生成 CSV 字符串
   */
  generateCsvString(diffResult: DiffResult): string {
    const rows: string[][] = [];
    const diffContexts = this.contextGenerator.generateContexts(diffResult.diffs);

    // 添加元数据行（可选）
    if (this.options.includeMetadata) {
      rows.push([
        `# 系统A: ${diffResult.systemAId}`,
        `# 系统B: ${diffResult.systemBId}`,
        `# 检测时间: ${diffResult.timestamp}`,
        `# 差异总数: ${diffResult.summary.totalDiffs}`,
      ]);
    }

    // 添加表头
    if (this.options.includeHeader) {
      rows.push(this.columnConfig.map(col => col.header));
    }

    // 添加数据行
    for (let i = 0; i < diffResult.diffs.length; i++) {
      const diff = diffResult.diffs[i];
      const context = diffContexts[i];
      rows.push(this.formatRow(diff, context));
    }

    return rows.map(row => this.escapeCsvRow(row)).join('\n');
  }

  /**
   * 生成 CSV 文件
   */
  async generateReport(diffResult: DiffResult): Promise<string> {
    // 确保输出目录存在
    if (!fs.existsSync(this.options.outputDir)) {
      fs.mkdirSync(this.options.outputDir, { recursive: true });
    }

    // 生成文件名
    const timestamp = this.getTimestamp();
    const fileName = `${this.options.fileNamePrefix}-${timestamp}.csv`;
    const filePath = path.join(this.options.outputDir, fileName);

    // 生成 CSV 内容
    const csvContent = this.generateCsvString(diffResult);

    // 写入文件
    return new Promise((resolve, reject) => {
      fs.writeFile(filePath, '\uFEFF' + csvContent, 'utf8', err => {
        if (err) {
          reject(err);
        } else {
          resolve(filePath);
        }
      });
    });
  }

  /**
   * 批量生成 CSV（多条 DiffResult）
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
   * 生成汇总 CSV（所有差异放在一起）
   */
  async generateSummaryReport(diffResults: DiffResult[]): Promise<string> {
    // 确保输出目录存在
    if (!fs.existsSync(this.options.outputDir)) {
      fs.mkdirSync(this.options.outputDir, { recursive: true });
    }

    const timestamp = this.getTimestamp();
    const fileName = `${this.options.fileNamePrefix}-summary-${timestamp}.csv`;
    const filePath = path.join(this.options.outputDir, fileName);

    const allRows: string[][] = [];

    // 添加表头
    if (this.options.includeHeader) {
      allRows.push(this.columnConfig.map(col => col.header));
    }

    // 添加所有差异
    for (const diffResult of diffResults) {
      const diffContexts = this.contextGenerator.generateContexts(diffResult.diffs);
      for (let i = 0; i < diffResult.diffs.length; i++) {
        allRows.push(this.formatRow(diffResult.diffs[i], diffContexts[i]));
      }
    }

    const csvContent = allRows.map(row => this.escapeCsvRow(row)).join('\n');

    return new Promise((resolve, reject) => {
      fs.writeFile(filePath, '\uFEFF' + csvContent, 'utf8', err => {
        if (err) {
          reject(err);
        } else {
          resolve(filePath);
        }
      });
    });
  }

  /**
   * 获取当前列配置
   */
  getColumnConfig(): CsvColumnConfig[] {
    return [...this.columnConfig];
  }

  /**
   * 设置列配置
   */
  setColumnConfig(config: CsvColumnConfig[]): void {
    this.columnConfig = config.filter(c => c.enabled);
  }

  /**
   * 格式化单行数据
   */
  private formatRow(diff: DiffEntry, context: DiffContext): string[] {
    return this.columnConfig.map(col => {
      return this.getFieldValue(diff, col.fieldPath, context);
    });
  }

  /**
   * 获取字段值
   */
  private getFieldValue(diff: DiffEntry, fieldPath: string, context: DiffContext): string {
    switch (fieldPath) {
      case 'systemAFieldCode':
        return diff.systemAFieldCode || '';
      case 'systemBFieldCode':
        return diff.systemBFieldCode || '';
      case 'fieldCode':
        return diff.systemAFieldCode || diff.systemBFieldCode || '';
      case 'diffType':
        return DIFF_TYPE_LABELS[diff.diffType] || diff.diffType;
      case 'confidence':
        return CONFIDENCE_LABELS[diff.confidence] || diff.confidence;
      case 'description':
        return diff.description || '';
      case 'systemAOriginalField':
        return diff.systemAOriginalField || '';
      case 'systemBOriginalField':
        return diff.systemBOriginalField || '';
      case 'systemACoding':
        return CODING_SYSTEM_LABELS[diff.systemACoding] || diff.systemACoding;
      case 'systemBCoding':
        return CODING_SYSTEM_LABELS[diff.systemBCoding] || diff.systemBCoding;
      case 'systemAValue':
        return diff.systemAValue || '';
      case 'systemBValue':
        return diff.systemBValue || '';
      case 'reason':
        return diff.reason || context.possibleReasons.join('；') || '';
      case 'suggestedAction':
        return diff.suggestedAction || context.suggestedSteps.join('；') || '';
      default:
        return '';
    }
  }

  /**
   * 转义 CSV 行
   */
  private escapeCsvRow(row: string[]): string {
    return row.map(cell => this.escapeCsvCell(cell)).join(',');
  }

  /**
   * 转义 CSV 单元格
   */
  private escapeCsvCell(cell: string): string {
    if (cell === null || cell === undefined) {
      return '';
    }

    const cellStr = String(cell);

    // 如果包含逗号、引号或换行符，需要用引号包裹
    if (
      cellStr.includes(',') ||
      cellStr.includes('"') ||
      cellStr.includes('\n') ||
      cellStr.includes('\r')
    ) {
      // 双引号转义
      return `"${cellStr.replace(/"/g, '""')}"`;
    }

    return cellStr;
  }

  /**
   * 获取时间戳字符串
   */
  private getTimestamp(): string {
    const now = new Date();
    return now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  }
}

/**
 * 创建 CSV 报告生成器实例（快捷函数）
 */
export function createCsvReporter(options?: CsvReporterOptions): CsvReporter {
  return new CsvReporter(options);
}
