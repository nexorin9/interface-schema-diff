/**
 * 批量比对集成测试
 */

import * as fs from 'fs';
import * as path from 'path';
import { autoPairFiles, FilePair } from './diff';

// 测试数据目录
const BATCH_TEST_DIR = path.join(__dirname, '../../../test-data/batch');

describe('批量比对功能', () => {
  describe('autoPairFiles', () => {
    it('应自动配对目录中的文件（使用默认后缀 -his/-lis）', () => {
      const pairs = autoPairFiles(BATCH_TEST_DIR, '-his', '-lis');

      expect(pairs.length).toBeGreaterThanOrEqual(2);

      // 检查配对结果结构
      for (const pair of pairs) {
        expect(pair).toHaveProperty('fileA');
        expect(pair).toHaveProperty('fileB');
        expect(pair).toHaveProperty('pairName');
        expect(fs.existsSync(pair.fileA)).toBe(true);
        expect(fs.existsSync(pair.fileB)).toBe(true);
      }

      // 验证配对名称正确
      const pairNames = pairs.map((p: FilePair) => p.pairName);
      expect(pairNames).toContain('order1');
      expect(pairNames).toContain('order2');
    });

    it('应正确识别文件扩展名', () => {
      const pairs = autoPairFiles(BATCH_TEST_DIR, '-his', '-lis');

      for (const pair of pairs) {
        const extA = path.extname(pair.fileA);
        const extB = path.extname(pair.fileB);
        expect(extA).toBe(extB);
        expect(['.hl7', '.xml', '.json']).toContain(extA);
      }
    });

    it('应在目录不存在时抛出错误', () => {
      expect(() => {
        autoPairFiles('/non/existent/directory', '-his', '-lis');
      }).toThrow();
    });

    it('应在没有配对文件时返回空数组', () => {
      //创建一个临时目录，不放任何文件
      const tempDir = path.join(__dirname, '../../../test-data/batch-empty');
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      const pairs = autoPairFiles(tempDir, '-his', '-lis');
      expect(pairs.length).toBe(0);
    });
  });

  describe('文件配对规则', () => {
    it('应正确处理不同后缀组合', () => {
      // 使用自定义后缀测试
      const pairs = autoPairFiles(BATCH_TEST_DIR, '-his', '-lis');

      //验证所有配对都遵循规则
      for (const pair of pairs) {
        const fileNameA = path.basename(pair.fileA);
        const fileNameB = path.basename(pair.fileB);

        // 检查文件A是否以 -his 结尾
        expect(fileNameA.endsWith('-his' + path.extname(fileNameA))).toBe(true);
        // 检查文件B是否以 -lis 结尾
        expect(fileNameB.endsWith('-lis' + path.extname(fileNameB))).toBe(true);
      }
    });

    it('应处理 XML 格式文件', () => {
      // 创建测试用的 XML 文件
      const xmlDir = path.join(__dirname, '../../../test-data/batch-xml');
      if (!fs.existsSync(xmlDir)) {
        fs.mkdirSync(xmlDir, { recursive: true });
      }

      fs.writeFileSync(path.join(xmlDir, 'test1-his.xml'), '<HL7></HL7>');
      fs.writeFileSync(path.join(xmlDir, 'test1-lis.xml'), '<HL7></HL7>');

      const pairs = autoPairFiles(xmlDir, '-his', '-lis');
      expect(pairs.length).toBeGreaterThanOrEqual(1);

      // 清理
      fs.unlinkSync(path.join(xmlDir, 'test1-his.xml'));
      fs.unlinkSync(path.join(xmlDir, 'test1-lis.xml'));
      fs.rmdirSync(xmlDir);
    });
  });
});

describe('批量比对进度显示', () => {
  it('应正确计算配对总数', () => {
    const pairs = autoPairFiles(BATCH_TEST_DIR, '-his', '-lis');
    const total = pairs.length;

    expect(total).toBeGreaterThanOrEqual(2);
  });
});
