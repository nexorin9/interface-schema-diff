/**
 * 配置文件热加载模块
 * 监测 config/ 目录下配置文件变化，自动重新加载配置
 */

import * as fs from 'fs';
import * as path from 'path';
import { SchemaConfigLoader } from './SchemaConfigLoader';
import { FieldAliasMapLoader } from './FieldAliasMapLoader';
import { SchemaConfigValidator } from './SchemaConfigValidator';
import { FieldAliasMapValidator } from './FieldAliasMap';

export interface WatcherOptions {
  /** 配置文件目录 */
  configDir: string;
  /** 轮询间隔（毫秒），默认 1000 */
  interval?: number;
  /** 配置变更时的回调函数 */
  onChange?: (event: ConfigChangeEvent) => void;
  /** 是否在启动时立即加载一次 */
  loadOnStart?: boolean;
}

export interface ConfigChangeEvent {
  /** 变更类型 */
  type: 'add' | 'change' | 'delete';
  /** 配置文件路径 */
  filePath: string;
  /** 文件名 */
  fileName: string;
  /** 变更时间 */
  timestamp: Date;
}

/**
 * 配置热加载监测器
 */
export class ConfigWatcher {
  private configDir: string;
  private interval: number;
  private onChange?: (event: ConfigChangeEvent) => void;
  private loadOnStart: boolean;
  private watcher: fs.FSWatcher | null = null;
  private configLoader: SchemaConfigLoader;
  private aliasLoader: FieldAliasMapLoader;
  private lastModified: Map<string, number> = new Map();
  private isWatching: boolean = false;

  constructor(options: WatcherOptions) {
    this.configDir = options.configDir;
    this.interval = options.interval ?? 1000;
    this.onChange = options.onChange;
    this.loadOnStart = options.loadOnStart ?? true;
    this.configLoader = new SchemaConfigLoader();
    this.aliasLoader = new FieldAliasMapLoader();
  }

  /**
   * 获取配置目录
   */
  getConfigDir(): string {
    return this.configDir;
  }

  /**
   * 检查是否正在监测
   */
  isActive(): boolean {
    return this.isWatching;
  }

  /**
   * 获取所有配置文件列表
   */
  getConfigFiles(): string[] {
    if (!fs.existsSync(this.configDir)) {
      return [];
    }

    const files = fs.readdirSync(this.configDir);
    return files
      .filter(f => f.endsWith('.yaml') || f.endsWith('.yml') || f.endsWith('.json'))
      .map(f => path.join(this.configDir, f));
  }

  /**
   * 检查文件是否有变化
   */
  hasFileChanged(filePath: string): boolean {
    if (!fs.existsSync(filePath)) {
      return this.lastModified.has(filePath);
    }

    const stat = fs.statSync(filePath);
    const mtime = stat.mtimeMs;
    const lastMtime = this.lastModified.get(filePath);

    if (!lastMtime || mtime > lastMtime) {
      this.lastModified.set(filePath, mtime);
      return true;
    }

    return false;
  }

  /**
   * 检查所有配置文件是否有变化
   */
  checkForChanges(): ConfigChangeEvent[] {
    const events: ConfigChangeEvent[] = [];
    const currentFiles = new Set(this.getConfigFiles());

    // 检查已知的文件是否有变化
    for (const [filePath, lastMtime] of this.lastModified.entries()) {
      if (!fs.existsSync(filePath)) {
        // 文件被删除
        events.push({
          type: 'delete',
          filePath,
          fileName: path.basename(filePath),
          timestamp: new Date(),
        });
        this.lastModified.delete(filePath);
      } else {
        const stat = fs.statSync(filePath);
        if (stat.mtimeMs > lastMtime) {
          events.push({
            type: 'change',
            filePath,
            fileName: path.basename(filePath),
            timestamp: new Date(),
          });
          this.lastModified.set(filePath, stat.mtimeMs);
        }
      }
    }

    // 检查是否有新文件
    for (const filePath of currentFiles) {
      if (!this.lastModified.has(filePath)) {
        events.push({
          type: 'add',
          filePath,
          fileName: path.basename(filePath),
          timestamp: new Date(),
        });
        const stat = fs.statSync(filePath);
        this.lastModified.set(filePath, stat.mtimeMs);
      }
    }

    return events;
  }

  /**
   * 初始化文件状态
   */
  private initializeFileStatus(): void {
    this.lastModified.clear();
    const files = this.getConfigFiles();
    for (const filePath of files) {
      if (fs.existsSync(filePath)) {
        const stat = fs.statSync(filePath);
        this.lastModified.set(filePath, stat.mtimeMs);
      }
    }
  }

