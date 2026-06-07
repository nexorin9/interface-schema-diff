/**
 * config-check 子命令
 * 加载并验证字段口径配置文件和别名映射配置
 */

import { Command } from 'commander';
import * as fs from 'fs';
import { SchemaConfigLoader } from '../../config/SchemaConfigLoader';
import { SchemaConfigValidator } from '../../config/SchemaConfigValidator';
import { FieldAliasMapLoader } from '../../config/FieldAliasMapLoader';
import { FieldSchemaConfig } from '../../config/FieldSchemaConfig';
import { FieldAliasMapConfig } from '../../config/FieldAliasMap';

export interface ConfigSummary {
  fieldCount: number;
  systemCount: number;
  fieldMappingCount: number;
}

export interface AliasSummary {
  mappingCount: number;
  enabledMappingCount: number;
  systemGroupCount: number;
}

export function createConfigCheckCommand(): Command {
  const command = new Command('config-check');
  command
    .description('加载并验证字段口径配置文件和别名映射配置')
    .option('--config <path>', '字段口径配置文件路径')
    .option('--alias <path>', '别名映射配置文件路径');

  return command;
}

/**
 * 获取字段口径配置摘要
 */
function getFieldSchemaSummary(config: FieldSchemaConfig): ConfigSummary {
  let fieldMappingCount = 0;
  for (const system of config.systems) {
    fieldMappingCount += system.fields.length;
  }
  return {
    fieldCount: config.standardFields.length,
    systemCount: config.systems.length,
    fieldMappingCount,
  };
}

/**
 * 获取别名映射配置摘要
 */
function getAliasSummary(config: FieldAliasMapConfig): AliasSummary {
  const enabledMappingCount = config.mappings.filter(m => m.enabled !== false).length;
  return {
    mappingCount: config.mappings.length,
    enabledMappingCount,
    systemGroupCount: config.systemGroups ? config.systemGroups.length : 0,
  };
}

/**
 * 验证字段口径配置
 */
async function validateFieldSchemaConfig(configPath: string): Promise<{
  valid: boolean;
  errors: string[];
  warnings: string[];
  summary?: ConfigSummary;
}> {
  const errors: string[] = [];
  const warnings: string[] = [];

  try {
    const loader = new SchemaConfigLoader();
    const config = await loader.loadFromFile(configPath);

    const validator = new SchemaConfigValidator(config);
    const validationResult = validator.validate();

    if (!validationResult.valid) {
      errors.push(...validationResult.errors.map(e => e.message));
    }
    warnings.push(...validationResult.warnings.map(e => e.message));

    const summary = getFieldSchemaSummary(config);

    return { valid: validationResult.valid, errors, warnings, summary };
  } catch (error) {
    errors.push(`配置加载失败: ${error instanceof Error ? error.message : String(error)}`);
    return { valid: false, errors, warnings };
  }
}

/**
 * 验证别名映射配置
 */
async function validateAliasMapConfig(aliasPath: string): Promise<{
  valid: boolean;
  errors: string[];
  warnings: string[];
  summary?: AliasSummary;
}> {
  const errors: string[] = [];
  const warnings: string[] = [];

  try {
    const loader = new FieldAliasMapLoader();
    const result = await loader.loadFromFile(aliasPath);

    if (!result.success) {
      errors.push(...result.errors);
      return { valid: false, errors, warnings };
    }

    warnings.push(...result.warnings);

    if (result.circularRefs && result.circularRefs.length > 0) {
      for (const ref of result.circularRefs) {
        warnings.push(`循环引用: ${ref.description}`);
      }
    }

    const summary = result.config ? getAliasSummary(result.config) : undefined;

    return { valid: errors.length === 0, errors, warnings, summary };
  } catch (error) {
    errors.push(`别名映射加载失败: ${error instanceof Error ? error.message : String(error)}`);
    return { valid: false, errors, warnings };
  }
}

/**
 * 执行配置检查
 */
export async function runConfigCheck(options: { config?: string; alias?: string }): Promise<void> {
  console.log('========== 配置检查 ==========\n');

  let hasErrors = false;

  // 检查字段口径配置
  if (options.config) {
    if (!fs.existsSync(options.config)) {
      console.error(`字段口径配置文件不存在: ${options.config}`);
      hasErrors = true;
    } else {
      console.log(`检查字段口径配置: ${options.config}`);
      const result = await validateFieldSchemaConfig(options.config);

      // 输出配置摘要
      if (result.summary) {
        console.log('  配置摘要:');
        console.log(`    - 标准字段数: ${result.summary.fieldCount}`);
        console.log(`    - 系统数: ${result.summary.systemCount}`);
        console.log(`    - 字段映射数: ${result.summary.fieldMappingCount}`);
      }

      if (result.valid) {
        console.log('  ✓ 配置有效');
      } else {
        console.log('  ✗ 配置无效');
        result.errors.forEach(e => console.log(`    错误: ${e}`));
        hasErrors = true;
      }

      result.warnings.forEach(w => console.log(`    警告: ${w}`));
      console.log();
    }
  } else {
    console.log('未指定字段口径配置文件');
  }

  // 检查别名映射配置
  if (options.alias) {
    if (!fs.existsSync(options.alias)) {
      console.error(`别名映射配置文件不存在: ${options.alias}`);
      hasErrors = true;
    } else {
      console.log(`检查别名映射配置: ${options.alias}`);
      const result = await validateAliasMapConfig(options.alias);

      // 输出配置摘要
      if (result.summary) {
        console.log('  配置摘要:');
        console.log(`    - 别名映射数: ${result.summary.mappingCount}`);
        console.log(`    -启用映射数: ${result.summary.enabledMappingCount}`);
        console.log(`    - 系统分组数: ${result.summary.systemGroupCount}`);
      }

      if (result.valid) {
        console.log('  ✓ 配置有效');
      } else {
        console.log('  ✗ 配置无效');
        result.errors.forEach(e => console.log(`    错误: ${e}`));
        hasErrors = true;
      }

      result.warnings.forEach(w => console.log(`    警告: ${w}`));
      console.log();
    }
  } else {
    console.log('未指定别名映射配置文件');
  }

  if (hasErrors) {
    console.log('配置检查失败，存在错误');
    process.exit(1);
  } else {
    console.log('配置检查完成，未发现错误');
  }
}

/**
 * 注册 config-check 子命令到主程序
 */
export function registerConfigCheckCommand(program: Command): void {
  const configCheckCommand = createConfigCheckCommand();
  configCheckCommand.action(async opts => {
    try {
      await runConfigCheck({
        config: opts.config,
        alias: opts.alias,
      });
    } catch (error) {
      console.error('配置检查失败:', error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });
  program.addCommand(configCheckCommand);
}
