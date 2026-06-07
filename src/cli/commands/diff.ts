/**
 * diff 子命令
 * 比对两个接口报文的字段口径差异
 */

import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import { parseSync } from '../../parsers/ParserFactory';
import { FieldNormalizer } from '../../engine/FieldNormalizer';
import { SchemaDiffEngine } from '../../engine/SchemaDiffEngine';
import { ReporterFactory } from '../../reporters/ReporterFactory';
import { FieldAliasMapLoader } from '../../config/FieldAliasMapLoader';
import { DiffType, DiffConfidence } from '../../engine/IDiffResult';
import { recordHistory } from '../../engine/HistoryRecorder';

export function createDiffCommand(): Command {
  const command = new Command('diff');
  command
    .description('比对两个接口报文的字段口径差异')
    .option('--input-a <path>', '系统A报文文件路径（批量模式下忽略）')
    .option('--input-b <path>', '系统B报文文件路径（批量模式下忽略）')
    .requiredOption('--system-a <name>', '系统A名称（如 HIS）')
    .requiredOption('--system-b <name>', '系统B名称（如 LIS）')
    .option('--output <formats>', '输出格式，逗号分隔（csv,json,cli,ticket）', 'cli')
    .option('--output-dir <path>', '输出目录', 'output')
    .option('--alias <path>', '别名映射配置文件路径')
    .option('--summary', '仅显示统计摘要')
    .option('--verbose', '显示完整差异列表')
    .option('--batch <directory>', '批量比对模式：指定包含报文文件的目录路径')
    .option('--pairing<path>', '批量模式配对配置文件路径（YAML/JSON）')
    .option('--suffix-a <suffix>', '批量模式系统A文件后缀', '-his')
    .option('--suffix-b <suffix>', '批量模式系统B文件后缀', '-lis')
    .option('--watch', '监测配置文件变化，自动重新加载并重新比对')
    .option('--config-dir <path>', '配置文件目录（配合 --watch 使用）', 'config');

  return command;
}

/**
 * 读取报文文件
 */
function readMessageFile(filePath: string): string {
  if (!fs.existsSync(filePath)) {
    throw new Error(`报文文件不存在: ${filePath}`);
  }
  return fs.readFileSync(filePath, 'utf-8');
}

/** 批量比对配对结果 */
export interface FilePair {
  /** 系统A文件路径 */
  fileA: string;
  /** 系统B文件路径 */
  fileB: string;
  /** 配对名称（文件名去后缀） */
  pairName: string;
}

/** 批量比对结果 */
export interface BatchDiffResult {
  /** 配对名称 */
  pairName: string;
  /** 差异结果 */
  diffResult: import('../../engine/IDiffResult').DiffResult;
  /** 是否成功 */
  success: boolean;
  /** 错误信息 */
  error?: string;
}

/**
 * 从配对配置文件加载文件配对列表
 */
async function loadPairingFromConfig(configPath: string): Promise<FilePair[]> {
  const content = fs.readFileSync(configPath, 'utf-8');
  const isYaml = configPath.endsWith('.yaml') || configPath.endsWith('.yml');

  interface PairingConfig {
    pairs: Array<{
      name: string;
      fileA: string;
      fileB: string;
    }>;
  }

  const config: PairingConfig = isYaml
    ? JSON.parse(content) // 简化：实际项目可用 yaml解析库
    : JSON.parse(content);

  return config.pairs.map(p => ({
    fileA: p.fileA,
    fileB: p.fileB,
    pairName: p.name,
  }));
}

/**
 * 自动配对目录中的文件
 * 规则：相同前缀 + 不同后缀（如 order-his.hl7 vs order-lis.hl7）
 */
