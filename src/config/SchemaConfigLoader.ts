/**
 * 字段口径配置加载器
 * 支持从 YAML/JSON 文件加载口径配置
 */

import * as fs from 'fs';
import * as path from 'path';
import { FieldSchemaConfig, createEmptyConfig } from './FieldSchemaConfig';

// 动态导入 js-yaml（运行时加载）
let yaml: any = null;

async function loadYamlModule(): Promise<any> {
  if (!yaml) {
    try {
      yaml = require('js-yaml');
    } catch (e) {
      // 如果 js-yaml 不存在，返回 null
      return null;
    }
  }
  return yaml;
}

export class SchemaConfigLoader {
  private config: FieldSchemaConfig | null = null;
  private configPath: string | null = null;

  /**
   * 从文件加载配置
   * @param filePath 配置文件路径（支持 .yaml, .yml, .json）
   */
  async loadFromFile(filePath: string): Promise<FieldSchemaConfig> {
    if (!fs.existsSync(filePath)) {
      throw new Error(`配置文件不存在: ${filePath}`);
    }

    const ext = path.extname(filePath).toLowerCase();
    const content = fs.readFileSync(filePath, 'utf-8');

    let config: FieldSchemaConfig;

    if (ext === '.json') {
      config = JSON.parse(content);
    } else if (ext === '.yaml' || ext === '.yml') {
      const yamlModule = await loadYamlModule();
      if (!yamlModule) {
        throw new Error('需要安装 js-yaml 包来解析 YAML 文件: npm install js-yaml');
      }
      config = yamlModule.load(content) as FieldSchemaConfig;
    } else {
      throw new Error(`不支持的配置文件格式: ${ext}，仅支持 .yaml, .yml, .json`);
    }

    this.config = config;
    this.configPath = filePath;
    return config;
  }

  /**
   * 从字符串加载配置
   * @param content 配置内容字符串
   * @param format格式：'yaml' | 'json'
   */
  async loadFromString(
    content: string,
    format: 'yaml' | 'json' = 'json'
  ): Promise<FieldSchemaConfig> {
    let config: FieldSchemaConfig;

    if (format === 'json') {
      config = JSON.parse(content);
    } else {
      const yamlModule = await loadYamlModule();
      if (!yamlModule) {
        throw new Error('需要安装 js-yaml 包来解析 YAML 文件: npm install js-yaml');
      }
      config = yamlModule.load(content) as FieldSchemaConfig;
    }

    this.config = config;
    return config;
  }

  /**
   * 获取当前加载的配置
   */
  getConfig(): FieldSchemaConfig | null {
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
  createDefaultConfig(): FieldSchemaConfig {
    const config = createEmptyConfig();
    this.config = config;
    return config;
  }

  /**
   * 保存配置到文件
   * @param filePath 输出文件路径
   * @param config 要保存的配置
   */
  async saveToFile(filePath: string, config?: FieldSchemaConfig): Promise<void> {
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
 * 便捷函数：从文件加载配置
 */
export async function loadSchemaConfig(filePath: string): Promise<FieldSchemaConfig> {
  const loader = new SchemaConfigLoader();
  return loader.loadFromFile(filePath);
}
