/**
 * ConfigWatcher 单元测试
 */

import * as fs from 'fs';
import * as path from 'path';
import { ConfigWatcher, ConfigChangeEvent } from './ConfigWatcher';

// 测试配置目录
const TEST_DIR = path.join(__dirname, '../../test-data/watcher-test');
const CONFIG_DIR = path.join(TEST_DIR, 'config');

describe('ConfigWatcher', () => {
  beforeAll(() => {
    // 创建测试目录
    if (!fs.existsSync(TEST_DIR)) {
      fs.mkdirSync(TEST_DIR, { recursive: true });
    }
    if (!fs.existsSync(CONFIG_DIR)) {
      fs.mkdirSync(CONFIG_DIR, { recursive: true });
    }
  });

  afterAll(() => {
    // 清理测试目录
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  beforeEach(() => {
    // 清空配置目录
    if (fs.existsSync(CONFIG_DIR)) {
      const files = fs.readdirSync(CONFIG_DIR);
      for (const file of files) {
        fs.rmSync(path.join(CONFIG_DIR, file), { force: true });
      }
    }
  });

  describe('constructor', () => {
    it('should create a watcher with default options', () => {
      const watcher = new ConfigWatcher({ configDir: CONFIG_DIR });
      expect(watcher.getConfigDir()).toBe(CONFIG_DIR);
      expect(watcher.isActive()).toBe(false);
    });

    it('should create a watcher with custom interval', () => {
      const watcher = new ConfigWatcher({ configDir: CONFIG_DIR, interval: 2000 });
      expect(watcher).toBeDefined();
    });
  });

  describe('getConfigFiles', () => {
    it('should return empty array when directory does not exist', () => {
      const watcher = new ConfigWatcher({ configDir: '/non/existent/dir' });
      expect(watcher.getConfigFiles()).toEqual([]);
    });

    it('should return all config files in directory', () => {
      // 创建测试文件
      fs.writeFileSync(path.join(CONFIG_DIR, 'test1.yaml'), 'test: value');
      fs.writeFileSync(path.join(CONFIG_DIR, 'test2.json'), '{"test": "value"}');
      fs.writeFileSync(path.join(CONFIG_DIR, 'test3.txt'), 'not a config');

      const watcher = new ConfigWatcher({ configDir: CONFIG_DIR });
      const files = watcher.getConfigFiles();

      expect(files).toHaveLength(2);
      expect(files.some(f => f.endsWith('test1.yaml'))).toBe(true);
      expect(files.some(f => f.endsWith('test2.json'))).toBe(true);
      expect(files.some(f => f.endsWith('test3.txt'))).toBe(false);
    });
  });

  describe('start/stop', () => {
    it('should throw error when starting with non-existent directory', () => {
      const watcher = new ConfigWatcher({ configDir: '/non/existent/dir' });
      expect(() => watcher.start()).toThrow('配置目录不存在');
    });

    it('should start and stop watching', () => {
      const watcher = new ConfigWatcher({ configDir: CONFIG_DIR, loadOnStart: false });
      watcher.start();
      expect(watcher.isActive()).toBe(true);
      watcher.stop();
      expect(watcher.isActive()).toBe(false);
    });

    it('should not start twice', () => {
      const watcher = new ConfigWatcher({ configDir: CONFIG_DIR, loadOnStart: false });
      watcher.start();
      const firstState = watcher.isActive();
      watcher.start(); // 第二次调用应该无效
      expect(watcher.isActive()).toBe(firstState);
      watcher.stop();
    });
  });

  describe('onChange callback', () => {
    it('should call onChange when file is added', done => {
      const testFile = path.join(CONFIG_DIR, 'new-config.yaml');
      let callCount = 0;

      const watcher = new ConfigWatcher({
        configDir: CONFIG_DIR,
        loadOnStart: false,
        onChange: (event: ConfigChangeEvent) => {
          callCount++;
          expect(event.type).toBe('add');
          expect(event.fileName).toBe('new-config.yaml');
          // 清理
          watcher.destroy();
          done();
        },
      });

      watcher.start();

      // 延迟添加文件
      setTimeout(() => {
        fs.writeFileSync(testFile, 'field: test');
      }, 500);
    });

    it('should call onChange when file is modified', done => {
      const testFile = path.join(CONFIG_DIR, 'existing.yaml');
      fs.writeFileSync(testFile, 'initial: value');

      const watcher = new ConfigWatcher({
        configDir: CONFIG_DIR,
        loadOnStart: false,
        onChange: (event: ConfigChangeEvent) => {
          expect(event.type).toBe('change');
          expect(event.fileName).toBe('existing.yaml');
          // 清理
          watcher.destroy();
          fs.unlinkSync(testFile);
          done();
        },
      });

      watcher.start();

      // 延迟修改文件
      setTimeout(() => {
        fs.writeFileSync(testFile, 'modified: value');
      }, 500);
    });
  });

  describe('reloadConfig', () => {
    it('should return error for non-existent file', async () => {
      const watcher = new ConfigWatcher({ configDir: CONFIG_DIR });
      const result = await watcher.reloadConfig('/non/existent.yaml');
      expect(result.success).toBe(false);
      expect(result.error).toBe('配置文件不存在');
    });

    it('should reload valid JSON config', async () => {
      const testFile = path.join(CONFIG_DIR, 'test-config.json');
      fs.writeFileSync(
        testFile,
        JSON.stringify({
          version: '1.0.0',
          description: 'test schema config',
          standardFields: [
            {
              fieldCode: 'PATIENT_ID',
              fieldName: '患者ID',
              description: '患者唯一标识',
              dataType: 'string',
              codingSystem: 'intra',
            },
          ],
          systems: [],
        })
      );

      const watcher = new ConfigWatcher({ configDir: CONFIG_DIR });
      const result = await watcher.reloadConfig(testFile);

      expect(result.success).toBe(true);
      expect(result.config).toBeDefined();
      expect(result.config.version).toBe('1.0.0');

      // 清理
      fs.unlinkSync(testFile);
    });

    it('should validate config on reload', async () => {
      const testFile = path.join(CONFIG_DIR, 'invalid-config.json');
      fs.writeFileSync(
        testFile,
        JSON.stringify({
          // 缺少必需字段 - no standardFields or systems
          description: 'test',
        })
      );

      const watcher = new ConfigWatcher({ configDir: CONFIG_DIR });
      const result = await watcher.reloadConfig(testFile);

      // 加载应该失败，因为格式不对
      expect(result.success).toBe(false);

      // 清理
      fs.unlinkSync(testFile);
    });
  });

  describe('reloadAliasConfig', () => {
    it('should reload valid alias config', async () => {
      const testFile = path.join(CONFIG_DIR, 'alias-config.json');
      fs.writeFileSync(
        testFile,
        JSON.stringify({
          version: '1.0.0',
          description: 'test alias config',
          mappings: [
            {
              id: 'alias-1',
              sourceFieldCode: 'patient_id',
              targetFieldCode: 'pat_id',
              standardFieldCode: 'PATIENT_ID',
              direction: 'bidirectional',
            },
          ],
          systemGroups: [],
        })
      );

      const watcher = new ConfigWatcher({ configDir: CONFIG_DIR });
      const result = await watcher.reloadAliasConfig(testFile);

      expect(result.success).toBe(true);
      expect(result.config).toBeDefined();
      expect(result.config.mappings).toHaveLength(1);

      // 清理
      fs.unlinkSync(testFile);
    });

    it('should return error for non-existent alias config', async () => {
      const watcher = new ConfigWatcher({ configDir: CONFIG_DIR });
      const result = await watcher.reloadAliasConfig('/non/existent.json');
      expect(result.success).toBe(false);
      expect(result.error).toBe('配置文件不存在');
    });
  });

  describe('destroy', () => {
    it('should stop watcher and clear state', () => {
      const watcher = new ConfigWatcher({ configDir: CONFIG_DIR, loadOnStart: false });
      watcher.start();
      expect(watcher.isActive()).toBe(true);

      watcher.destroy();
      expect(watcher.isActive()).toBe(false);
    });
  });
});