export function autoPairFiles(directory: string, suffixA: string, suffixB: string): FilePair[] {
  if (!fs.existsSync(directory)) {
    throw new Error(`目录不存在: ${directory}`);
  }

  const files = fs.readdirSync(directory);
  const pairs: FilePair[] = [];
  const processed = new Set<string>();

  for (const file of files) {
    if (processed.has(file)) {
      continue;
    }

    // 检查是否是系统A文件
    if (file.endsWith(suffixA + path.extname(file))) {
      const baseName = file.slice(0, -(suffixA.length + path.extname(file).length));
      const ext = path.extname(file);
      const fileB = `${baseName}${suffixB}${ext}`;
      const fileAPath = path.join(directory, file);
      const fileBPath = path.join(directory, fileB);

      if (fs.existsSync(fileBPath)) {
        pairs.push({
          fileA: fileAPath,
          fileB: fileBPath,
          pairName: baseName,
        });
        processed.add(file);
        processed.add(fileB);
      }
    }
    // 检查是否是系统B文件（如果没有找到对应的A文件）
    else if (file.endsWith(suffixB + path.extname(file))) {
      if (processed.has(file)) {
        continue;
      }
      const baseName = file.slice(0, -(suffixB.length + path.extname(file).length));
      const ext = path.extname(file);
      const fileA = `${baseName}${suffixA}${ext}`;
      const fileAPath = path.join(directory, fileA);
      const fileBPath = path.join(directory, file);

      if (fs.existsSync(fileAPath)) {
        pairs.push({
          fileA: fileAPath,
          fileB: fileBPath,
          pairName: baseName,
        });
        processed.add(fileA);
        processed.add(file);
      }
    }
  }

  return pairs;
}

/**
 * 执行单次差异比对
 */
async function runSingleDiff(options: {
  inputA: string;
  inputB: string;
  systemA: string;
  systemB: string;
  output: string;
  outputDir: string;
  alias?: string;
  summary?: boolean;
  verbose?: boolean;
  pairName?: string;
}): Promise<import('../../engine/IDiffResult').DiffResult> {
  // 读取报文文件
  const messageA = readMessageFile(options.inputA);
  const messageB = readMessageFile(options.inputB);

  // 解析报文
  const parsedA = parseSync(messageA);
  const parsedB = parseSync(messageB);

  if (!parsedA.isValid) {
    console.error(`系统A报文解析失败: ${parsedA.errors.join(', ')}`);
  }
  if (!parsedB.isValid) {
    console.error(`系统B报文解析失败: ${parsedB.errors.join(', ')}`);
  }

  // 加载别名映射配置
  let aliasMap: Record<string, string> = {};
  if (options.alias && fs.existsSync(options.alias)) {
    const aliasLoader = new FieldAliasMapLoader();
    const aliasResult = await aliasLoader.loadFromFile(options.alias);
    if (aliasResult.success && aliasResult.config) {
      aliasMap = aliasLoader.toAliasMap(aliasResult.config);
    }
  }

  // 标准化字段
  const normalizerA = new FieldNormalizer({ systemId: options.systemA });
  const normalizerB = new FieldNormalizer({ systemId: options.systemB });
  const resultA = normalizerA.normalize(parsedA);
  const resultB = normalizerB.normalize(parsedB);
  const fieldsA = resultA.fields;
  const fieldsB = resultB.fields;

  // 执行比对
  const engine = new SchemaDiffEngine({
    systemAId: options.systemA,
    systemBId: options.systemB,
    aliasMap,
    enableFuzzyMatching: true,
    fuzzyThreshold: 0.7,
    detectExtraFields: true,
    detectMissingFields: true,
  });

  return engine.detectDiff(fieldsA, fieldsB);
}

/**
 * 执行批量差异比对
 */
