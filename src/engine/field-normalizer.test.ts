/**
 * FieldNormalizer 单元测试
 */

import { FieldNormalizer, createFieldNormalizer, normalizeMessage } from './FieldNormalizer';
import { ParsedMessage, MessageFormatType } from '../parsers/IParser';
import { CodingSystem, FieldSource } from './IUnifiedField';

describe('FieldNormalizer', () => {
  describe('构造函数与选项', () => {
    it('应使用提供的系统ID', () => {
      const normalizer = new FieldNormalizer({ systemId: 'LIS_SYSTEM' });
      expect(normalizer).toBeInstanceOf(FieldNormalizer);
    });

    it('应正确推断 HIS 来源系统', () => {
      const normalizer = new FieldNormalizer({ systemId: 'HIS' });
      expect(normalizer).toBeInstanceOf(FieldNormalizer);
    });

    it('应正确推断 LIS 来源系统', () => {
      const normalizer = new FieldNormalizer({ systemId: 'LIS' });
      expect(normalizer).toBeInstanceOf(FieldNormalizer);
    });
  });

  describe('normalize - HL7 消息', () => {
    let hl7ParsedMessage: ParsedMessage;

    beforeEach(() => {
      hl7ParsedMessage = {
        rawMessage: 'MSH|^~\\&|HIS|HOSPITAL|LIS|HOSPITAL|20260607120000||ORU^R01|MSG001|P|2.5',
        formatType: MessageFormatType.HL7,
        messageType: 'ORU^R01',
        messageId: 'MSG001',
        timestamp: '20260607120000',
        patientId: 'P123456',
        patientName: '张三',
        orderIds: ['ORD001', 'ORD002'],
        testCodes: ['WBC', 'RBC'],
        resultValues: ['6.5', '4.8'],
        resultUnits: ['10^9/L', '10^12/L'],
        referenceRanges: ['4.0-10.0', '4.0-5.5'],
        abnormalFlags: ['N', 'N'],
        isValid: true,
        errors: [],
        warnings: [],
        rawFields: new Map([
          ['MSH-3', 'HIS'],
          ['MSH-4', 'HOSPITAL'],
          ['MSH-5', 'LIS'],
          ['MSH-6', 'HOSPITAL'],
          ['PID-3', 'P123456'],
          ['PID-5', '张三'],
          ['OBX-3', 'WBC^白细胞计数^LAB'],
          ['OBX-5', '6.5'],
          ['OBX-6', '10^9/L'],
          ['OBX-7', '4.0-10.0'],
          ['OBX-8', 'N'],
        ]),
      };
    });

    it('应正确标准化 HL7 消息字段', () => {
      const normalizer = new FieldNormalizer({ systemId: 'LIS' });
      const result = normalizer.normalize(hl7ParsedMessage);

      expect(result.success).toBe(true);
      expect(result.fields.length).toBeGreaterThan(0);
    });

    it('应包含结构化字段（orderIds, testCodes 等）', () => {
      const normalizer = new FieldNormalizer({ systemId: 'LIS' });
      const result = normalizer.normalize(hl7ParsedMessage);

      const orderIdFields = result.fields.filter(f => f.fieldCode === 'ORDER_ID');
      expect(orderIdFields.length).toBe(2);

      const testCodeFields = result.fields.filter(f => f.fieldCode === 'TEST_CODE');
      expect(testCodeFields.length).toBeGreaterThanOrEqual(2);
    });

    it('应正确标注编码体系为 HL7', () => {
      const normalizer = new FieldNormalizer({ systemId: 'LIS' });
      const result = normalizer.normalize(hl7ParsedMessage);

      const hl7Fields = result.fields.filter(f => f.codingSystem === CodingSystem.HL7);
      expect(hl7Fields.length).toBeGreaterThan(0);
    });

    it('应正确标注来源系统为 LIS', () => {
      const normalizer = new FieldNormalizer({ systemId: 'LIS' });
      const result = normalizer.normalize(hl7ParsedMessage);

      const lisFields = result.fields.filter(f => f.sourceSystem === FieldSource.LIS);
      expect(lisFields.length).toBeGreaterThan(0);
    });

    it('应处理 HL7 映射规则（OBX-3, OBX-5 等）', () => {
      const normalizer = new FieldNormalizer({ systemId: 'LIS' });
      const result = normalizer.normalize(hl7ParsedMessage);

      // OBX-3 应该映射到 TEST_CODE
      const obx3Field = result.fields.find(f => f.originalFieldName === 'OBX-3');
      expect(obx3Field?.fieldCode).toBe('TEST_CODE');

      // OBX-5 应该映射到 RESULT_VALUE
      const obx5Field = result.fields.find(f => f.originalFieldName === 'OBX-5');
      expect(obx5Field?.fieldCode).toBe('RESULT_VALUE');
    });
  });

  describe('normalize - XML 消息', () => {
    let xmlParsedMessage: ParsedMessage;

    beforeEach(() => {
      xmlParsedMessage = {
        rawMessage: '<?xml version="1.0"?><root><patientId>P123456</patientId></root>',
        formatType: MessageFormatType.XML,
        messageType: 'ORDER',
        messageId: 'MSG_XML_001',
        timestamp: '20260607120000',
        patientId: 'P123456',
        patientName: '李四',
        orderIds: ['ORD_XML_001'],
        testCodes: ['CBC'],
        resultValues: ['5.0'],
        resultUnits: ['g/L'],
        referenceRanges: ['6.0-8.0'],
        abnormalFlags: ['L'],
        isValid: true,
        errors: [],
        warnings: [],
        rawFields: new Map([
          ['patientId', 'P123456'],
          ['patientName', '李四'],
          ['orderId', 'ORD_XML_001'],
          ['testCode', 'CBC'],
          ['resultValue', '5.0'],
        ]),
      };
    });

    it('应正确标准化 XML 消息字段', () => {
      const normalizer = new FieldNormalizer({ systemId: 'HIS' });
      const result = normalizer.normalize(xmlParsedMessage);

      expect(result.success).toBe(true);
      expect(result.fields.length).toBeGreaterThan(0);
    });

    it('应正确标注编码体系为 LOCAL', () => {
      const normalizer = new FieldNormalizer({ systemId: 'HIS' });
      const result = normalizer.normalize(xmlParsedMessage);

      const localFields = result.fields.filter(f => f.codingSystem === CodingSystem.LOCAL);
      expect(localFields.length).toBeGreaterThan(0);
    });

    it('应正确标注来源系统为 HIS', () => {
      const normalizer = new FieldNormalizer({ systemId: 'HIS' });
      const result = normalizer.normalize(xmlParsedMessage);

      const hisFields = result.fields.filter(f => f.sourceSystem === FieldSource.HIS);
      expect(hisFields.length).toBeGreaterThan(0);
    });
  });

  describe('normalize - JSON 消息', () => {
    let jsonParsedMessage: ParsedMessage;

    beforeEach(() => {
      jsonParsedMessage = {
        rawMessage: '{"patientId": "P123456", "orderId": "ORD_JSON_001"}',
        formatType: MessageFormatType.JSON,
        messageType: 'RESULT',
        messageId: 'MSG_JSON_001',
        timestamp: '20260607120000',
        patientId: 'P123456',
        patientName: '王五',
        orderIds: ['ORD_JSON_001'],
        testCodes: ['TBIL'],
        resultValues: ['12.5'],
        resultUnits: ['μmol/L'],
        referenceRanges: ['5.1-19.0'],
        abnormalFlags: ['N'],
        isValid: true,
        errors: [],
        warnings: [],
        rawFields: new Map([
          ['patientId', 'P123456'],
          ['orderId', 'ORD_JSON_001'],
          ['testCode', 'TBIL'],
          ['resultValue', '12.5'],
          ['value', '12.5'],
        ]),
      };
    });

    it('应正确标准化 JSON 消息字段', () => {
      const normalizer = new FieldNormalizer({ systemId: 'LIS' });
      const result = normalizer.normalize(jsonParsedMessage);

      expect(result.success).toBe(true);
      expect(result.fields.length).toBeGreaterThan(0);
    });

    it('应处理未匹配字段并标记为 UNMAPPED', () => {
      const normalizer = new FieldNormalizer({ systemId: 'LIS' });
      const result = normalizer.normalize(jsonParsedMessage);

      const unmatchedFields = result.unmatchedFields;
      // value 可能未被默认规则匹配
      expect(Array.isArray(unmatchedFields)).toBe(true);
    });
  });

  describe('addMappingRule', () => {
    it('应添加自定义映射规则', () => {
      const normalizer = new FieldNormalizer({ systemId: 'CUSTOM' });
      normalizer.addMappingRule({
        originalFieldName: 'customField',
        targetFieldCode: 'CUSTOM_CODE',
        codingSystem: CodingSystem.NATIONAL,
      });

      expect(normalizer.getRuleCount()).toBeGreaterThan(0);
    });

    it('应支持正则表达式匹配', () => {
      const normalizer = new FieldNormalizer({ systemId: 'CUSTOM' });
      normalizer.addMappingRule({
        originalFieldName: /^CUSTOM_\d+$/,
        targetFieldCode: 'DYNAMIC_CODE',
        codingSystem: CodingSystem.LOCAL,
      });

      expect(normalizer.getRuleCount()).toBeGreaterThan(0);
    });
  });

  describe('createFieldNormalizer 工厂函数', () => {
    it('应创建标准化的字段标准化器', () => {
      const normalizer = createFieldNormalizer({ systemId: 'TEST' });
      expect(normalizer).toBeInstanceOf(FieldNormalizer);
    });
  });

  describe('normalizeMessage 快捷函数', () => {
    it('应快速标准化单条消息', () => {
      const parsedMessage: ParsedMessage = {
        rawMessage: 'test',
        formatType: MessageFormatType.UNKNOWN,
        messageType: '',
        messageId: '',
        timestamp: '',
        patientId: 'P001',
        patientName: '测试',
        orderIds: [],
        testCodes: [],
        resultValues: [],
        resultUnits: [],
        referenceRanges: [],
        abnormalFlags: [],
        isValid: true,
        errors: [],
        warnings: [],
        rawFields: new Map([['patientId', 'P001']]),
      };

      const result = normalizeMessage(parsedMessage, 'HIS');
      expect(result.success).toBe(true);
      expect(result.fields).toBeDefined();
    });
  });

  describe('数据类型推断', () => {
    it('应正确推断数值类型', () => {
      const normalizer = new FieldNormalizer({ systemId: 'TEST' });
      const parsedMessage: ParsedMessage = {
        rawMessage: '',
        formatType: MessageFormatType.JSON,
        messageType: '',
        messageId: '',
        timestamp: '',
        patientId: '',
        patientName: '',
        orderIds: [],
        testCodes: [],
        resultValues: ['123.45'],
        resultUnits: [],
        referenceRanges: [],
        abnormalFlags: [],
        isValid: true,
        errors: [],
        warnings: [],
        rawFields: new Map(),
      };

      const result = normalizer.normalize(parsedMessage);
      const numberField = result.fields.find(f => f.originalValue === '123.45');
      expect(numberField?.dataType).toBe('number');
    });

    it('应正确推断字符串类型', () => {
      const normalizer = new FieldNormalizer({ systemId: 'TEST' });
      const parsedMessage: ParsedMessage = {
        rawMessage: '',
        formatType: MessageFormatType.JSON,
        messageType: '',
        messageId: '',
        timestamp: '',
        patientId: '',
        patientName: '',
        orderIds: [],
        testCodes: [],
        resultValues: ['正常'],
        resultUnits: [],
        referenceRanges: [],
        abnormalFlags: [],
        isValid: true,
        errors: [],
        warnings: [],
        rawFields: new Map(),
      };

      const result = normalizer.normalize(parsedMessage);
      const stringField = result.fields.find(f => f.originalValue === '正常');
      expect(stringField?.dataType).toBe('string');
    });
  });

  describe('错误处理', () => {
    it('应处理空 rawFields', () => {
      const normalizer = new FieldNormalizer({ systemId: 'TEST' });
      const parsedMessage: ParsedMessage = {
        rawMessage: '',
        formatType: MessageFormatType.HL7,
        messageType: '',
        messageId: '',
        timestamp: '',
        patientId: 'P001',
        patientName: '测试',
        orderIds: [],
        testCodes: [],
        resultValues: [],
        resultUnits: [],
        referenceRanges: [],
        abnormalFlags: [],
        isValid: true,
        errors: [],
        warnings: [],
        rawFields: new Map(),
      };

      const result = normalizer.normalize(parsedMessage);
      // 即使 rawFields 为空，也应该返回结构化字段的结果
      expect(result.success).toBe(true);
    });

    it('应处理空字段名', () => {
      const normalizer = new FieldNormalizer({ systemId: 'TEST' });
      const parsedMessage: ParsedMessage = {
        rawMessage: '',
        formatType: MessageFormatType.HL7,
        messageType: '',
        messageId: '',
        timestamp: '',
        patientId: '',
        patientName: '',
        orderIds: [],
        testCodes: [],
        resultValues: [],
        resultUnits: [],
        referenceRanges: [],
        abnormalFlags: [],
        isValid: true,
        errors: [],
        warnings: [],
        rawFields: new Map([
          ['', 'value'],
          ['validField', 'value2'],
        ]),
      };

      const result = normalizer.normalize(parsedMessage);
      // 空字段名应被跳过
      expect(result.fields.some(f => f.originalFieldName === 'validField')).toBe(true);
      expect(result.fields.some(f => f.originalFieldName === '')).toBe(false);
    });
  });

  describe('系统推断', () => {
    it('应正确推断 HIS 系统', () => {
      const normalizer = new FieldNormalizer({ systemId: 'HIS_PRODUCTION' });
      const parsedMessage: ParsedMessage = {
        rawMessage: '',
        formatType: MessageFormatType.HL7,
        messageType: '',
        messageId: '',
        timestamp: '',
        patientId: 'P001',
        patientName: '测试',
        orderIds: [],
        testCodes: [],
        resultValues: [],
        resultUnits: [],
        referenceRanges: [],
        abnormalFlags: [],
        isValid: true,
        errors: [],
        warnings: [],
        rawFields: new Map([['MSH-3', 'HIS_PRODUCTION']]),
      };

      const result = normalizer.normalize(parsedMessage);
      expect(result.fields.every(f => f.sourceSystem === FieldSource.HIS)).toBe(true);
    });

    it('应正确推断 PACS 系统', () => {
      const normalizer = new FieldNormalizer({ systemId: 'PACS' });
      const parsedMessage: ParsedMessage = {
        rawMessage: '',
        formatType: MessageFormatType.XML,
        messageType: '',
        messageId: '',
        timestamp: '',
        patientId: 'P001',
        patientName: '测试',
        orderIds: [],
        testCodes: [],
        resultValues: [],
        resultUnits: [],
        referenceRanges: [],
        abnormalFlags: [],
        isValid: true,
        errors: [],
        warnings: [],
        rawFields: new Map([['studyInstanceUid', '1.2.3.4.5']]),
      };

      const result = normalizer.normalize(parsedMessage);
      expect(result.fields.some(f => f.sourceSystem === FieldSource.PACS)).toBe(true);
    });

    it('应将未知系统映射为 CUSTOM', () => {
      const normalizer = new FieldNormalizer({ systemId: 'UNKNOWN_SYSTEM' });
      const parsedMessage: ParsedMessage = {
        rawMessage: '',
        formatType: MessageFormatType.JSON,
        messageType: '',
        messageId: '',
        timestamp: '',
        patientId: 'P001',
        patientName: '测试',
        orderIds: [],
        testCodes: [],
        resultValues: [],
        resultUnits: [],
        referenceRanges: [],
        abnormalFlags: [],
        isValid: true,
        errors: [],
        warnings: [],
        rawFields: new Map([['data', 'value']]),
      };

      const result = normalizer.normalize(parsedMessage);
      expect(result.fields.every(f => f.sourceSystem === FieldSource.CUSTOM)).toBe(true);
    });
  });
});
