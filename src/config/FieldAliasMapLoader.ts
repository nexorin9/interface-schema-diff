/**
 * 字段别名映射配置加载器
 * 支持从 YAML/JSON 文件加载别名映射配置，并检测循环引用
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  FieldAliasMapConfig,
  AliasMapLoadResult,
  CircularRefInfo,
  AliasValidationResult,
  FieldAliasMapping,
  createEmptyAliasMapConfig,
} from './FieldAliasMap';

// 动态导入 js-yaml（运行时加载）
let yaml: any = null;

async function loadYamlModule(): Promise<any> {
  if (!yaml) {
    try {
      yaml = require('js-yaml');
    } catch (e) {
      return null;
    }
  }
  return yaml;
}

export class FieldAliasMapLoader {
  private config: FieldAliasMapConfig | null = null;
  private configPath: string | null = null;

  /**
   * 从文件加载别名映射配置
   * @param filePath 配置文件路径（支持 .yaml, .yml, .json）
   */
  async loadFromFile(filePath: string): Promise<AliasMapLoadResult> {
    const result: AliasMapLoadResult = {
      success: false,
      config: null,
      errors: [],
      warnings: [],
      circularRefs: [],
    };

    if (!fs.existsSync(filePath)) {
      result.errors.push(`配置文件不存在: ${filePath}`);
      return result;
    }

    const ext = path.extname(filePath).toLowerCase();
    let content: string;

    try {
      content = fs.readFileSync(filePath, 'utf-8');
    } catch (e) {
      result.errors.push(`读取配置文件失败: ${e instanceof Error ? e.message : String(e)}`);
      return result;
    }

    let config: FieldAliasMapConfig;

    if (ext === '.json') {
      try {
        config = JSON.parse(content);
      } catch (e) {
        result.errors.push(`JSON 解析失败: ${e instanceof Error ? e.message : String(e)}`);
        return result;
      }
    } else if (ext === '.yaml' || ext === '.yml') {
      const yamlModule = await loadYamlModule();
      if (!yamlModule) {
        result.errors.push('需要安装 js-yaml 包来解析 YAML 文件: npm install js-yaml');
        return result;
      }
      try {
        config = yamlModule.load(content) as FieldAliasMapConfig;
      } catch (e) {
        result.errors.push(`YAML 解析失败: ${e instanceof Error ? e.message : String(e)}`);
        return result;
      }
    } else {
      result.errors.push(`不支持的配置文件格式: ${ext}，仅支持 .yaml, .yml, .json`);
      return result;
    }

    // 验证配置
    const validation = this.validateConfig(config);
    if (!validation.valid) {
      result.errors.push(...validation.errors);
      result.warnings.push(...validation.warnings);
    }

    // 检测循环引用
    result.circularRefs = this.detectCircularReferences(config);

    if (result.circularRefs.length > 0) {
      result.warnings.push(`检测到 ${result.circularRefs.length} 个循环引用`);
    }

    if (result.errors.length === 0) {
      result.success = true;
      result.config = config;
      this.config = config;
      this.configPath = filePath;
    }

    return result;
  }

  /**
   * 从字符串加载配置
   * @param content 配置内容字符串
   * @param format 格式：'yaml' | 'json'
   */
  async loadFromString(
    content: string,
    format: 'yaml' | 'json' = 'json'
  ): Promise<AliasMapLoadResult> {
    const result: AliasMapLoadResult = {
      success: false,
      config: null,
      errors: [],
      warnings: [],
      circularRefs: [],
    };

    let config: FieldAliasMapConfig;

    if (format === 'json') {
      try {
        config = JSON.parse(content);
      } catch (e) {
        result.errors.push(`JSON 解析失败: ${e instanceof Error ? e.message : String(e)}`);
        return result;
      }
    } else {
      const yamlModule = await loadYamlModule();
      if (!yamlModule) {
        result.errors.push('需要安装 js-yaml 包来解析 YAML 文件: npm install js-yaml');
        return result;
      }
      try {
        config = yamlModule.load(content) as FieldAliasMapConfig;
      } catch (e) {
        result.errors.push(`YAML 解析失败: ${e instanceof Error ? e.message : String(e)}`);
        return result;
      }
    }

    // 验证配置
    const validation = this.validateConfig(config);
    if (!validation.valid) {
      result.errors.push(...validation.errors);
      result.warnings.push(...validation.warnings);
    }

    // 检测循环引用
    result.circularRefs = this.detectCircularReferences(config);

    if (result.circularRefs.length > 0) {
      result.warnings.push(`检测到 ${result.circularRefs.length} 个循环引用`);
    }

    if (result.errors.length === 0) {
      result.success = true;
      result.config = config;
      this.config = config;
    }

    return result;
  }

  /**
   * 验证配置完整性
   */
  validateConfig(config: FieldAliasMapConfig): AliasValidationResult {
    const result: AliasValidationResult = {
      valid: true,
      errors: [],
      warnings: [],
    };

    if (!config) {
      result.valid = false;
      result.errors.push('配置为空');
      return result;
    }

    if (!config.version) {
      result.warnings.push('配置缺少 version 字段');
    }

    if (!config.mappings || !Array.isArray(config.mappings)) {
      result.valid = false;
      result.errors.push('配置缺少 mappings 数组或 mappings 不是数组');
      return result;
    }

    if (config.mappings.length === 0) {
      result.warnings.push('mappings 数组为空');
    }

    // 检查重复映射
    const seenPairs = new Set<string>();
    for (const mapping of config.mappings) {
      if (!mapping.sourceFieldCode || !mapping.targetFieldCode) {
        result.errors.push(
          `映射缺少 sourceFieldCode 或 targetFieldCode: ${JSON.stringify(mapping)}`
        );
        continue;
      }

      const pairKey = `${mapping.sourceFieldCode}->${mapping.targetFieldCode}`;
      if (seenPairs.has(pairKey)) {
        result.warnings.push(`发现重复映射: ${pairKey}`);
      }
      seenPairs.add(pairKey);
    }

    // 检查 systemGroups
    if (config.systemGroups) {
      for (const group of config.systemGroups) {
        if (!group.systemId || !Array.isArray(group.aliases)) {
          result.errors.push(`系统分组缺少 systemId 或 aliases: ${JSON.stringify(group)}`);
        }
      }
    }

    result.valid = result.errors.length === 0;
    return result;
  }

  /**
   * 检测循环引用
   * 如果存在 A->B, B->A 这样的循环映射，返回循环引用信息
   */
  detectCircularReferences(config: FieldAliasMapConfig): CircularRefInfo[] {
    const circularRefs: CircularRefInfo[] = [];

    if (!config.mappings || config.mappings.length === 0) {
      return circularRefs;
    }

    // 构建有向图
    const graph = new Map<string, Set<string>>();
    const reverseGraph = new Map<string, Set<string>>();

    for (const mapping of config.mappings) {
      if (!mapping.enabled) {
        continue;
      }

      const source = mapping.sourceFieldCode;
      const target = mapping.targetFieldCode;

      if (!graph.has(source)) {
        graph.set(source, new Set());
      }
      graph.get(source)!.add(target);

      if (!reverseGraph.has(target)) {
        reverseGraph.set(target, new Set());
      }
      reverseGraph.get(target)!.add(source);
    }

    // DFS 检测从每个节点出发的环
    const visited = new Set<string>();
    const recursionStack = new Set<string>();
    const path: string[] = [];

    function dfs(node: string): CircularRefInfo | null {
      visited.add(node);
      recursionStack.add(node);
      path.push(node);

      const neighbors = graph.get(node);
      if (neighbors) {
        for (const neighbor of neighbors) {
          if (!visited.has(neighbor)) {
            const result = dfs(neighbor);
            if (result) {
              return result;
            }
          } else if (recursionStack.has(neighbor)) {
            // 发现环
            const cycleStart = path.indexOf(neighbor);
            const cyclePath = path.slice(cycleStart);
            cyclePath.push(neighbor); // 完成环

            return {
              path: cyclePath,
              fieldCodes: [...new Set(cyclePath)],
              description: `循环引用: ${cyclePath.join(' -> ')}`,
            };
          }
        }
      }

      path.pop();
      recursionStack.delete(node);
      return null;
    }

    for (const node of graph.keys()) {
      if (!visited.has(node)) {
        const result = dfs(node);
        if (result) {
          circularRefs.push(result);
        }
      }
    }

    return circularRefs;
  }

  /**
   * 将配置转换为简单的别名映射表（供 SchemaDiffEngine 使用）
   * 格式: Record<sourceFieldCode, targetFieldCode>
   */
  toAliasMap(config?: FieldAliasMapConfig): Record<string, string> {
    const targetConfig = config || this.config;
    const aliasMap: Record<string, string> = {};

    if (!targetConfig?.mappings) {
      return aliasMap;
    }

    for (const mapping of targetConfig.mappings) {
      if (!mapping.enabled) {
        continue;
      }

      // 添加正向映射
      aliasMap[mapping.sourceFieldCode] = mapping.targetFieldCode;

      // 如果是双向映射，添加反向映射
      if (mapping.direction === 'bidirectional') {
        aliasMap[mapping.targetFieldCode] = mapping.sourceFieldCode;
      }
    }

    return aliasMap;
  }

  /**
   * 获取当前加载的配置
   */
  getConfig(): FieldAliasMapConfig | null {
    return this.config;
  }

  /**
   * 获取配置来源路径
   */
  getConfigPath(): string | null {
    return this.configPath;
  }

  /**
   * 创建默认配置
   */
  createDefaultConfig(): FieldAliasMapConfig {
    const config = createEmptyAliasMapConfig();
    this.config = config;
    return config;
  }

  /**
   * 保存配置到文件
   * @param filePath 输出文件路径
   * @param config 要保存的配置
   */
  async saveToFile(filePath: string, config?: FieldAliasMapConfig): Promise<void> {
    const configToSave = config || this.config;
    if (!configToSave) {
      throw new Error('没有可保存的配置');
    }

    const ext = path.extname(filePath).toLowerCase();
    let content: string;

    if (ext === '.json') {
      content = JSON.stringify(configToSave, null, 2);
    } else if (ext === '.yaml' || ext === '.yml') {
      const yamlModule = await loadYamlModule();
      if (!yamlModule) {
        throw new Error('需要安装 js-yaml 包来保存 YAML 文件: npm install js-yaml');
      }
      content = yamlModule.dump(configToSave, { indent: 2, lineWidth: 120 });
    } else {
      throw new Error(`不支持的配置文件格式: ${ext}，仅支持 .yaml, .yml, .json`);
    }

    fs.writeFileSync(filePath, content, 'utf-8');
  }
}

/**
 * 便捷函数：从文件加载别名映射配置
 */
export async function loadFieldAliasMap(filePath: string): Promise<AliasMapLoadResult> {
  const loader = new FieldAliasMapLoader();
  return loader.loadFromFile(filePath);
}

/**
 * 便捷函数：检测循环引用
 */
export function checkCircularReferences(mappings: FieldAliasMapping[]): CircularRefInfo[] {
  const config: FieldAliasMapConfig = {
    version: '1.0.0',
    mappings,
    systemGroups: [],
  };
  const loader = new FieldAliasMapLoader();
  return loader.detectCircularReferences(config);
}