async function runBatchDiff(options: {
  batchDir: string;
  systemA: string;
  systemB: string;
  output: string;
  outputDir: string;
  alias?: string;
  pairingConfig?: string;
  suffixA: string;
  suffixB: string;
}): Promise<BatchDiffResult[]> {
  // 获取配对列表
  let pairs: FilePair[];
  if (options.pairingConfig) {
    pairs = await loadPairingFromConfig(options.pairingConfig);
  } else {
    pairs = autoPairFiles(options.batchDir, options.suffixA, options.suffixB);
  }

  if (pairs.length === 0) {
    console.warn('未找到任何配对文件');
    return [];
  }

  console.log(`\n========== 批量比对模式 ==========`);
  console.log(`找到 ${pairs.length} 个文件配对\n`);

  const results: BatchDiffResult[] = [];
  let totalDiffs = 0;

  // 逐个执行比对，显示进度
  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i];
    process.stdout.write(`[${i + 1}/${pairs.length}] 比对中: ${pair.pairName}... `);

    try {
      const diffResult = await runSingleDiff({
        inputA: pair.fileA,
        inputB: pair.fileB,
        systemA: options.systemA,
        systemB: options.systemB,
        output: options.output,
        outputDir: options.outputDir,
        alias: options.alias,
        summary: false,
        verbose: false,
        pairName: pair.pairName,
      });

      results.push({
        pairName: pair.pairName,
        diffResult,
        success: true,
      });

      totalDiffs += diffResult.summary.totalDiffs;
      // 记录历史
      recordHistory(diffResult, {
        inputFileA: pair.fileA,
        inputFileB: pair.fileB,
        pairName: pair.pairName,
      });
      process.stdout.write(`完成 (${diffResult.summary.totalDiffs} 差异)\n`);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      process.stdout.write(`失败: ${errorMsg}\n`);
      results.push({
        pairName: pair.pairName,
        diffResult: {
          success: false,
          systemAId: options.systemA,
          systemBId: options.systemB,
          timestamp: new Date().toISOString(),
          diffs: [],
          summary: {
            totalDiffs: 0,
            byType: {
              [DiffType.CODE_MISMATCH]: 0,
              [DiffType.MISSING_IN_SYSTEM]: 0,
              [DiffType.EXTRA_IN_SYSTEM]: 0,
              [DiffType.AMBIGUOUS_MAPPING]: 0,
              [DiffType.VALUE_DOMAIN_MISMATCH]: 0,
              [DiffType.TYPE_MISMATCH]: 0,
            },
            byConfidence: {
              [DiffConfidence.HIGH]: 0,
              [DiffConfidence.MEDIUM]: 0,
              [DiffConfidence.LOW]: 0,
            },
            highConfidenceCount: 0,
            mediumConfidenceCount: 0,
            lowConfidenceCount: 0,
          },
          systemAFieldCount: 0,
          systemBFieldCount: 0,
          errors: [errorMsg],
          warnings: [],
        },
        success: false,
        error: errorMsg,
      });
    }
  }

  // 输出汇总报告
  console.log(`\n========== 批量比对汇总 ==========`);
  console.log(`总计: ${pairs.length} 个配对`);
  console.log(`成功: ${results.filter(r => r.success).length} 个`);
  console.log(`失败: ${results.filter(r => !r.success).length} 个`);
  console.log(`发现差异总数: ${totalDiffs} 个`);

  return results;
}

/**
 * 执行差异比对
 */
