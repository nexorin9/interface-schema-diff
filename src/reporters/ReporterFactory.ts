/**
 * 报告生成器工厂
 * 根据配置自动选择报告格式，支持多格式同时输出
 */

import { DiffResult } from '../engine/IDiffResult';
import { CsvReporter, CsvReporterOptions } from './CsvReporter';
import { JsonReporter, JsonReporterOptions } from './JsonReporter';
import { CliReporter, CliReporterOptions } from './CliReporter';
import { TicketTextReporter, TicketTextReporterOptions } from './TicketTextReporter';

/** 支持的报告格式 */
export type ReportFormat = 'csv' | 'json' | 'cli' | 'ticket';

/** 报告生成器接口 */
export interface IReporter {
  /** 生成报告（文件） */
  generateReport(diffResult: DiffResult): Promise<string>;
  /** 生成报告字符串 */
  generateReportString(diffResult: DiffResult): string;
}

/** CSV 生成器包装 */
class CsvReporterWrapper implements IReporter {
  private reporter: CsvReporter;

  constructor(options?: CsvReporterOptions) {
    this.reporter = new CsvReporter(options);
  }

  async generateReport(diffResult: DiffResult): Promise<string> {
    return this.reporter.generateReport(diffResult);
  }

  generateReportString(diffResult: DiffResult): string {
    return this.reporter.generateCsvString(diffResult);
  }
}

/** JSON 生成器包装 */
class JsonReporterWrapper implements IReporter {
  private reporter: JsonReporter;

  constructor(options?: JsonReporterOptions) {
    this.reporter = new JsonReporter(options);
  }

  async generateReport(diffResult: DiffResult): Promise<string> {
    return this.reporter.generateReport(diffResult);
  }

  generateReportString(diffResult: DiffResult): string {
    return this.reporter.generateJsonString(diffResult);
  }
}

/** CLI 生成器包装 */
class CliReporterWrapper implements IReporter {
  private reporter: CliReporter;

  constructor(options?: CliReporterOptions) {
    this.reporter = new CliReporter(options);
  }

  async generateReport(diffResult: DiffResult): Promise<string> {
    // CLI 输出到控制台，不写文件
    this.reporter.printReport(diffResult);
    return Promise.resolve('[CLI output to console]');
  }

  generateReportString(diffResult: DiffResult): string {
    return this.reporter.generateReport(diffResult);
  }
}

/** Ticket 生成器包装 */
class TicketReporterWrapper implements IReporter {
  private reporter: TicketTextReporter;

  constructor(options?: TicketTextReporterOptions) {
    this.reporter = new TicketTextReporter(options);
  }

  async generateReport(diffResult: DiffResult): Promise<string> {
    return this.reporter.generateReport(diffResult);
  }

  generateReportString(diffResult: DiffResult): string {
    return this.reporter.generateTicketText(diffResult);
  }
}

/** 报告生成器工厂选项 */
export interface ReporterFactoryOptions {
  /** 输出的格式列表 */
  formats?: ReportFormat[];
  /** CSV 选项 */
  csvOptions?: CsvReporterOptions;
  /** JSON 选项 */
  jsonOptions?: JsonReporterOptions;
  /** CLI 选项 */
  cliOptions?: CliReporterOptions;
  /** Ticket 选项 */
  ticketOptions?: TicketTextReporterOptions;
}

/**
 * 报告生成器工厂
 * 根据配置自动选择报告格式，支持多格式同时输出
 */
export class ReporterFactory {
  private reporters: Map<ReportFormat, IReporter>;
  private formats: ReportFormat[];

  constructor(options: ReporterFactoryOptions = {}) {
    this.formats = options.formats ?? ['cli'];
    this.reporters = new Map();

    // 初始化各个 reporter
    if (this.formats.includes('csv')) {
      this.reporters.set('csv', new CsvReporterWrapper(options.csvOptions));
    }
    if (this.formats.includes('json')) {
      this.reporters.set('json', new JsonReporterWrapper(options.jsonOptions));
    }
    if (this.formats.includes('cli')) {
      this.reporters.set('cli', new CliReporterWrapper(options.cliOptions));
    }
    if (this.formats.includes('ticket')) {
      this.reporters.set('ticket', new TicketReporterWrapper(options.ticketOptions));
    }
  }

  /**
   * 生成所有已配置格式的报告
   */
  async generateAllReports(diffResult: DiffResult): Promise<Map<ReportFormat, string>> {
    const results = new Map<ReportFormat, string>();

    for (const format of this.formats) {
      const reporter = this.reporters.get(format);
      if (reporter) {
        try {
          const result = await reporter.generateReport(diffResult);
          results.set(format, result);
        } catch (error) {
          results.set(format, `[Error: ${error}]`);
        }
      }
    }

    return results;
  }

  /**
   * 生成所有已配置格式的报告字符串
   */
  generateAllStrings(diffResult: DiffResult): Map<ReportFormat, string> {
    const results = new Map<ReportFormat, string>();

    for (const format of this.formats) {
      const reporter = this.reporters.get(format);
      if (reporter) {
        results.set(format, reporter.generateReportString(diffResult));
      }
    }

    return results;
  }

  /**
   * 获取指定格式的报告生成器
   */
  getReporter(format: ReportFormat): IReporter | undefined {
    return this.reporters.get(format);
  }

  /**
   * 检查是否支持指定格式
   */
  supportsFormat(format: ReportFormat): boolean {
    return this.reporters.has(format);
  }

  /**
   * 获取已配置的格式列表
   */
  getFormats(): ReportFormat[] {
    return [...this.formats];
  }

  /**
   * 从逗号分隔的字符串解析格式列表
   * 例如: "csv,json,cli" -> ['csv', 'json', 'cli']
   */
  static parseFormats(formatsStr: string): ReportFormat[] {
    const validFormats: ReportFormat[] = ['csv', 'json', 'cli', 'ticket'];
    const formats = formatsStr.split(',').map(s => s.trim().toLowerCase());

    // 去重：保留首次出现的格式顺序
    const seen = new Set<ReportFormat>();
    return formats
      .filter(f => validFormats.includes(f as ReportFormat))
      .filter(f => {
        if (seen.has(f as ReportFormat)) {
          return false;
        }
        seen.add(f as ReportFormat);
        return true;
      }) as ReportFormat[];
  }
}

/**
 * 创建报告生成器工厂（快捷函数）
 */
export function createReporterFactory(options?: ReporterFactoryOptions): ReporterFactory {
  return new ReporterFactory(options);
}