  /**
   * 启动文件监测
   */
  start(): void {
    if (this.isWatching) {
      return;
    }

    // 确保配置目录存在
    if (!fs.existsSync(this.configDir)) {
      throw new Error(`配置目录不存在: ${this.configDir}`);
    }

    // 初始化文件状态
    this.initializeFileStatus();

    // 如果设置了启动时加载，执行一次加载
    if (this.loadOnStart) {
      console.log(`[ConfigWatcher] 初始加载配置文件...`);
    }

    // 使用 fs.watch 监测文件变化
    this.watcher = fs.watch(this.configDir, { persistent: true }, (eventType, filename) => {
      if (!filename) {
        return;
      }

      // 只处理配置文件
      if (
        !filename.endsWith('.yaml') &&
        !filename.endsWith('.yml') &&
        !filename.endsWith('.json')
      ) {
        return;
      }

      const filePath = path.join(this.configDir, filename);

      // 使用 stat 而不是依赖 watch 的事件，因为 fs.watch 事件有时不可靠
      if (!fs.existsSync(filePath)) {
        // 文件被删除
        if (this.lastModified.has(filePath)) {
          const event: ConfigChangeEvent = {
            type: 'delete',
            filePath,
            fileName: filename,
            timestamp: new Date(),
          };
          this.lastModified.delete(filePath);
          this.notifyChange(event);
        }
      } else {
        // 文件有变化
        const stat = fs.statSync(filePath);
        const lastMtime = this.lastModified.get(filePath);

        if (!lastMtime || stat.mtimeMs > lastMtime) {
          const event: ConfigChangeEvent = {
            type: stat.mtimeMs > lastMtime! ? 'change' : 'add',
            filePath,
            fileName: filename,
            timestamp: new Date(),
          };
          this.lastModified.set(filePath, stat.mtimeMs);
          this.notifyChange(event);
        }
      }
    });

    this.isWatching = true;
    console.log(`[ConfigWatcher] 已启动监测: ${this.configDir}`);
  }

  /**
   * 通知配置变更
   */
  private notifyChange(event: ConfigChangeEvent): void {
    console.log(`[ConfigWatcher] 配置变更: ${event.type} - ${event.fileName}`);

    if (this.onChange) {
      try {
        this.onChange(event);
      } catch (error) {
        console.error(`[ConfigWatcher] 变更回调出错:`, error);
      }
    }
  }

  /**
   * 停止文件监测
   */
  stop(): void {
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
    this.isWatching = false;
    console.log(`[ConfigWatcher] 已停止监测`);
  }

  /**
   * 重新加载指定配置文件
   */
  async reloadConfig(filePath: string): Promise<{
    success: boolean;
    error?: string;
    config?: any;
    validation?: { valid: boolean; errors: string[] };
  }> {
    if (!fs.existsSync(filePath)) {
      return { success: false, error: '配置文件不存在' };
    }

    try {
      // 根据文件类型选择加载器
      const ext = path.extname(filePath).toLowerCase();

      if (ext === '.json' || ext === '.yaml' || ext === '.yml') {
        // 加载并验证字段口径配置
        const config = await this.configLoader.loadFromFile(filePath);
        const validator = new SchemaConfigValidator(config);
        const validation = validator.validate();

        return {
          success: true,
          config,
          validation: {
            valid: validation.valid,
            errors: validation.errors.map(e => e.message),
          },
        };
      }

      return { success: false, error: `不支持的文件类型: ${ext}` };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * 重新加载别名映射配置
   */
  async reloadAliasConfig(filePath: string): Promise<{
    success: boolean;
    error?: string;
    config?: any;
    validation?: { valid: boolean; errors: string[] };
  }> {
    if (!fs.existsSync(filePath)) {
      return { success: false, error: '配置文件不存在' };
    }

    try {
      const result = await this.aliasLoader.loadFromFile(filePath);

      if (!result.success) {
        return { success: false, error: result.errors[0] || '加载失败' };
      }

      const validator = new FieldAliasMapValidator();
      const validation = validator.validate(result.config!);

      return {
        success: true,
        config: result.config,
        validation: {
          valid: validation.valid,
          errors: validation.errors,
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * 销毁监测器
   */
  destroy(): void {
    this.stop();
    this.lastModified.clear();
  }
}

/**
 * 创建配置监测器
 */
export function createConfigWatcher(options: WatcherOptions): ConfigWatcher {
  return new ConfigWatcher(options);
}