export async function runDiff(options: {
  inputA: string;
  inputB: string;
  systemA: string;
  systemB: string;
  output: string;
  outputDir: string;
  alias?: string;
  summary?: boolean;
  verbose?: boolean;
}): Promise<void> {
  // 读取报文文件
  const messageA = readMessageFile(options.inputA);
  const messageB = readMessageFile(options.inputB);

  // 解析报文
  const parsedA = parseSync(messageA);
  const parsedB = parseSync(messageB);

  if (!parsedA.isValid) {
    console.error(`系统A报文解析失败: ${parsedA.errors.join(', ')}`);
  }
  if (!parsedB.isValid) {
    console.error(`系统B报文解析失败: ${parsedB.errors.join(', ')}`);
  }

  // 加载别名映射配置
  let aliasMap: Record<string, string> = {};
  if (options.alias && fs.existsSync(options.alias)) {
    const aliasLoader = new FieldAliasMapLoader();
    const aliasResult = await aliasLoader.loadFromFile(options.alias);
    if (aliasResult.success && aliasResult.config) {
      aliasMap = aliasLoader.toAliasMap(aliasResult.config);
    }
  }

  // 标准化字段
  const normalizerA = new FieldNormalizer({ systemId: options.systemA });
  const normalizerB = new FieldNormalizer({ systemId: options.systemB });
  const resultA = normalizerA.normalize(parsedA);
  const resultB = normalizerB.normalize(parsedB);
  const fieldsA = resultA.fields;
  const fieldsB = resultB.fields;

  // 执行比对
  const engine = new SchemaDiffEngine({
    systemAId: options.systemA,
    systemBId: options.systemB,
    aliasMap,
    enableFuzzyMatching: true,
    fuzzyThreshold: 0.7,
    detectExtraFields: true,
    detectMissingFields: true,
  });

  const diffResult = engine.detectDiff(fieldsA, fieldsB);

  // 解析输出格式
  const formats = ReporterFactory.parseFormats(options.output);

  // 确保输出目录存在
  if (!fs.existsSync(options.outputDir)) {
    fs.mkdirSync(options.outputDir, { recursive: true });
  }

  // 确定 CLI 模式
  const cliMode = options.summary ? 'summary' : 'verbose';

  // 创建报告生成器工厂
  const factory = new ReporterFactory({
    formats,
    csvOptions: { outputDir: options.outputDir },
    jsonOptions: { outputDir: options.outputDir },
    cliOptions: { mode: cliMode },
  });

  // 生成报告
  await factory.generateAllReports(diffResult);

  // 记录历史
  recordHistory(diffResult, {
    inputFileA: options.inputA,
    inputFileB: options.inputB,
  });

  // 输出统计摘要
  console.log('\n========== 比对完成 ==========');
  console.log(`系统A: ${options.systemA} (${diffResult.systemAFieldCount} 个字段)`);
  console.log(`系统B: ${options.systemB} (${diffResult.systemBFieldCount} 个字段)`);
  console.log(`发现差异: ${diffResult.summary.totalDiffs} 个`);
  console.log(`  - 高置信度: ${diffResult.summary.highConfidenceCount} 个`);
  console.log(`  - 中置信度: ${diffResult.summary.mediumConfidenceCount} 个`);
  console.log(`  - 低置信度: ${diffResult.summary.lowConfidenceCount} 个`);

  if (diffResult.errors.length > 0) {
    console.log(`\n错误: ${diffResult.errors.join(', ')}`);
  }
}

/**
 * 执行监控模式下的比对
 */
async function runWatchDiff(options: {
  inputA: string;
  inputB: string;
  systemA: string;
  systemB: string;
  output: string;
  outputDir: string;
  alias?: string;
  summary?: boolean;
  verbose?: boolean;
  configDir: string;
}): Promise<void> {
  // 动态导入以避免循环依赖
  const { ConfigWatcher } = await import('../../config/ConfigWatcher');

  console.log(`\n========== 监控模式 ==========`);
  console.log(`监测配置文件目录: ${options.configDir}`);
  console.log(`报文文件: ${options.inputA} vs ${options.inputB}`);
  console.log(`按 Ctrl+C 停止监控\n`);

  // 先执行一次初始比对
  console.log('[监控] 执行初始比对...');
  await runDiff({
    inputA: options.inputA,
    inputB: options.inputB,
    systemA: options.systemA,
    systemB: options.systemB,
    output: options.output,
    outputDir: options.outputDir,
    alias: options.alias,
    summary: options.summary,
    verbose: options.verbose,
  });

  // 创建配置监测器
  const watcher = new ConfigWatcher({
    configDir: options.configDir,
    onChange: async event => {
      console.log(`\n[监控] 检测到配置变更 (${event.type}): ${event.fileName}`);

      // 重新加载配置并执行比对
      try {
        // 重新加载别名映射（如果配置了）
        if (options.alias && event.fileName.includes('alias')) {
          console.log('[监控] 重新加载别名映射配置...');
          await watcher.reloadAliasConfig(options.alias);
        }

        // 重新执行比对
        console.log('[监控] 重新执行比对...');
        await runDiff({
          inputA: options.inputA,
          inputB: options.inputB,
          systemA: options.systemA,
          systemB: options.systemB,
          output: options.output,
          outputDir: options.outputDir,
          alias: options.alias,
          summary: options.summary,
          verbose: options.verbose,
        });
        console.log('[监控] 比对完成，继续监控...\n');
      } catch (error) {
        console.error(`[监控] 比对失败:`, error instanceof Error ? error.message : String(error));
      }
    },
  });

  // 启动监测
  watcher.start();

  // 保持进程运行
  return new Promise(() => {});
}

