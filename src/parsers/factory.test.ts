/**
 * ParserFactory 单元测试
 */

import { detectFormat, parse, parseSync, clearCache, ParserFactory } from './ParserFactory';
import { MessageFormatType } from './IParser';

describe('ParserFactory', () => {
  // 清理缓存
  beforeEach(() => {
    clearCache();
  });

  describe('detectFormat', () => {
    it('应该检测 HL7 格式（MSH 开头）', () => {
      const hl7Message = 'MSH|^~\\&|HIS|LIS||LIS|20240607120000||ORM^O01|123456|P|2.5';
      expect(detectFormat(hl7Message)).toBe(MessageFormatType.HL7);
    });

    it('应该检测 HL7 格式（MSH| 开头）', () => {
      const hl7Message = 'MSH|^~\\&|HIS|LIS||LIS|20240607120000||ORU^R01|123456|P|2.5';
      expect(detectFormat(hl7Message)).toBe(MessageFormatType.HL7);
    });

    it('应该检测 XML 格式', () => {
      const xmlMessage =
        '<?xml version="1.0" encoding="UTF-8"?><Order><orderId>123</orderId></Order>';
      expect(detectFormat(xmlMessage)).toBe(MessageFormatType.XML);
    });

    it('应该检测 XML 格式（不带声明）', () => {
      const xmlMessage = '<Order><orderId>123</orderId></Order>';
      expect(detectFormat(xmlMessage)).toBe(MessageFormatType.XML);
    });

    it('应该检测 JSON 格式（对象）', () => {
      const jsonMessage = '{"orderId": "123", "patientId": "P001"}';
      expect(detectFormat(jsonMessage)).toBe(MessageFormatType.JSON);
    });

    it('应该检测 JSON 格式（数组）', () => {
      const jsonMessage = '[{"orderId": "123"}]';
      expect(detectFormat(jsonMessage)).toBe(MessageFormatType.JSON);
    });

    it('应该检测带空白的 XML', () => {
      const xmlMessage = '   <Order><orderId>123</orderId></Order>';
      expect(detectFormat(xmlMessage)).toBe(MessageFormatType.XML);
    });

    it('应该检测带空白的 JSON', () => {
      const jsonMessage = '   {"orderId": "123"}';
      expect(detectFormat(jsonMessage)).toBe(MessageFormatType.JSON);
    });

    it('应该对空字符串返回 UNKNOWN', () => {
      expect(detectFormat('')).toBe(MessageFormatType.UNKNOWN);
    });

    it('应该对空白字符串返回 UNKNOWN', () => {
      expect(detectFormat('   \n\t  ')).toBe(MessageFormatType.UNKNOWN);
    });

    it('应该对无法识别的格式返回 UNKNOWN', () => {
      expect(detectFormat('some random text')).toBe(MessageFormatType.UNKNOWN);
    });
  });

  describe('parse', () => {
    it('应该解析 HL7 消息', () => {
      const hl7Message =
        'MSH|^~\\&|HIS|LIS||LIS|20240607120000||ORM^O01|123456|P|2.5\r' +
        'PID|||P001||张三||19800101|M\r' +
        'OBR|1|ORD001||CBC';

      const result = parse(hl7Message);
      expect(result.success).toBe(true);
      expect(result.parserName).toBe('HL7Parser');
      expect(result.message).toBeDefined();
      expect(result.message!.formatType).toBe(MessageFormatType.HL7);
      expect(result.message!.messageId).toBe('123456');
      expect(result.message!.patientId).toBe('P001');
    });

    it('应该解析 XML 消息', () => {
      const xmlMessage =
        '<?xml version="1.0" encoding="UTF-8"?><Order><orderId>ORD001</orderId></Order>';
      const result = parse(xmlMessage);
      expect(result.success).toBe(true);
      expect(result.parserName).toBe('XMLParser');
      expect(result.message).toBeDefined();
      expect(result.message!.formatType).toBe(MessageFormatType.XML);
      expect(result.message!.orderIds).toContain('ORD001');
    });

    it('应该解析 JSON 消息', () => {
      const jsonMessage = '{"orderId": "ORD001", "patientId": "P001", "patientName": "张三"}';
      const result = parse(jsonMessage);
      expect(result.success).toBe(true);
      expect(result.parserName).toBe('JSONParser');
      expect(result.message).toBeDefined();
      expect(result.message!.formatType).toBe(MessageFormatType.JSON);
      expect(result.message!.orderIds).toContain('ORD001');
      expect(result.message!.patientId).toBe('P001');
      expect(result.message!.patientName).toBe('张三');
    });

    it('应该对无法识别的格式返回错误', () => {
      const result = parse('random text');
      expect(result.success).toBe(false);
      expect(result.error).toContain('无法识别报文格式');
    });

    it('应该对空字符串返回错误', () => {
      const result = parse('');
      expect(result.success).toBe(false);
      expect(result.error).toContain('无法识别报文格式');
    });
  });

  describe('parseSync', () => {
    it('应该同步解析 HL7 消息', () => {
      const hl7Message =
        'MSH|^~\\&|HIS|LIS||LIS|20240607120000||ORM^O01|123456|P|2.5\r' +
        'PID|||P001||张三||19800101|M\r' +
        'OBR|1|ORD001||CBC';

      const result = parseSync(hl7Message);
      expect(result.formatType).toBe(MessageFormatType.HL7);
      expect(result.isValid).toBe(true);
      expect(result.messageId).toBe('123456');
    });

    it('应该同步解析 XML 消息', () => {
      const xmlMessage = '<Order><orderId>ORD001</orderId></Order>';
      const result = parseSync(xmlMessage);
      expect(result.formatType).toBe(MessageFormatType.XML);
      expect(result.isValid).toBe(true);
      expect(result.orderIds).toContain('ORD001');
    });

    it('应该同步解析 JSON 消息', () => {
      // 使用包含 result 数组的 JSON（无 orders 关键词以确保检测为 RESULT 类型）
      const jsonMessage =
        '{"id": "MSG001", "results": [{"testCode": "CBC", "resultValue": "5.0"}]}';
      const result = parseSync(jsonMessage);
      expect(result.formatType).toBe(MessageFormatType.JSON);
      expect(result.isValid).toBe(true);
      expect(result.messageId).toBe('MSG001');
      expect(result.testCodes).toContain('CBC');
    });

    it('应该对无效格式返回错误消息', () => {
      const result = parseSync('invalid');
      expect(result.formatType).toBe(MessageFormatType.UNKNOWN);
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('ParserFactory class', () => {
    it('应该使用链式调用解析', () => {
      const factory = new ParserFactory({ continueOnError: true });
      const jsonMessage = '{"orderId": "ORD001"}';
      const result = factory.parse(jsonMessage);
      expect(result.success).toBe(true);
      expect(result.message!.formatType).toBe(MessageFormatType.JSON);
    });

    it('应该缓存解析器实例', () => {
      const factory = new ParserFactory();
      const message1 = '{"orderId": "001"}';
      const message2 = '{"orderId": "002"}';

      const result1 = factory.parse(message1);
      const result2 = factory.parse(message2);

      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);
    });

    it('应该支持清空缓存', () => {
      const factory = new ParserFactory();
      factory.parse('{"orderId": "001"}');
      factory.clearCache();
      // 验证缓存被清空（不抛异常即可）
    });
  });

  describe('错误处理', () => {
    it('应该处理格式正确但内容无效的 HL7', () => {
      // 有有效的 MSH 头，但 PID 段格式无效
      const invalidHl7 = 'MSH|^~\\&|HIS|LIS||LIS|20240607120000||ORM^O01|123456|P|2.5\r' + 'PID'; // PID 段不完整，缺少必需字段
      const result = parse(invalidHl7);
      // 应该有 parserName（被识别为 HL7），但解析可能有警告
      expect(result.parserName).toBe('HL7Parser');
    });

    it('应该处理格式正确但内容无效的 XML', () => {
      // 完全不是 XML 格式的字符串
      const invalidXml = 'This is not XML at all';
      const result = parse(invalidXml);
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('应该处理格式正确但内容无效的 JSON', () => {
      const invalidJson = '{"orderId": }'; // JSON 语法错误
      const result = parse(invalidJson);
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('FHIR 格式支持', () => {
    it('应该解析 FHIR DiagnosticReport', () => {
      const fhirMessage = JSON.stringify({
        resourceType: 'DiagnosticReport',
        id: 'report001',
        status: 'final',
        subject: { reference: 'Patient/P001' },
        result: [{ reference: 'Observation/OBS001', display: 'CBC' }],
      });

      const result = parse(fhirMessage);
      expect(result.success).toBe(true);
      expect(result.message!.formatType).toBe(MessageFormatType.JSON);
      expect(result.message!.messageId).toBe('report001');
    });

    it('应该解析 FHIR Observation', () => {
      const fhirMessage = JSON.stringify({
        resourceType: 'Observation',
        id: 'obs001',
        status: 'final',
        code: { text: 'White Blood Cell', coding: [{ code: 'WBC', display: 'WBC' }] },
        subject: { reference: 'Patient/P001' },
        valueQuantity: { value: 5.5, unit: '10^9/L' },
      });

      const result = parse(fhirMessage);
      expect(result.success).toBe(true);
      expect(result.message!.testCodes).toContain('WBC');
      expect(result.message!.resultValues).toContain('5.5');
    });
  });
});