/**
 * 注册 diff 子命令到主程序
 */
export function registerDiffCommand(program: Command): void {
  const diffCommand = createDiffCommand();
  diffCommand.action(async opts => {
    try {
      // 检查是否是批量模式
      if (opts.batch) {
        // 批量模式不需要 input-a 和 input-b
        const results = await runBatchDiff({
          batchDir: opts.batch,
          systemA: opts.systemA,
          systemB: opts.systemB,
          output: opts.output,
          outputDir: opts.outputDir,
          alias: opts.alias,
          pairingConfig: opts.pairing,
          suffixA: opts.suffixA,
          suffixB: opts.suffixB,
        });

        // 生成批量汇总报告
        if (results.length > 0) {
          const successResults = results.filter(r => r.success);
          const diffResults = successResults.map(r => r.diffResult);

          // 确保输出目录存在
          if (!fs.existsSync(opts.outputDir)) {
            fs.mkdirSync(opts.outputDir, { recursive: true });
          }

          // 生成汇总 CSV
          const formats = ReporterFactory.parseFormats(opts.output);
          if (formats.includes('csv') || formats.includes('json')) {
            const batchOutputDir = path.join(opts.outputDir, 'batch');
            if (!fs.existsSync(batchOutputDir)) {
              fs.mkdirSync(batchOutputDir, { recursive: true });
            }

            // 汇总 JSON报告
            if (formats.includes('json')) {
              const { JsonReporter } = await import('../../reporters/JsonReporter');
              const jsonReporter = new JsonReporter({ outputDir: batchOutputDir });
              const summaryFile = await jsonReporter.generateSummaryReport(diffResults);
              console.log(`\n汇总 JSON报告已保存: ${summaryFile}`);
            }
          }
        }
      } else if (opts.watch) {
        // 监控模式
        if (!opts.inputA || !opts.inputB) {
          console.error('错误: 监控模式需要 --input-a 和 --input-b 参数');
          process.exit(1);
        }
        await runWatchDiff({
          inputA: opts.inputA,
          inputB: opts.inputB,
          systemA: opts.systemA,
          systemB: opts.systemB,
          output: opts.output,
          outputDir: opts.outputDir,
          alias: opts.alias,
          summary: opts.summary,
          verbose: opts.verbose,
          configDir: opts.configDir,
        });
      } else {
        // 单次比对模式 -验证必需参数
        if (!opts.inputA || !opts.inputB) {
          console.error(
            '错误: 单次比对模式需要 --input-a 和 --input-b 参数，或使用 --batch 批量模式'
          );
          process.exit(1);
        }
        await runDiff({
          inputA: opts.inputA,
          inputB: opts.inputB,
          systemA: opts.systemA,
          systemB: opts.systemB,
          output: opts.output,
          outputDir: opts.outputDir,
          alias: opts.alias,
          summary: opts.summary,
          verbose: opts.verbose,
        });
      }
    } catch (error) {
      console.error('差异比对失败:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });
  program.addCommand(diffCommand);
}
